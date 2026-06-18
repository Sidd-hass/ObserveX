package kubernetes

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/nats-io/nats.go"
	v1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/informers"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/rest"
	"k8s.io/client-go/tools/cache"
	"k8s.io/client-go/tools/clientcmd"
)

type K8sDiscoverer struct {
	clientset  *kubernetes.Clientset
	natsConn   *nats.Conn
	jsContext  nats.JetStreamContext
	tenantID   string
}

type StreamAssetMsg struct {
	ExternalID   string            `json:"external_id"`
	SourceSystem string            `json:"source_system"`
	Type         string            `json:"type"`
	Labels       map[string]string `json:"labels"`
	HealthStatus string            `json:"health_status"`
	HealthScore  int               `json:"health_score"`
}

func NewK8sDiscoverer(natsUrl, tenantID string) (*K8sDiscoverer, error) {
	nc, err := nats.Connect(natsUrl)
	if err != nil {
		return nil, fmt.Errorf("nats connection failed: %w", err)
	}

	js, err := nc.JetStream()
	if err != nil {
		return nil, fmt.Errorf("jetstream failed: %w", err)
	}

	// Create stream if it doesn't exist
	_, _ = js.AddStream(&nats.StreamConfig{
		Name:     "ASSETS",
		Subjects: []string{"atlas.tenant.*.assets"},
	})

	var config *rest.Config
	config, err = rest.InClusterConfig()
	if err != nil {
		// Fallback to Kubeconfig
		loadingRules := clientcmd.NewDefaultClientConfigLoadingRules()
		configOverrides := &clientcmd.ConfigOverrides{}
		kubeConfig := clientcmd.NewNonInteractiveDeferredLoadingClientConfig(loadingRules, configOverrides)
		config, err = kubeConfig.ClientConfig()
	}

	var clientset *kubernetes.Clientset
	if err == nil {
		clientset, err = kubernetes.NewForConfig(config)
		if err != nil {
			log.Printf("K8s config resolved but client creation failed: %v. Running in mockup watcher mode.", err)
		}
	} else {
		log.Printf("K8s config not found: %v. Running in mockup watcher mode.", err)
	}

	return &K8sDiscoverer{
		clientset: clientset,
		natsConn:  nc,
		jsContext: js,
		tenantID:  tenantID,
	}, nil
}

func (kd *K8sDiscoverer) Start(ctx context.Context) {
	if kd.clientset == nil {
		kd.startMockWatcher(ctx)
		return
	}

	factory := informers.NewSharedInformerFactory(kd.clientset, 10*time.Minute)
	podInformer := factory.Core().V1().Pods().Informer()

	podInformer.AddEventHandler(cache.ResourceEventHandlerFuncs{
		AddFunc: func(obj interface{}) {
			pod := obj.(*v1.Pod)
			kd.publishPodAsset(pod, "healthy")
		},
		UpdateFunc: func(oldObj, newObj interface{}) {
			pod := newObj.(*v1.Pod)
			status := "healthy"
			if pod.Status.Phase == v1.PodFailed || pod.Status.Phase == v1.PodUnknown {
				status = "critical"
			}
			kd.publishPodAsset(pod, status)
		},
		DeleteFunc: func(obj interface{}) {
			pod := obj.(*v1.Pod)
			kd.publishPodAsset(pod, "warning") // Mark as offline/warning before teardown
		},
	})

	stopCh := make(chan struct{})
	go func() {
		<-ctx.Done()
		close(stopCh)
	}()

	factory.Start(stopCh)
	factory.WaitForCacheSync(stopCh)
}

func (kd *K8sDiscoverer) publishPodAsset(pod *v1.Pod, health string) {
	score := 100
	if health != "healthy" {
		score = 30
	}

	labels := make(map[string]string)
	for k, v := range pod.Labels {
		labels[k] = v
	}
	labels["namespace"] = pod.Namespace
	labels["nodeName"] = pod.Spec.NodeName

	asset := StreamAssetMsg{
		ExternalID:   string(pod.UID),
		SourceSystem: "kubernetes",
		Type:         "k8s_pod",
		Labels:       labels,
		HealthStatus: health,
		HealthScore:  score,
	}

	bytes, _ := json.Marshal(asset)
	subject := fmt.Sprintf("atlas.tenant.%s.assets", kd.tenantID)
	_, _ = kd.jsContext.Publish(subject, bytes)
}

// startMockWatcher simulates pods updates when local kubernetes environment is missing
func (kd *K8sDiscoverer) startMockWatcher(ctx context.Context) {
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()

	mockPods := []string{"auth-service-pod", "gateway-service-pod", "billing-service-pod", "analytics-service-pod"}

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			for i, podName := range mockPods {
				score := 100
				status := "healthy"
				if i == 0 && time.Now().Unix()%20 < 5 {
					score = 45
					status = "warning"
				}

				asset := StreamAssetMsg{
					ExternalID:   "mock-uid-" + podName,
					SourceSystem: "kubernetes",
					Type:         "k8s_pod",
					Labels: map[string]string{
						"app":       podName,
						"namespace": "production",
						"version":   "v1.4",
						"tier":      "backend",
					},
					HealthStatus: status,
					HealthScore:  score,
				}

				bytes, _ := json.Marshal(asset)
				subject := fmt.Sprintf("atlas.tenant.%s.assets", kd.tenantID)
				_, _ = kd.jsContext.Publish(subject, bytes)
			}
		}
	}
}

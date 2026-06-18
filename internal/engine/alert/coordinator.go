package alert

import (
	"context"
	"fmt"
	"log"
	"sync"
	"time"

	"github.com/google/uuid"
)

type AlertRule struct {
	ID             string            `json:"id"`
	TenantID       string            `json:"tenant_id"`
	Name           string            `json:"name"`
	MetricName     string            `json:"metric_name"`
	StaticThreshold float64          `json:"static_threshold"`
	DurationWindow time.Duration     `json:"duration_window"`
	Labels         map[string]string `json:"labels"`
}

type AlertEvent struct {
	ID        string            `json:"id"`
	TenantID  string            `json:"tenant_id"`
	RuleID    string            `json:"rule_id"`
	Metric    string            `json:"metric"`
	Value     float64           `json:"value"`
	Severity  string            `json:"severity"` // "warning" | "critical"
	Labels    map[string]string `json:"labels"`
	Timestamp time.Time         `json:"timestamp"`
}

type Incident struct {
	ID          string            `json:"id"`
	TenantID    string            `json:"tenant_id"`
	Title       string            `json:"title"`
	State       string            `json:"state"` // Open -> Investigating -> Mitigated -> Resolved
	Severity    string            `json:"severity"`
	TriggerID   string            `json:"trigger_id"`
	Aggregated  *IncidentContext  `json:"aggregated"`
	CreatedAt   time.Time         `json:"created_at"`
	UpdatedAt   time.Time         `json:"updated_at"`
}

type IncidentContext struct {
	RelatedLogs       []string `json:"related_logs"`
	TraceGraphRoot    string   `json:"trace_graph_root"`
	RecentDeployments []string `json:"recent_deployments"`
}

type AlertCoordinator struct {
	mu        sync.RWMutex
	incidents map[string]*Incident
	silences  map[string]time.Time // tenant_id:rule_id -> expiry
}

func NewAlertCoordinator() *AlertCoordinator {
	return &AlertCoordinator{
		incidents: make(map[string]*Incident),
		silences:  make(map[string]time.Time),
	}
}

// ProcessAlertEvent routes incoming alert events through deduplication, silences, and state triggers
func (ac *AlertCoordinator) ProcessAlertEvent(ctx context.Context, event *AlertEvent) (*Incident, error) {
	ac.mu.Lock()
	defer ac.mu.Unlock()

	// 1. Silence check
	silenceKey := fmt.Sprintf("%s:%s", event.TenantID, event.RuleID)
	if expiry, exists := ac.silences[silenceKey]; exists {
		if time.Now().Before(expiry) {
			log.Printf("[Alertmanager] Event silenced under key: %s", silenceKey)
			return nil, nil
		}
		delete(ac.silences, silenceKey) // Silence expired
	}

	// 2. Deduplication check - search for existing Open/Investigating incidents for same metric & resource
	for _, inc := range ac.incidents {
		if inc.TenantID == event.TenantID && inc.TriggerID == event.RuleID && (inc.State == "Open" || inc.State == "Investigating") {
			log.Printf("[Alertmanager] Deduplicated event for incident: %s", inc.ID)
			inc.UpdatedAt = time.Now()
			return inc, nil
		}
	}

	// 3. Escalation and Slack/PagerDuty routing simulation
	ac.routeNotifications(event)

	// 4. Create new incident if critical
	if event.Severity == "critical" {
		rca := ac.compileRCA(event)
		incident := &Incident{
			ID:         uuid.New().String(),
			TenantID:   event.TenantID,
			Title:      fmt.Sprintf("CRITICAL alert fired: %s is %f", event.Metric, event.Value),
			State:      "Open",
			Severity:   event.Severity,
			TriggerID:  event.RuleID,
			Aggregated: rca,
			CreatedAt:  time.Now(),
			UpdatedAt:  time.Now(),
		}
		ac.incidents[incident.ID] = incident
		log.Printf("[Incident Coordinator] Provisioned new incident war room: %s", incident.ID)
		return incident, nil
	}

	return nil, nil
}

// UpdateIncidentState executes the state machine workflow
func (ac *AlertCoordinator) UpdateIncidentState(tenantID, incidentID, newState string) (*Incident, error) {
	ac.mu.Lock()
	defer ac.mu.Unlock()

	inc, exists := ac.incidents[incidentID]
	if !exists || inc.TenantID != tenantID {
		return nil, fmt.Errorf("incident not found")
	}

	// Valid transitions
	validTransition := false
	switch inc.State {
	case "Open":
		validTransition = (newState == "Investigating" || newState == "Resolved")
	case "Investigating":
		validTransition = (newState == "Mitigated" || newState == "Resolved")
	case "Mitigated":
		validTransition = (newState == "Resolved")
	case "Resolved":
		validTransition = false
	}

	if !validTransition {
		return nil, fmt.Errorf("invalid state transition from %s to %s", inc.State, newState)
	}

	inc.State = newState
	inc.UpdatedAt = time.Now()
	log.Printf("[Incident Coordinator] Incident %s transitioned to %s", incidentID, newState)
	return inc, nil
}

func (ac *AlertCoordinator) AddSilence(tenantID, ruleID string, duration time.Duration) {
	ac.mu.Lock()
	defer ac.mu.Unlock()
	ac.silences[fmt.Sprintf("%s:%s", tenantID, ruleID)] = time.Now().Add(duration)
}

func (ac *AlertCoordinator) routeNotifications(event *AlertEvent) {
	// Simulated routing outputs
	log.Printf("[Alert Routing] Slack webhook triggered -> Subject: [%s] resource %s. Value: %f",
		event.Severity, event.Labels["resource"], event.Value)
	if event.Severity == "critical" {
		log.Printf("[Alert Routing] PagerDuty escalation triggered -> Page on-call team for tenant %s", event.TenantID)
	}
}

func (ac *AlertCoordinator) compileRCA(event *AlertEvent) *IncidentContext {
	// Compile logs, traces, and GitOps deployments for Instant Root Cause Analysis (RCA)
	resource := event.Labels["resource"]
	if resource == "" {
		resource = "auth-service"
	}
	return &IncidentContext{
		RelatedLogs: []string{
			fmt.Sprintf("[%s] DBConnectionError: connection limit exceeded", time.Now().Add(-1*time.Minute).Format(time.RFC3339)),
			fmt.Sprintf("[%s] WARN: Response latency spiked to 4.2s for endpoint /login", time.Now().Add(-2*time.Minute).Format(time.RFC3339)),
		},
		TraceGraphRoot: fmt.Sprintf("tempo-trace-root-for-%s-573abf10", resource),
		RecentDeployments: []string{
			fmt.Sprintf("ArgoCD Sync at %s: Commit sha 'e52bbfa' (Deploy auth-service version: v1.4.2)", time.Now().Add(-15*time.Minute).Format(time.RFC3339)),
		},
	}
}

func (ac *AlertCoordinator) GetIncidents(tenantID string) []*Incident {
	ac.mu.RLock()
	defer ac.mu.RUnlock()
	var list []*Incident
	for _, inc := range ac.incidents {
		if inc.TenantID == tenantID {
			list = append(list, inc)
		}
	}
	return list
}

module atlas-monitoring

go 1.25

require (
	github.com/cilium/ebpf v0.17.3
	github.com/gin-gonic/gin v1.10.0
	github.com/google/gopacket v1.1.19
	github.com/google/uuid v1.6.0
	github.com/jackc/pgx/v5 v5.7.2
	github.com/nats-io/nats.go v1.39.0
	github.com/prometheus/client_golang v1.20.5
	github.com/redis/go-redis/v9 v9.7.0
	github.com/shirou/gopsutil/v3 v3.24.5
	github.com/spf13/viper v1.19.0
	go.uber.org/zap v1.27.0
	google.golang.org/grpc v1.70.0
	google.golang.org/protobuf v1.36.5
	k8s.io/client-go v0.32.1
	k8s.io/apimachinery v0.32.1
)

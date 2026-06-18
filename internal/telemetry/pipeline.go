package telemetry

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
)

type TelemetryPayload struct {
	TenantID  string            `json:"tenant_id"`
	Type      string            `json:"type"` // metrics, logs, traces
	Resource  string            `json:"resource"`
	Values    map[string]float64 `json:"values"`
	Labels    map[string]string `json:"labels"`
	Timestamp time.Time         `json:"timestamp"`
}

type TelemetryPipeline struct {
	rdb *redis.Client
}

func NewTelemetryPipeline(redisAddr string) *TelemetryPipeline {
	rdb := redis.NewClient(&redis.Options{
		Addr: redisAddr,
	})
	return &TelemetryPipeline{rdb: rdb}
}

// IngestTelemetry handles receiving and filtering OTLP metrics, logs, and traces
func (tp *TelemetryPipeline) IngestTelemetry(ctx context.Context, payload *TelemetryPayload) (*TelemetryPayload, error) {
	sanitizedLabels := make(map[string]string)
	
	for k, v := range payload.Labels {
		// Clean label checking using Redis sliding window
		isExplosive, err := tp.checkCardinalityLimit(ctx, payload.TenantID, payload.Resource, k, v)
		if err != nil {
			log.Printf("[Telemetry] Redis error during cardinality verification: %v", err)
		}

		if isExplosive {
			sanitizedLabels[k] = "atlas_dropped_cardinality"
			// Write audit alert log warning to tenant console log channel
			tp.writeAuditLog(payload.TenantID, fmt.Sprintf("High-cardinality label key '%s' dropped on resource '%s'", k, payload.Resource))
		} else {
			sanitizedLabels[k] = v
		}
	}

	payload.Labels = sanitizedLabels

	// Downstream routing triggers (Mocks for local integration testing)
	switch payload.Type {
	case "metrics":
		log.Printf("[VictoriaMetrics Ingestion] Tenant: %s | Resource: %s | Values: %v | Labels: %v", payload.TenantID, payload.Resource, payload.Values, payload.Labels)
	case "logs":
		log.Printf("[ClickHouse Ingestion] Tenant: %s | Resource: %s | Severity: %s | Message: %s", payload.TenantID, payload.Resource, payload.Labels["severity"], payload.Labels["message"])
	case "traces":
		log.Printf("[Tempo Ingestion] Tenant: %s | Resource: %s | SpanID: %s", payload.TenantID, payload.Resource, payload.Labels["span_id"])
	}

	return payload, nil
}

// checkCardinalityLimit tracks unique values using Redis HyperLogLog or Set with sliding window expiry
func (tp *TelemetryPipeline) checkCardinalityLimit(ctx context.Context, tenantID, resource, labelKey, labelVal string) (bool, error) {
	if tp.rdb == nil {
		return false, nil
	}

	now := time.Now().Unix()
	// Unique set key per minutes
	windowKey := fmt.Sprintf("cardinality:%s:%s:%s:%d", tenantID, resource, labelKey, now/60)

	// Add value to window set
	_, err := tp.rdb.SAdd(ctx, windowKey, labelVal).Result()
	if err != nil {
		return false, err
	}
	// Keep key for 2 minutes to cover sliding boundary
	tp.rdb.Expire(ctx, windowKey, 2*time.Minute)

	card, err := tp.rdb.SCard(ctx, windowKey).Result()
	if err != nil {
		return false, err
	}

	// Limit unique keys to 5 per minute for demo testing limits
	if card > 5 {
		return true, nil
	}

	return false, nil
}

func (tp *TelemetryPipeline) writeAuditLog(tenantID, message string) {
	log.Printf("[Tenant Audit Alert] ID: %s | Message: %s", tenantID, message)
}

func (tp *TelemetryPipeline) GinIngestHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		var payload TelemetryPayload
		if err := c.ShouldBindJSON(&payload); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		tenantID := c.GetString("tenant_id")
		if tenantID == "" {
			tenantID = payload.TenantID
		}
		payload.TenantID = tenantID

		ingested, err := tp.IngestTelemetry(c.Request.Context(), &payload)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		c.JSON(http.StatusOK, gin.H{"status": "ingested", "payload": ingested})
	}
}

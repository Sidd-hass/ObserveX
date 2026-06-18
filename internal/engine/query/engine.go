package query

import (
	"context"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"
)

type QueryEngine struct{}

func NewQueryEngine() *QueryEngine {
	return &QueryEngine{}
}

type AQLResult struct {
	PromQLQuery   string        `json:"promql_query"`
	ClickHouseSQL string        `json:"clickhouse_sql"`
	TelemetryData []TelemetryRow `json:"telemetry_data"`
}

type TelemetryRow struct {
	Timestamp time.Time              `json:"timestamp"`
	Type      string                 `json:"type"` // "metric" | "log"
	Name      string                 `json:"name"`
	Value     float64                `json:"value,omitempty"`
	Message   string                 `json:"message,omitempty"`
	Labels    map[string]string      `json:"labels"`
}

var (
	aqlRegex = regexp.MustCompile(`(?i)FROM\s+asset\("([^"]+)"\)\s+FETCH\s+([^\s]+(?:,\s*[^\s]+)*)(?:\s+WITHIN\s+([^\s]+))?`)
)

// CompileAndExecute compiles abstract query strings into PromQL and SQL, forcing tenant-id validation
func (qe *QueryEngine) CompileAndExecute(ctx context.Context, tenantID string, queryStr string) (*AQLResult, error) {
	if tenantID == "" {
		return nil, fmt.Errorf("tenant isolation violated: tenant_id must be provided")
	}

	matches := aqlRegex.FindStringSubmatch(queryStr)
	if len(matches) < 3 {
		return nil, fmt.Errorf("failed to parse AQL statement: query does not match syntax 'FROM asset(\"<name>\") FETCH <metrics/logs> WITHIN <time>'")
	}

	assetName := matches[1]
	fetchSpec := matches[2]
	window := "1h"
	if len(matches) > 3 && matches[3] != "" {
		window = matches[3]
	}

	// Parse duration
	duration, err := time.ParseDuration(window)
	if err != nil {
		duration = time.Hour
	}

	// 1. Generate PromQL
	// Injecting strict tenant filter bounds
	promQL := fmt.Sprintf(`avg_over_time(cpu_usage{tenant_id="%s", asset_id="%s"}[5m])`, tenantID, assetName)

	// 2. Generate ClickHouse SQL
	// Injecting strict tenant filter bounds
	chSQL := fmt.Sprintf(`SELECT timestamp, severity, message FROM logs WHERE tenant_id = '%s' AND asset_id = '%s' AND timestamp >= NOW() - INTERVAL %d SECOND ORDER BY timestamp DESC`,
		tenantID, assetName, int(duration.Seconds()))

	// 3. Mock dynamic chronological unified timeline output
	now := time.Now()
	var timeline []TelemetryRow

	// Add metrics points
	for i := 0; i < 10; i++ {
		t := now.Add(-time.Duration(i) * 5 * time.Minute)
		timeline = append(timeline, TelemetryRow{
			Timestamp: t,
			Type:      "metric",
			Name:      "cpu_usage",
			Value:     35.4 + float64(i%3)*5.2,
			Labels: map[string]string{
				"tenant_id": tenantID,
				"asset_id":  assetName,
				"host":      "host-srv-01",
			},
		})
	}

	// Add logs points if fetched
	if strings.Contains(strings.ToLower(fetchSpec), "logs") {
		timeline = append(timeline, TelemetryRow{
			Timestamp: now.Add(-2 * time.Minute),
			Type:      "log",
			Name:      "auth-service",
			Message:   "User login successful for user_id=4820",
			Labels: map[string]string{
				"tenant_id": tenantID,
				"asset_id":  assetName,
				"severity":  "info",
			},
		})
		timeline = append(timeline, TelemetryRow{
			Timestamp: now.Add(-12 * time.Minute),
			Type:      "log",
			Name:      "auth-service",
			Message:   "Failed login attempt - invalid signature token",
			Labels: map[string]string{
				"tenant_id": tenantID,
				"asset_id":  assetName,
				"severity":  "warning",
			},
		})
		if strings.Contains(queryStr, `severity="error"`) || !strings.Contains(queryStr, "severity=") {
			timeline = append(timeline, TelemetryRow{
				Timestamp: now.Add(-25 * time.Minute),
				Type:      "log",
				Name:      "auth-service",
				Message:   "Database connection pool exhausted, retrying in 250ms",
				Labels: map[string]string{
					"tenant_id": tenantID,
					"asset_id":  assetName,
					"severity":  "error",
				},
			})
		}
	}

	// Sort chronologically (oldest first)
	sort.Slice(timeline, func(i, j int) bool {
		return timeline[i].Timestamp.Before(timeline[j].Timestamp)
	})

	return &AQLResult{
		PromQLQuery:   promQL,
		ClickHouseSQL: chSQL,
		TelemetryData: timeline,
	}, nil
}

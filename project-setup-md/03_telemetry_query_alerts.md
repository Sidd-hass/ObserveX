# Project Atlas — High-Density Injection Prompt 3: Telemetry Pipelines, AQL, & Alert Trees

## Execution Directive
Generate the data processing pipelines, unified query compilation layer, and routing notification engines. Implement multi-tenant boundaries and data safety checks across all engines.

---

## Technical Stack Configuration
- Metrics Platform Engine: VictoriaMetrics (PromQL-compatible data ingestion).
- Structured Logging Storage: ClickHouse analytical batching database schemas.
- Distributed Tracing System: Grafana Tempo OTLP trace collection points.
- High-Cardinality Traffic Filter: Redis sliding-window cluster computation arrays.

---

## Technical Deliverables

### 1. Unified OTLP Receivers & High-Cardinality Stream Guards
- Build high-throughput ingestion entrypoints in Gin and gRPC that accept native OpenTelemetry format structures (Metrics, Logs, Traces). Direct components to their downstream storage engines: write metric streams to VictoriaMetrics, log streams to ClickHouse, and span vectors to Tempo.
- Implement an ingestion stream guard wrapper powered by a Redis sliding-window frequency algorithm. If an application streams telemetry data containing explosive high-cardinality label keys (such as unique session IDs or dynamic tokens), the stream guard must strip the high-cardinality key, replace it with a sanitized flag (`atlas_dropped_cardinality`), and write an alert warning to the tenant's system audit log.

### 2. Unified AQL (Atlas Query Language) Compilation Engine
- Implement a unified query interpreter engine in `internal/engine/query/engine.go` designed to eliminate the need to jump between separate storage windows when investigating issues.
- The AQL engine must ingest abstract query strings (e.g., `FROM asset("auth-service") FETCH metrics(cpu), logs(severity="error") WITHIN 1h`). It must compile the parameters, rewrite the input into concurrent execution pipelines (generating PromQL commands for VictoriaMetrics and SQL expressions for ClickHouse logs), inject the tenant's `tenant_id` context as a strict filter constraint, and return a single, synchronized chronological telemetry JSON stream to the UI.

### 3. Alertmanager Routing Trees, On-Call Calendars, & Incident War Rooms
- Implement database structures for alert rule configurations, supporting static thresholds, missing data signals, and composite alerting parameters.
- Build a multi-tier alert routing engine that matches incoming alert alerts against label matrices, sorting notifications into specific escalation paths, support groups, and on-call schedules. Include built-in features for alarm deduplication, event suppression rules, silences, maintenance windows, and third-party delivery pipelines (Slack webhooks, PagerDuty integration).
- Build the Incident Lifecycle Coordinator state machine (`Open` -> `Investigating` -> `Mitigated` -> `Resolved`). When a critical alert fires, it must automatically create a dedicated war room context payload, auto-aggregating related log blocks, trace graphs, and recent GitOps deployment event histories (ArgoCD webhooks) to provide instant root cause analysis (RCA).

---

## Acceptance Verification
1. The AQL parser successfully blocks cross-tenant query attempts by forcing tenant-id filters directly into all compiled PromQL and SQL strings.
2. Ingesting high-cardinality label configurations drops the explosive tracking labels within 5 seconds of matching the tracking limit in Redis, maintaining system performance.
3. Critical alert triggers automatically provision an active incident state tracker containing correlated log events and deployment timestamps.
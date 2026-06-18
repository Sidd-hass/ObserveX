# Project Atlas — High-Density Injection Prompt 2: Asset Graph & Multi-OS Discovery Agent

## Execution Directive
Build the complete Asset Engine and Discovery framework. The platform treats assets as the central data model for all metrics, logs, and traces. Provide fully functional code blocks with zero comments standing in place of real logic loops. Every component must be fully compilable into native binaries for both Windows (`agent.exe`) and Linux distributions.

---

## Technical Stack Configuration
- Graph Storage Core: PostgreSQL recursive Common Table Expression (CTE) service optimization queries.
- Communication Tunnels: Protocol Buffers v3 and high-performance gRPC streaming.
- Ingestion Target: Sustained continuous batch pipelines processing >10,000 asset entries per second with absolute idempotency guardrails.

---

## Technical Deliverables

### 1. Asset Type Constants Registry & Recursive CTE Dependency Graph
- Write the PostgreSQL migration schemas establishing the core `assets` data records tracking: `id` (UUID), `tenant_id`, `external_id`, `source_system` (`kubernetes`|`docker`|`agent`|`aws`), `type` (`server`, `k8s_pod`, `microservice`, `database`), `labels` (indexed JSONB map), `health_status`, and a live `health_score` (0-100).
- Implement a comprehensive Go domain service that builds recursive relational graph lookups via PostgreSQL CTEs to return full dependency mapping arrays (`Dependencies` and `DependedOnBy`). The graph engine must map parent-child nesting hierarchies alongside multi-hop service communication flows.

### 2. High-Performance Bulk gRPC Control Plane Ingestion Channels
- Create the structural proto definition file `proto/asset.proto` mapping the `BulkUpsertAssets` gRPC streaming transaction method.
- Implement the backend gRPC server handler leveraging pgx batch commands to handle large data dumps. 
- Implement a matching HTTP REST endpoint supporting server-side cursor pagination, full-text keyword search across assets, and complex JSONB label matches (e.g., matching inputs like `labels @> '{"app": "gateway", "env": "production"}'`).

### 3. Dual-OS Background Agent Daemon & Live Kubernetes Watcher Loops
- Implement `internal/engine/discovery/kubernetes/discoverer.go` using the official `k8s.io/client-go` package. Mount shared informers that watch for live Pod, Node, Namespace, and Deployment modifications, convert those shifts into standardized Asset models, and broadcast notifications over the NATS JetStream `ASSETS` topic.
- Build the standalone host agent subsystem inside `cmd/agent/main.go` utilizing conditional compilation directives to manage dual-OS environments seamlessly:
  - System Resource Scraper: Leverage `gopsutil` packages to poll performance data (CPU core distributions, memory paging metrics, disk block usage, and hardware network performance matrices).
  - Linux Network Mapper: Inject `cilium/ebpf` hooks tracking raw socket transfers to dynamically map multi-tenant inter-pod network layouts.
  - Windows Network Mapper: Detect a Windows platform target at compile time to run an alternate packet analyzer path using `gopacket` WinPcap bindings or native Event Tracing for Windows (`ETW`) socket maps to capture runtime dependencies.
- Compress and stream all collected parameters to the central master engine using a secure, bi-directional gRPC channel.

---

## Acceptance Verification
1. Running `GOOS=windows go build ./cmd/agent` and `GOOS=linux go build ./cmd/agent` yields functional cross-platform binaries.
2. The recursive graph queries successfully trace and resolve complex 3-hop asset dependency maps in under 50 milliseconds.
3. Sending identical or duplicate asset registration commands is handled safely via pgx batch queries, updating properties cleanly without throwing database resource lock conflicts.
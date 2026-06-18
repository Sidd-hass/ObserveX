# Project Atlas — High-Density Injection Prompt 1: Foundation & Dark UI Shell

## Execution Directive
Act as a team of Principal Architects and Lead Engineers. Your objective is to build the exact foundational scaffold and dark-functional UI shell for Project Atlas. You must output production-ready, compilable, and highly optimized code block structures. No stubs, placeholders, or empty logic segments. Ensure complete multi-platform stability across Windows and Linux environments.

---

## Technical Stack Configuration
- Backend Core: Go 1.25+, Clean Architecture with Domain-Driven Design (DDD).
- Configurations: Viper engine loading systems using OS-agnostic path tools.
- Data Warehouses: PostgreSQL (via pgx/v5 connection pooling with native Goose migrations) and ClickHouse columnar array batches.
- Event Broker: NATS JetStream enforcing strict multi-tenant context routing queues (subject: `atlas.tenant.<tenant_id>.*`).
- UI Layer: React 19, Vite, TypeScript, Tailwind CSS v4, and shadcn/ui.

---

## Technical Deliverables

### 1. Cross-Platform Go Monolith Framework & Lifecycle Manager
- Generate a robust `go.mod` file pinning exact, stable versions of Gin, gRPC, pgx/v5, go-redis/v9, nats.go, and zap.
- Build `cmd/atlas/main.go` initializing all cross-cutting infrastructure clients via Viper. Ensure all system write/read layers utilize `path/filepath` to resolve file locations cleanly on both Windows filesystems and Linux roots.
- Implement an OS signal listener (`os.Interrupt`, `syscall.SIGTERM`) that intercepts cancellation events, triggering an ordered, graceful shutdown of database connection pools, open gRPC channels, and NATS message consumers.

### 2. Multi-Tenant Middlewares & PostgreSQL Base Migrations
- Write initial SQL Goose migrations establishing database tables for `tenants`, `users`, `roles`, and `permissions` inside PostgreSQL.
- Implement a Gin HTTP middleware layer that intercepts incoming Keycloak OIDC JWT signatures. The middleware must validate signatures via Keycloak public keys, extract the `tenant_id` scope from custom claims, and inject it securely into an extended `context.Context` payload wrapper to force multi-tenant boundary checks down to your data repository layers.
- Inject internal platform health instrumentation hooks tracking `atlas_master_cpu_usage_percent` and `atlas_master_memory_bytes` inside an unauthenticated `/internal/metrics` Prometheus scraping endpoint.

### 3. Dark-Functional UI Shell & Triple-Lens Role Selector Selector
- Implement the core frontend app shell utilizing Tailwind CSS v4 custom variables mapped to a highly dense operational palette designed to maximize informational data density:
  - Base Application Background: `--color-bg-base: #0F1117`
  - Container Surfaces & Sidebars: `--color-bg-surface: #161B27`
  - Input Borders & Splitters: `--color-border: #1E2535`
  - Main Interactive Accent Flag: `--color-border-focus: #00D4B4` (Electric Teal)
- Build the global structural layout containing the **Triple-Lens Switcher Workspace Workspace Selector** (`[ DevOps | SRE | Security ]`). Clicking a lens must dynamically rearrange sidebar navigation layout components and swap global feature states without refreshing the page.
- Build a global command palette interface modal (`Cmd+K` / `Ctrl+K`) that searches across assets, log traces, and firing alerts. The command palette dropdown must render live mini-sparkline metric charts next to searched resources to provide instant operational insight.

---

## Acceptance Verification
1. Monorepo backend compiles perfectly using `go build ./cmd/atlas/...` on both Windows and Linux hosts.
2. Running `docker compose -f deploy/docker/docker-compose.dev.yml up` triggers active, healthy local instances of Keycloak, PostgreSQL, ClickHouse, and NATS.
3. Middleware intercepts unauthenticated HTTP traffic, terminating requests immediately with explicit 401 Unauthorized codes.
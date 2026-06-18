# Project Atlas — High-Density Injection Prompt 4: Asset Explorer & Topology UI

## Execution Directive
You are the Principal Frontend Architect. Your job is to deliver the interactive user interface screens using React 19 and TypeScript. The UI must match the look, feel, and responsiveness of Datadog and Grafana Cloud while enforcing the platform's high-density design guidelines.

---

## Technical Stack Configuration
- Virtual Table Engine: TanStack Table matched with TanStack Virtual for 60fps virtualization across >100,000 records.
- Graph Topology Visualization: Apache ECharts (`graph` layout with force configuration algorithms).
- Live Client Synchronization: Continuous React Context bindings communicating with a background WebSocket service.

---

## Technical Deliverables

### 1. High-Density Virtualized Asset Inventory Explorer Grid
- Implement `web/src/features/asset-explorer/AssetInventory.tsx` leveraging TanStack Table and TanStack Virtual to render heavy multi-tenant infrastructure lists without browser lag or performance drops.
- Build an absolute filtering toolbar allowing operators to segment the visible inventory by Environment, Operational Health State, Asset Type, and dynamic label selectors (e.g., filtering for `tier=backend`).

### 2. Context-Preservation Right Sliding Detail Drawers
- Eliminate disruptive page wipes by implementing right-side sliding detail drawers using `shadcn/ui` components.
- When an engineer clicks an asset row, a timeline log event, or an active alert notification, a detailed context panel must slide out, occupying 45% of the screen layout width. The panel must display live metric timelines, trace waterfall paths, open security CVE data, and active on-call runbooks for that resource while keeping the underlying parent dashboard page and scroll position completely intact.

### 3. Real-Time 2D Force-Directed Network Topology Canvas Layout
- Build an advanced infrastructure map interface using Apache ECharts (`graph` layout with force configuration). The canvas dynamically plots assets as nodes and their operational dependencies as network connection edges.
- Overlay real-time operational health indicators onto the canvas nodes using color-coded states (Teal for healthy, Amber for warning, Red for critical failures).
- Wire a global WebSocket client context into the canvas view to automatically recalculate and update node colors and health attributes as alerts and system changes arrive over NATS JetStream.

---

## Acceptance Verification
1. Asset lists containing over 100,000 items maintain smooth 60fps virtualization performance while scrolling.
2. Opening a detail drawer updates the viewport side layout without resetting parent query inputs or scrolling progress positions.
3. The Apache ECharts canvas dynamically re-arranges node shapes based on NATS WebSocket event updates without execution lags.
# 10. Technical Trade-offs and Architectural Decisions

Every engineering system is a study in trade-offs. No architecture is universally "best"—every decision involves balancing development velocity, infrastructure cost, operational complexity, scalability, and performance.

This document critically evaluates every major architectural and technology choice made in **Meetx**, contrasting what was chosen against viable industry alternatives, detailing the pros and cons, and explaining under which conditions an alternative would be superior.

---

## 1. WebRTC Topology: Stream Video SFU vs. Custom SFU vs. P2P Mesh

| Dimension | Chosen: Stream Video (Managed SFU) | Alternative A: Custom SFU (Mediasoup / Pion) | Alternative B: Pure P2P Mesh (Native WebRTC) |
| :--- | :--- | :--- | :--- |
| **Infrastructure Management** | Zero. Managed global edge cluster. | High. Provisioning, TURN servers, autoscaling. | Zero (client-to-client). |
| **Max Call Size** | 100+ participants with active-speaker routing. | 500+ participants with custom tuning. | 4 to 6 participants max. |
| **Client Bandwidth (N=10)** | Low: 1 uplink, selective downlinks. | Low: 1 uplink, selective downlinks. | Fatal: 9 uplinks, 9 downlinks ($N \times (N-1)$). |
| **Time-to-Market** | 1-2 weeks. | 2-4 months. | 2-3 weeks. |
| **Cost at Low Scale** | Free tier (generous monthly allowances). | Fixed VM costs (AWS EC2 / DigitalOcean). | Free. |
| **Cost at Massive Scale** | Scales per participant-minute (can get expensive).| Very cheap per raw bandwidth hour. | Zero server bandwidth cost. |

### Why Stream Video SFU Was Chosen:
- **Focus on Product Engineering**: Writing a custom SFU in C++ (Mediasoup) or Go (Pion) requires deep WebRTC systems knowledge, manual TURN server deployment across geographic regions, and complex autoscaling logic.
- **Battle-Tested Reliability**: Stream provides built-in Simulcast, automated bandwidth estimation (BWE), jitter buffering, and mobile network handoff out of the box.

### When Would an Alternative Be Better?
- **Choose Custom SFU (Mediasoup/Pion)**: If Meetx scales to tens of millions of call minutes monthly where third-party SaaS per-minute pricing exceeds the salary of dedicated WebRTC infrastructure engineers.
- **Choose P2P Mesh**: If the application was strictly designed for 1-on-1 private telemedicine or confidential legal consultations where media must never touch an intermediary server.

---

## 2. Framework & Architecture: Next.js 14 App Router vs. Vite SPA vs. Pages Router

| Dimension | Chosen: Next.js 14 App Router | Alternative A: Vite React SPA | Alternative B: Next.js Pages Router |
| :--- | :--- | :--- | :--- |
| **Rendering Model** | Hybrid (RSC + Client Components) | 100% Client-Side Rendering (CSR) | SSR / SSG with `getServerSideProps` |
| **Backend Integration** | Native Server Actions (`'use server'`) | Requires separate Express/NestJS backend | Requires `/api/*` REST route handlers |
| **Initial Page Load (FCP)** | Instant: Server-rendered HTML shells | Slower: Must download full JS bundle first | Fast: Server-rendered HTML |
| **Mental Model & Complexity** | Higher (Server/Client boundary rules) | Simplest (pure client-side state) | Moderate |

### Why Next.js 14 App Router Was Chosen:
- **Full-Stack in a Single Project**: Next.js Server Actions allow us to write secure server-side logic (token generation, host admission verification) directly alongside our components without setting up a separate Node.js repository.
- **Zero-Bundle-Size Server Components**: Shell layouts, metadata, and static landing components render on the server, keeping client bundle sizes lean.

### When Would an Alternative Be Better?
- **Choose Vite SPA**: If the application was an offline-first desktop app wrapped in Electron, or if the development team consisted entirely of junior frontend developers unfamiliar with the server/client component paradigm.

---

## 3. Data & State Tier: Dual-BaaS (Clerk + Stream) vs. Self-Hosted Database (PostgreSQL + Redis)

| Dimension | Chosen: Dual-BaaS (Clerk + Stream) | Alternative: Self-Hosted PostgreSQL + Redis |
| :--- | :--- | :--- |
| **Database Ops** | Zero DBA overhead; no connection pooling issues. | Requires backups, migrations, connection poolers (PgBouncer). |
| **Real-time Sync** | Native via Stream WebSockets. | Requires custom Socket.io / WebSocket server. |
| **Data Ownership** | Vendor-hosted (Clerk / Stream). | 100% data ownership on your own database. |
| **Development Velocity**| Immediate. Focus entirely on UI and features. | Moderate. Requires schema designs, migrations, ORM setup. |
| **Complex Queries** | Limited to key-value metadata lookups. | Unlimited: SQL joins, aggregations, time-series analysis. |

### Why Dual-BaaS Was Chosen:
- **Optimal for Serverless Edge**: Traditional databases struggle with serverless functions because thousands of ephemeral lambda invocations can exhaust connection pools. Clerk and Stream communicate over stateless HTTPS and managed WebSockets, making them native serverless citizens.
- **Eliminates Accidental Complexity**: Meetx does not require relational data models or complex SQL joins. It needs verified identities (Clerk) and real-time room states (Stream).

### When Would an Alternative Be Better?
- **Choose PostgreSQL + Redis**: If Meetx needed persistent enterprise features such as organization-wide call analytics dashboards, compliance audit logs (HIPAA/GDPR), or cross-channel user search.

---

## 4. API Layer: Server Actions vs. REST API Routes (`/api/*`)

| Dimension | Chosen: Next.js Server Actions | Alternative: REST API Routes (`/api/*`) |
| :--- | :--- | :--- |
| **Type Safety** | End-to-end native TypeScript RPC. | Requires manual typing or Zod/tRPC schemas. |
| **Boilerplate** | 1 line: `'use server'` atop the function. | Requires `Request`, `Response`, route files, JSON parsing. |
| **Client Invocation** | Direct function call: `await admitUser(...)`. | `fetch('/api/admit', { method: 'POST', body: ... })`. |
| **External Interoperability** | Web-only (tightly coupled to Next.js). | High. Can be called by mobile apps, cURL, webhooks. |

### Why Server Actions Were Chosen:
- **Developer Experience**: Invoking server functions directly from client components eliminates `fetch` boilerplate, error serialization, and manual URL route maintenance.
- **Automatic CSRF Protection**: Next.js automatically validates Origin/Host headers for Server Actions.

### When Would an Alternative Be Better?
- **Choose REST API Routes**: If Meetx needed a public developer API where third-party services could programmatically create meetings using API keys, or if a native Swift/Kotlin mobile application needed to consume the same endpoints.

---

## 5. In-Meeting Chat: Ephemeral Metadata + WebSockets vs. Dedicated Chat Database

| Dimension | Chosen: Stream Events + Metadata Buffer | Alternative: Dedicated Chat DB (Firebase / Supabase) |
| :--- | :--- | :--- |
| **Cost** | Free (included in existing Stream bandwidth). | Additional monthly database / read-write bill. |
| **Latency** | Immediate (direct WebRTC signaling socket). | Dependent on DB subscription latency (150-400ms). |
| **Data Lifecycle** | Automatically disappears when call ends. | Requires manual TTL (Time-To-Live) cron cleanup scripts. |
| **Message Capacity** | Capped at 50 rolling messages in metadata. | Millions of messages. |

### Why Ephemeral Sync Was Chosen:
- **Matches User Expectations**: Meeting chat in platforms like Zoom is inherently ephemeral. Participants use it for quick links and questions during the call. Storing temporary messages in an expensive persistent database creates unnecessary data liability and maintenance overhead.

### When Would an Alternative Be Better?
- **Choose Dedicated Chat DB**: If Meetx was an async collaboration suite (like Slack or Microsoft Teams) where the chat room exists *before, during, and after* the video call.

---

## 6. UI Architecture: Tailwind CSS + Shadcn UI vs. Component Libraries (MUI / Ant Design)

| Dimension | Chosen: Tailwind CSS + Shadcn UI | Alternative: Material UI (MUI) / Ant Design |
| :--- | :--- | :--- |
| **Bundle Impact** | Minimal (purged utility classes, zero runtime). | Heavy runtime CSS-in-JS (Emotion / styled-components). |
| **Customization** | Complete. You own the component source code. | Difficult. Requires overriding complex theme objects. |
| **Modern Dark Mode** | Built-in via Tailwind `dark:` classes. | Requires complex theme provider context switches. |
| **Accessibility** | 100% WAI-ARIA compliant via Radix UI primitives. | Built-in accessible components. |

### Why Tailwind + Shadcn Was Chosen:
- **Zero Runtime Overhead**: Tailwind generates plain CSS at compile time. Runtime CSS-in-JS engines like Emotion introduce JavaScript execution lag during heavy WebRTC video rendering.
- **Design Flexibility**: Video conferencing interfaces require bespoke layouts (video tile grids, floating glassmorphic bars, collapsible drawers) that are cumbersome to implement with opinionated component frameworks.

---

## Architectural Decision Summary Matrix

```mermaid
graph TD
    A["Architectural Decision Requirements"] --> B["Media: Low Latency & High Scale"]
    A --> C["Data: Serverless & Zero Ops"]
    A --> D["Backend: Type Safety & Velocity"]
    A --> E["Frontend: Zero Runtime Style Overhead"]

    B -->|"Choice"| B1["Stream Video SFU"]
    C -->|"Choice"| C1["Dual-BaaS: Clerk + Stream"]
    D -->|"Choice"| D1["Next.js Server Actions"]
    E -->|"Choice"| E1["Tailwind CSS + Shadcn UI"]

    B1 -.->|"Alternative"| B2["Mediasoup Custom SFU (High Ops)"]
    C1 -.->|"Alternative"| C2["PostgreSQL + Redis (Connection Pool Issues)"]
    D1 -.->|"Alternative"| D2["REST /api/* (Boilerplate Heavy)"]
    E1 -.->|"Alternative"| E2["Material UI (Runtime CSS-in-JS Lag)"]
```

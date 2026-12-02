# 14. Last-Minute Interview Revision Cheat Sheet

*Use this 15-minute quick-reference guide right before stepping into your technical interview.*

---

## 1. The 30-Second Elevator Pitch
> "Meetx is an enterprise video conferencing web platform built with Next.js 14 App Router, WebRTC via Stream Video's Selective Forwarding Unit (SFU), and Clerk authentication. It features 1-click instant calls, scheduling, active-speaker layouts, screen sharing, ephemeral in-call chat, and a host admission waiting room. It is fully serverless with zero dedicated database overhead, deploying on Vercel with edge-authenticated Server Actions."

---

## 2. File Path Quick-Reference Table

| File Path | Core Responsibility | Key Function / Export |
| :--- | :--- | :--- |
| `app/(root)/(home)/page.tsx` | Main dashboard; displays upcoming time & action cards | Page component |
| `app/(root)/meeting/[id]/page.tsx` | Dynamic meeting route; wraps call in `StreamCall` & `StreamTheme` | Dynamic route handler |
| `actions/stream.actions.ts` | Server Actions; signs JWTs and authorizes host admissions | `tokenProvider()`, `admitUser()` |
| `components/MeetingRoom.tsx` | Renders video layouts (grid/speaker), controls, and drawers | `MeetingRoom` (memoized) |
| `components/MeetingSetup.tsx` | Pre-call device preview (camera/mic toggles) and waiting room gate | `MeetingSetup` |
| `components/MeetingChat.tsx` | In-call ephemeral live chat UI | `MeetingChat` |
| `hooks/useMeetingChat.ts` | Custom hook for WebSocket message broadcast and metadata fallback | `useMeetingChat()` |
| `components/JoinRequestsManager.tsx` | Host interface for polling and admitting knocking participants | `JoinRequestsManager` |
| `providers/StreamClientProvider.tsx`| Client provider initializing `StreamVideoClient` with Clerk auth | `StreamVideoProvider` |
| `middleware.ts` | Clerk edge middleware protecting dashboard and meeting routes | `clerkMiddleware()` |

---

## 3. 20 Core Concepts in 1 Sentence Each

1. **WebRTC**: An open web standard providing real-time audio, video, and data communication directly between browsers and servers.
2. **SFU (Selective Forwarding Unit)**: A media server that receives one video stream per participant and selectively routes it to others without transcoding.
3. **P2P Mesh**: A direct peer-to-peer topology that breaks down beyond 4-5 participants due to $N \times (N-1)$ uplink bandwidth saturation.
4. **Signaling**: The out-of-band exchange of SDP offers, answers, and network information (via WebSockets) required to negotiate a WebRTC connection.
5. **SDP (Session Description Protocol)**: A text-based format describing media capabilities (codecs, resolutions, encryption keys) of an endpoint.
6. **STUN (Session Traversal Utilities for NAT)**: A protocol that discovers a client's public IP address and port behind standard NAT routers.
7. **TURN (Traversal Using Relays around NAT)**: A fallback relay server that proxies media packets when symmetric NAT blocks direct P2P connections.
8. **ICE (Interactive Connectivity Establishment)**: The framework that evaluates host, server-reflexive, and relay candidates to find the best media path.
9. **Simulcast**: Encoding and sending video at multiple resolutions (high, medium, low) so the SFU can match downstream subscriber bandwidth.
10. **BWE (Bandwidth Estimation)**: Real-time algorithms that calculate available network capacity and dynamically throttle video bitrates.
11. **Jitter Buffer**: An elastic buffer on the receiver that smooths out irregular packet arrival times to prevent audio stutter.
12. **Opus**: The premier WebRTC audio codec, scaling dynamically from 6 kbps to 510 kbps with built-in packet loss concealment.
13. **VP8**: An open-source video codec optimized for fast real-time encoding and low CPU consumption in web browsers.
14. **React Server Components (RSC)**: Components that render strictly on the server, adding zero kilobytes to the client JavaScript bundle.
15. **Server Actions**: Server-side TypeScript functions invoked directly from client components over secure HTTP POST RPCs.
16. **`useMemo`**: A React hook that caches the result of a computation or JSX element to prevent unnecessary re-rendering during parent state changes.
17. **Dynamic Viewport Height (`100dvh`)**: A modern CSS unit that dynamically tracks visible mobile screen height, adjusting for mobile address bars and virtual keyboards.
18. **Dual-BaaS**: An architecture using Backend-as-a-Service providers (Clerk for Auth, Stream for Call State) to eliminate self-hosted database ops.
19. **Clock Drift**: Time divergence between servers; mitigated in Meetx by backdating JWT issue timestamps by 60 seconds.
20. **UUID v4**: A 122-bit cryptographically random identifier used for meeting IDs to prevent brute-force room enumeration attacks.

---

## 4. 10 Common Interview Traps & How to Avoid Them

### Trap 1: Saying "I built a WebRTC SFU from scratch."
- **Why it's a trap**: Interviewers know building an SFU in C++ or Go takes a dedicated systems team months.
- **The Right Answer**: "I used Stream Video's managed global SFU SDK for media routing, and I focused on application architecture, state synchronization, security gates, and React media optimization."

### Trap 2: Claiming Meetx uses PostgreSQL or MongoDB.
- **Why it's a trap**: If the interviewer asks to see your schema or Prisma migrations, you will be caught fabricating.
- **The Right Answer**: "Meetx intentionally uses a Dual-BaaS architecture. Clerk stores identities and sessions, while Stream coordinates room states and custom metadata. This eliminated database connection pool bottlenecks in a serverless environment."

### Trap 3: Confusing WebSockets with WebRTC.
- **Why it's a trap**: Signaling uses WebSockets (TCP); audio/video media uses WebRTC (UDP/SRTP).
- **The Right Answer**: "WebSockets are used for signaling and chat metadata where guaranteed delivery is required. WebRTC SRTP over UDP is used for media streams where low latency (<200ms) is prioritized over re-transmissions."

### Trap 4: Saying "React re-renders cause video lag."
- **Why it's a trap**: React re-rendering alone does not cause video lag. The issue was **unmounting and remounting the `<video>` element** in the DOM.
- **The Right Answer**: "The root cause of video flickering was track tearing caused by declaring the layout component inline inside `MeetingRoom.tsx`. On every audio tick, React unmounted the DOM node. Using `useMemo` stabilized the DOM reference."

### Trap 5: Saying "Server Actions are just REST endpoints."
- **Why it's a trap**: Server Actions are RPC-based, run on HTTP POST, integrate directly with React transitions, and provide native TypeScript type safety without URL route management.

### Trap 6: Forgetting how symmetric NAT affects WebRTC.
- **Why it's a trap**: If you say STUN works 100% of the time, the interviewer knows you don't understand networking.
- **The Right Answer**: "STUN fails under Symmetric NAT because port mappings change per destination. In those scenarios, TURN over TLS (port 443) acts as a relay."

### Trap 7: Believing client-side validation is enough for host admission.
- **Why it's a trap**: Anyone can modify client JavaScript or trigger network requests.
- **The Right Answer**: "Host authorization is enforced server-side inside the `admitUser()` Server Action by comparing the authenticated Clerk session against `call.created_by.id`."

### Trap 8: Explaining chat messages as being stored in local state only.
- **Why it's a trap**: If chat only exists in local state, late joiners would never see past messages.
- **The Right Answer**: "We use a dual-channel sync engine: WebSocket events for immediate broadcast, and a 50-message rolling buffer in call custom metadata for late-joining participant hydration."

### Trap 9: Overlooking mobile viewport behavior.
- **Why it's a trap**: Mobile browsers collapse address bars and open virtual keyboards, breaking standard `100vh` layouts.
- **The Right Answer**: "We use `100dvh` combined with floating glassmorphic controls and responsive bottom drawer sheets."

### Trap 10: Not knowing what happens when a token expires.
- **Why it's a trap**: Real meetings often exceed 60 minutes.
- **The Right Answer**: "We pass an async `tokenProvider` function to `StreamVideoClient`. The SDK proactively invokes it 5 minutes before token expiration, fetching a refreshed JWT without dropping the active call."

---

## 5. Rapid-Fire Technical Q&A (Quick Practice)

- **Q: What is the default layout in Meetx?**
  - *A: Speaker layout with participants bar on the right (`speaker-left` internal enum).*
- **Q: Which audio codec is used?**
  - *A: Opus.*
- **Q: What is the meeting ID format?**
  - *A: UUID v4 (e.g., `3fa85f64-5717-4562-b3fc-2c963f66afa6`).*
- **Q: Where is `STREAM_SECRET_KEY` stored?**
  - *A: Strictly in server environment variables, accessed only inside `'use server'` actions.*
- **Q: How does the waiting room update without WebSockets?**
  - *A: `JoinRequestsManager` polls `call.get()` every 3 seconds with a shallow equality comparator.*
- **Q: How many messages does the ephemeral chat buffer retain?**
  - *A: Up to 50 rolling messages in `custom.chatMessages`.*
- **Q: Which hook checks if the user is authenticated on the client?**
  - *A: Clerk's `useUser()`.*
- **Q: What CSS library provides the design system?**
  - *A: Tailwind CSS with Shadcn UI components.*
- **Q: How is clock drift mitigated?**
  - *A: Backdating the JWT `issued` timestamp by 60 seconds.*
- **Q: What happens if you run `next build` without internet?**
  - *A: `next/font/google` fails trying to download Inter; type checking (`tsc --noEmit`) passes cleanly.*

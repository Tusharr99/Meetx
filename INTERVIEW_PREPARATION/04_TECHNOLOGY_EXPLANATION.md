# 04. Technology Deep Dive — Meetx

This document provides a comprehensive technical examination of every framework, library, protocol, and external service actually utilized in **Meetx**. Each technology is analyzed across 10 key technical dimensions.

---

## 1. Next.js 14 (App Router & Server Actions)

### 1. What is it?
Next.js is an open-source React framework developed by Vercel that enables hybrid static and server-rendered web applications, automatic code splitting, file-system routing, and built-in serverless functions.

### 2. Why is it used?
Meetx required a full-stack framework where server-side logic (authenticating API keys, token generation, host permission validation) could coexist seamlessly with high-performance client-side media rendering.

### 3. Where is it used in Meetx?
- Entire routing system in the `app/` directory (`app/(root)/...`, `app/(auth)/...`).
- Backend Server Actions in [`actions/stream.actions.ts`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/actions/stream.actions.ts).
- Global route protection in [`middleware.ts`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/middleware.ts).
- Error boundaries in [`app/error.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/app/error.tsx) and 404 handling in [`app/not-found.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/app/not-found.tsx).

### 4. How does it work?
Next.js compiles TypeScript via SWC. Under the App Router architecture, all components inside `app/` are **React Server Components (RSC)** by default unless marked with `'use client'`. Server Actions marked with `'use server'` compile into secure RPC (Remote Procedure Call) POST endpoints with encrypted action IDs.

### 5. What problem does it solve?
Eliminates the need to maintain an independent Express.js or Fastify backend server. Avoids client-side exposure of API secrets and automates route-based code splitting.

### 6. Advantages
- Built-in Server Actions eliminate REST API boilerplate.
- Hybrid rendering: Server components send zero JavaScript to the client for static wrappers.
- Native TypeScript and Tailwind support.

### 7. Disadvantages
- Steeper learning curve around Server vs. Client component boundaries.
- Tight coupling to Node.js / Vercel deployment primitives.

### 8. Alternatives
- Vite + React SPA + Express.js backend.
- Remix (React Router v7).
- Astro.

### 9. Why alternatives were not selected
Vite SPA exposes API logic or requires hosting a separate backend server. Remix is capable, but Next.js has vastly superior ecosystem documentation and native SDK support from both Clerk and Stream.

### 10. What happens if removed?
The application would need to be split into two separate codebases: a client-side Single Page Application (SPA) and an independent Express/NestJS backend for tokens and database coordination.

---

## 2. Stream Video SDK (`@stream-io/video-react-sdk` & `@stream-io/node-sdk`)

### 1. What is it?
A managed video calling and audio streaming infrastructure platform offering client SDKs and a global edge SFU network.

### 2. Why is it used?
Building real-time WebRTC infrastructure with multi-party video, audio level detection, recording, simulcast, and device management from scratch takes months of specialized systems engineering. Stream provides these capabilities ready for production.

### 3. Where is it used in Meetx?
- **Frontend**: `StreamVideoProvider.tsx`, `MeetingRoom.tsx`, `MeetingSetup.tsx`, `CallList.tsx`, `useGetCalls.ts`.
- **Backend**: `actions/stream.actions.ts` via `StreamClient` to generate tokens, query calls, update custom metadata, and dispatch real-time events.

### 4. How does it work?
The client establishes a signaling WebSocket connection to Stream's coordinator. The coordinator negotiates an SDP (Session Description Protocol) handshake. Media tracks (camera, microphone) are encrypted via SRTP and transmitted to the nearest Stream SFU edge server.

### 5. What problem does it solve?
Solves the fundamental bandwidth limitation of Peer-to-Peer (P2P) mesh networks and removes the need to deploy and manage TURN/STUN and media relay servers.

### 6. Advantages
- Built-in Selective Forwarding Unit (SFU) with adaptive video quality (Simulcast).
- Rich React component hooks (`useCallStateHooks`, `useCallCallingState`, `useCallCustomData`).
- WebRTC track orchestration handled automatically under the hood.

### 7. Disadvantages
- Commercial service with monthly active user (MAU) and participant-minute pricing tiers.
- Dependency on external infrastructure uptime.

### 8. Alternatives
- Agora RTC SDK.
- LiveKit (Open Source SFU).
- Twilio Video (Deprecated).
- 100ms.

### 9. Why alternatives were not selected
Stream offers the most integrated React SDK with pre-built, customizable UI layouts (`SpeakerLayout`, `PaginatedGridLayout`) and seamless custom event primitives over the same signaling connection.

### 10. What happens if removed?
Video conferencing would completely stop working. The app would require an alternative WebRTC engine like LiveKit or a custom Pion/mediasoup SFU server.

---

## 3. Clerk (`@clerk/nextjs`)

### 1. What is it?
A complete user authentication, session management, and identity management platform tailored for Next.js.

### 2. Why is it used?
Provides enterprise-grade authentication with zero password storage liability, pre-built accessible UI components, and native edge middleware support.

### 3. Where is it used in Meetx?
- `middleware.ts` for route guarding (`auth().protect()`).
- `app/layout.tsx` wrapping the application in `<ClerkProvider>`.
- `app/(auth)/sign-in` and `app/(auth)/sign-up` embedding `<SignIn />` and `<SignUp />`.
- `components/Navbar.tsx` rendering `<UserButton />`.
- Server actions verifying authenticated sessions via `currentUser()`.

### 4. How does it work?
Clerk issues short-lived cryptographic JWT cookies to the browser. Next.js edge middleware intercepts requests and verifies the JWT signature locally without database round-trips.

### 5. What problem does it solve?
Eliminates the complexity and security hazards of building custom auth (password hashing with bcrypt, salting, CSRF protection, refresh token rotation, OAuth provider integrations).

### 6. Advantages
- Out-of-the-box OAuth support (Google, GitHub, Apple).
- Pre-built user profile management, avatar uploads, and session management.
- Seamless integration with Next.js App Router and Server Actions.

### 7. Disadvantages
- Vendor lock-in.
- User data resides in Clerk's managed cloud.

### 8. Alternatives
- NextAuth.js (Auth.js).
- Supabase Auth.
- Firebase Authentication.
- Custom JWT auth with Passport.js.

### 9. Why alternatives were not selected
NextAuth requires setting up and maintaining a user database (Prisma + Postgres/MongoDB). Clerk provides its own secure identity store, keeping the Meetx architecture lightweight and serverless.

### 10. What happens if removed?
Authentication would collapse. A custom auth database, JWT cookie handler, and login/register forms would have to be built from scratch.

---

## 4. WebRTC (Web Real-Time Communication) & SFU

### 1. What is it?
WebRTC is an open standard and browser API enabling peer-to-peer audio, video, and data communication without plugins. An SFU (Selective Forwarding Unit) is a media server that receives media streams from participants and selectively forwards them to other participants.

### 2. Why is it used?
WebRTC is the only browser-native standard for sub-second, interactive audio/video calls. An SFU is required because direct peer-to-peer mesh does not scale beyond a handful of users.

### 3. Where is it used in Meetx?
Powering every active call session in `MeetingRoom.tsx` and camera/mic previews in `MeetingSetup.tsx` and `WaitingRoom.tsx`.

### 4. How does it work?
1. **Media Acquisition**: Browser captures local media tracks via `navigator.mediaDevices.getUserMedia()`.
2. **Signaling**: SDP offers/answers and ICE candidates are exchanged over WebSockets.
3. **NAT Traversal**: STUN servers discover public IPs; TURN servers relay traffic if firewalls block direct UDP.
4. **SRTP Transmission**: Media packets are encrypted and streamed over UDP via Stream's SFU.

### 5. What problem does it solve?
Solves the latency problem of HTTP streaming (HLS/DASH have 3 to 10-second latency; WebRTC delivers sub-300ms real-time interaction).

### 6. Advantages
- Sub-500ms real-time communication.
- Hardware-accelerated video encoding (VP8, VP9, H.264, AV1).
- Native browser support across Chrome, Safari, Firefox, Edge, iOS, and Android.

### 7. Disadvantages
- UDP traffic can be restricted by corporate firewalls.
- Dynamic network conditions (jitter, packet loss) require complex adaptive bitrate algorithms.

### 8. Alternatives
- WebSockets for raw binary media (very high CPU overhead, poor latency).
- RTMP / HLS (one-way broadcast only, 5-15s latency, unsuitable for two-way conversations).

### 9. Why alternatives were not selected
WebRTC is the undisputed international standard for interactive video conferencing.

### 10. What happens if removed?
Live two-way video calls would be impossible.

---

## 5. WebSockets

### 1. What is it?
A full-duplex, bidirectional persistent TCP communication protocol initiated over HTTP via an `Upgrade` handshake.

### 2. Why is it used?
Traditional HTTP is request-response (pull-based). Video conferencing requires instant server-to-client notifications (push-based) for events like:
- "User X is knocking on the waiting room."
- "Host admitted you to the meeting."
- "User Y sent a chat message."

### 3. Where is it used in Meetx?
- Stream Video Coordinator signaling connection.
- In-call chat delivery via `call.sendCustomEvent` and `call.on('custom')`.
- Admission notifications in `JoinRequestsManager.tsx` and `WaitingRoom.tsx`.

### 4. How does it work?
A single TCP socket remains open. Both client and server can transmit lightweight JSON frames instantly without HTTP header overhead.

### 5. What problem does it solve?
Eliminates high-latency, resource-wasting HTTP polling.

### 6. Advantages
- Zero-latency bidirectional communication.
- Low packet overhead compared to HTTP requests.

### 7. Disadvantages
- Persistent connections require stateful connection tracking.
- Subject to proxy/firewall dropouts requiring heartbeat pings.

### 8. Alternatives
- Server-Sent Events (SSE) (one-way server-to-client only).
- Long Polling (heavy HTTP overhead).
- WebTransport (emerging over HTTP/3).

### 9. Why alternatives were not selected
WebSockets are the universal standard for WebRTC signaling and real-time custom event delivery.

---

## 6. Tailwind CSS & Tailwind Merge (`tailwind-merge`, `clsx`)

### 1. What is it?
Tailwind CSS is a utility-first CSS framework. `clsx` constructs conditional class strings, and `tailwind-merge` intelligently resolves conflicting Tailwind classes without CSS specificity bugs.

### 2. Why is it used?
Allows building a modern, responsive dark-themed UI without writing isolated CSS files or fighting specificity cascades.

### 3. Where is it used in Meetx?
Every single UI component, utilizing the `cn()` helper in [`lib/utils.ts`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/lib/utils.ts).

### 4. How does it work?
Tailwind compiles only the utility classes actually used into a minified stylesheet at build time. `cn(...inputs)` runs `twMerge(clsx(inputs))` at runtime to resolve conflicts (e.g., `cn('px-2 py-1', 'px-4')` resolves cleanly to `'py-1 px-4'`).

---

## 7. Radix UI Primitives (`@radix-ui/*`)

### 1. What is it?
An open-source collection of unstyled, accessible React primitives (Dialog, DropdownMenu, Popover, Slot, Toast).

### 2. Why is it used?
Forms the architectural foundation of **shadcn/ui**. Provides keyboard navigation, focus management, ARIA compliance, and screen reader accessibility out of the box.

### 3. Where is it used in Meetx?
- Modals (`components/ui/dialog.tsx` used in `ShareMeetingModal`, `MeetingModal`).
- Menus (`components/ui/dropdown-menu.tsx` for layout switching in `MeetingRoom`).
- Popovers and mobile sheets (`components/ui/sheet.tsx`).
- Toast notifications (`components/ui/toast.tsx`, `use-toast.ts`).

---

## 8. Summary Comparison Table

| Technology | Layer | Primary Responsibility in Meetx |
| :--- | :--- | :--- |
| **Next.js 14** | Full-Stack Framework | App Router routing, Server Actions, Error boundaries |
| **React 18** | UI Library | Component tree, reconciliation, hooks, memoization |
| **Stream Video React SDK** | Real-Time Media Client | WebRTC track management, video grid, call observables |
| **Stream Node SDK** | Server Media Backend | JWT creation, call mutation, server-side event dispatching |
| **Clerk** | Auth / Identity BaaS | User credentials, JWT session cookies, route protection |
| **WebSockets** | Real-Time Protocol | Signaling, chat messages, waiting room knocking events |
| **WebRTC SFU** | Media Protocol | Selective forwarding of SRTP encrypted audio/video tracks |
| **Radix UI** | Accessible UI Primitives | Modals, dropdowns, toasts, dialog focus trapping |
| **Tailwind CSS** | Styling | Responsive layout, dark theme, glassmorphism, animations |

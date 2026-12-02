# 09. Comprehensive Interview Questions and Answers

This document provides **65 high-impact, project-specific interview questions with complete, technically accurate answers** across 10 distinct categories. Every answer is written in natural, confident spoken English suitable for technical interviews, accompanied by probable follow-up questions and strategic talking points.

---

## Category A: Basic Project Questions

### Q1: Can you give a 60-second elevator pitch for Meetx?
**Answer**:
"Meetx is an enterprise-grade video conferencing platform built with Next.js 14 App Router, WebRTC via Stream Video's global edge network, and Clerk for authentication. It enables instant 1-click calls, scheduled meetings, multi-participant video with dynamic grid and active-speaker layouts, screen sharing, real-time in-call ephemeral chat, and host-controlled admission through a secure waiting room. I designed it to be fully serverless, deploying on Vercel without requiring a dedicated SQL database, while achieving sub-200ms media latency and strict role-based access control."

*Follow-up*: *What motivated you to build this instead of using Zoom or Google Meet?*
*Answer*: *I wanted to understand the underlying mechanics of WebRTC media pipelines, real-time signaling, and how to build production-ready real-time systems using a modern serverless stack.*

---

### Q2: What are the primary user roles in Meetx?
**Answer**:
"There are three primary roles in Meetx:
1. **Meeting Host (Creator)**: The authenticated user who creates the call. The host has exclusive capabilities to admit or reject participants from the waiting room, share the invitation link, record the call, and terminate the meeting for everyone.
2. **Admitted Participant**: An authenticated user who has either been admitted by the host or whose user ID is present in the meeting's allowed list. They have two-way audio, video, screen share, and live chat privileges.
3. **Knocking Guest (Waiting Room)**: Any user navigating to the meeting URL who has not yet been approved. They are placed in a gated lobby where their camera/mic are disabled from broadcasting to the room until the host accepts their request."

*Follow-up*: *Can unauthenticated guests join?*
*Answer*: *Currently, all users must sign in via Clerk. This prevents anonymous spamming and ensures every participant has a verified identity and unique user ID.*

---

### Q3: What is the high-level tech stack of Meetx?
**Answer**:
"On the frontend, Meetx uses Next.js 14 with TypeScript, Tailwind CSS, and Shadcn UI. For media streaming, we utilize Stream Video's WebRTC Selective Forwarding Unit (SFU) SDK. Authentication is powered by Clerk, using session tokens and middleware-level route protection. The backend is built natively with Next.js Server Actions, eliminating the need for a separate Express server, and the application is deployed on Vercel."

---

### Q4: How does a user schedule a future meeting?
**Answer**:
"On the dashboard, clicking 'Schedule Meeting' opens a dialog powered by `react-datepicker`. The user selects a date, time, and optional description. When submitted, `MeetingTypeList` calls Stream's `call.getOrCreate()` with `starts_at` set to the selected ISO timestamp and pre-configures custom metadata. A modal appears showing the shareable link and meeting details, and the meeting is stored in the user's upcoming list."

---

### Q5: What happens when the host clicks 'End Call for Everyone'?
**Answer**:
"Meetx renders an `<EndCallButton />` component that is conditionally shown only to the meeting host (`call.state.createdBy.id === user.id`). Clicking it invokes `call.endCall()`. This signals Stream's coordinator to terminate all active WebRTC peer connections, dismantle the media room on the SFU, and transition all connected participants to the dashboard."

---

### Q6: Does Meetx support screen sharing? How is it implemented?
**Answer**:
"Yes. Meetx leverages Stream Video's built-in `ScreenShareButton` component within `CallControls`. When clicked, it invokes the browser's `navigator.mediaDevices.getDisplayMedia()` API, captures the screen video track, and sends it to the SFU as an auxiliary presentation track. Other participants receive the screen share track and display it prominently in the main viewport."

---

## Category B: Architecture Questions

### Q7: Explain the architectural difference between WebRTC Mesh, MCU, and SFU. Which one does Meetx use?
**Answer**:
"WebRTC architectures generally fall into three topologies:
1. **Mesh (P2P)**: Every participant connects directly to every other participant. For $N$ participants, each client must upload $N-1$ streams and download $N-1$ streams. Mesh collapses beyond 4-5 participants due to client uplink bandwidth saturation.
2. **MCU (Multipoint Control Unit)**: A central media server decodes all incoming video streams, mixes them into a single composite video frame, and encodes a single downlink stream to each participant. This requires massive server CPU power and introduces video latency.
3. **SFU (Selective Forwarding Unit)**: Each client sends their audio/video stream once to the SFU server. The SFU forwards those packets to other participants without decoding or re-encoding.

Meetx uses **Stream's SFU topology**. Each user uploads 1 stream, and the SFU selectively routes downlink streams based on active speakers and UI layouts, keeping client CPU and bandwidth usage minimal."

---

### Q8: How does Meetx operate without a traditional SQL/NoSQL database?
**Answer**:
"Meetx adopts a **Dual-BaaS (Backend-as-a-Service) architecture**:
- **Identity & Sessions**: Managed by Clerk. Clerk handles user storage, password hashing, OAuth (Google/GitHub), and session cookies.
- **Meeting State & Room Metadata**: Managed by Stream Video Coordinator. When a call is created, its state (start time, creator ID, custom metadata like `allowedUsers`, `pendingRequests`, and `chatMessages`) is stored and synced across Stream's distributed infrastructure.
- **Server Logic**: Next.js Server Actions execute server-side Node.js logic to sign JWTs and authorize mutations.

This eliminates database provisioning, migration overhead, and cold-start connection pooling issues."

---

### Q9: Describe the request-response lifecycle when a user joins a meeting.
**Answer**:
"The lifecycle consists of 5 distinct steps:
1. The user navigates to `/meeting/[id]`.
2. Next.js `middleware.ts` verifies Clerk session cookies. If unauthenticated, the user is redirected to `/sign-in`.
3. `StreamClientProvider` requests a signed Stream JWT by calling the `tokenProvider()` Server Action. The Server Action validates the Clerk user and HMAC-SHA256 signs a token using the server's private secret.
4. The client initializes `StreamVideoClient` and joins the call room via `call.join()`.
5. The room checks `call.state.custom.allowedUsers`. If the user is the creator or allowed, they enter `MeetingRoom`. Otherwise, they enter `MeetingSetup` in the waiting room state and knock for admission."

---

### Q10: How does Meetx handle real-time signaling?
**Answer**:
"WebRTC requires an out-of-band signaling channel to exchange SDP (Session Description Protocol) offers, answers, and ICE candidates. Meetx delegates signaling to Stream Video's WebSocket gateway. When a client initiates or joins a call, the Stream SDK communicates with Stream's signaling servers over secure WebSockets (`wss://`), negotiating codec support (VP8/Opus) and media routes before establishing direct SRTP media tunnels to the nearest SFU."

---

### Q11: Why did you choose Next.js Server Actions over REST API routes (`/api/*`)?
**Answer**:
"Server Actions provide three major architectural advantages:
1. **Type Safety**: Server Actions are standard TypeScript async functions. Arguments and return types are type-checked end-to-end without needing manual JSON serialization or tools like Zod/tRPC.
2. **Reduced Bundle Size**: Unlike REST endpoints that require client-side `fetch` wrappers and state boilerplate, Server Actions are invoked like RPC functions.
3. **Security by Default**: Server Actions run exclusively on the server, ensuring secrets like `STREAM_SECRET_KEY` are never exposed to the browser."

---

### Q12: How are static assets and fonts loaded in Meetx?
**Answer**:
"Meetx uses `next/font/google` to optimize and self-host the Google font **Inter**. Next.js downloads and bundles the font files at build time, eliminating third-party network requests to Google Fonts servers during runtime. Static assets such as icons, SVG illustrations, and avatars are stored in the `/public` directory and served through Vercel's Edge CDN."

---

## Category C: Technology-Related Questions

### Q13: What role does Clerk play in this project?
**Answer**:
"Clerk acts as our complete identity and authentication layer. It provides pre-built, secure UI components (`<SignIn />`, `<SignUp />`, `<UserButton />`), manages session lifecycles with JWT cookies, supports social logins, and provides backend helpers like `currentUser()` and `auth()` to protect routes and verify Server Actions."

---

### Q14: How does Tailwind CSS benefit this real-time application?
**Answer**:
"Tailwind provides utility-first CSS that compiles down to a minimal, purged CSS bundle at build time. For real-time applications with complex dynamic states (such as active speaker outlines, responsive drawers, and glassmorphic control bars), Tailwind allows rapid UI iteration without style conflicts. We also use `tailwind-merge` and `clsx` via our `cn()` utility to cleanly resolve conditional class overrides."

---

### Q15: What is Shadcn UI, and why is it used instead of Material UI or Ant Design?
**Answer**:
"Shadcn UI is not a component library in the traditional npm dependency sense; it is a collection of accessible, re-usable components built on top of Radix UI primitives that you copy directly into your codebase. Unlike monolithic component libraries that inflate your bundle size and restrict styling, Shadcn gives us 100% ownership over the code, zero styling vendor lock-in, and full compatibility with Tailwind CSS."

---

### Q16: What is WebRTC, and what protocols does it use under the hood?
**Answer**:
"WebRTC (Web Real-Time Communication) is an open web standard that enables real-time audio, video, and data communication between browsers and servers. It relies on:
- **SRTP (Secure Real-time Transport Protocol)**: For encrypted audio and video streaming.
- **SCTP (Stream Control Transmission Protocol)**: For encrypted, reliable or unreliable data channels.
- **DTLS (Datagram Transport Layer Security)**: For key exchange and encryption of all WebRTC communication.
- **ICE, STUN, and TURN**: For NAT traversal and network path discovery."

---

### Q17: What is the purpose of `@stream-io/node-sdk` vs `@stream-io/video-react-sdk`?
**Answer**:
"They serve two completely different tiers of the application:
- `@stream-io/video-react-sdk` is the client-side library containing React components (`StreamVideo`, `SpeakerLayout`, `CallControls`), React hooks (`useCall`, `useCallStateHooks`), and browser WebRTC connection logic.
- `@stream-io/node-sdk` is the server-side SDK used in our Next.js Server Actions. It holds administrative privileges, signs user JWT tokens using the master `STREAM_SECRET_KEY`, and executes elevated operations like mutating call metadata."

---

### Q18: What is Radix UI, and where is it used in Meetx?
**Answer**:
"Radix UI provides unstyled, accessible UI primitives that comply with WAI-ARIA standards. In Meetx, Radix powers our Dialog modals (meeting setup dialogs), Dropdown menus (layout selectors), and Toast notifications. It handles complex keyboard navigation, screen reader accessibility, and focus trapping out of the box."

---

## Category D: Code Implementation Questions

### Q19: Explain how you fixed the video flickering issue in `MeetingRoom.tsx`.
**Answer**:
"The issue occurred because a sub-component, `CallLayout`, was declared inside the render body of `MeetingRoom`. In React, defining a component inside another creates a brand-new component reference on every re-render. Since Stream's hooks trigger re-renders whenever audio volume fluctuates, React unmounted the layout component on every syllable, tearing down the `<video>` elements.

I fixed it by:
1. Replacing the inline component with a `useMemo` hook that returns the layout JSX element, memoized strictly on the `[layout]` state.
2. Wrapping `MeetingRoom` with `React.memo` to shield it from unnecessary parent renders.
This stabilized the DOM tree and completely eliminated video flickering."

---

### Q20: Walk me through the implementation of the waiting room feature.
**Answer**:
"The waiting room is implemented in three layers:
1. **Data Store**: When a meeting is created, its custom metadata initializes `allowedUsers: [creatorId]` and `pendingRequests: []`.
2. **Client Gate**: In `MeetingSetup.tsx`, we compare the current user's ID against `call.state.custom.allowedUsers`. If not found and not the host, the 'Join Meeting' button changes to 'Knock to Join'. Clicking it calls `requestToJoinMeeting()`, appending the user to `pendingRequests`.
3. **Host Admission**: The host's UI renders `JoinRequestsManager`, which polls pending requests. When the host clicks 'Admit', the Server Action `admitUser()` moves the user ID from `pendingRequests` to `allowedUsers`. Stream pushes a `call.updated` event, and the waiting client's component automatically transitions into `MeetingRoom`."

---

### Q21: How does the live chat system work without a dedicated database?
**Answer**:
"I built a dual-channel sync hook named `useMeetingChat`:
- When a user sends a message, it is added immediately to local state for 0ms optimistic feedback.
- It is then broadcast to all active participants via `call.sendCustomEvent({ type: 'chat-message', ... })`.
- Simultaneously, it calls the `sendMeetingChatMessage()` Server Action, which appends the message to a 50-message rolling buffer in `call.custom.chatMessages`.
When new participants join, they hydrate their chat history from the metadata buffer, while real-time participants receive incoming messages instantly over WebSockets."

---

### Q22: How did you implement mobile responsiveness for the meeting room?
**Answer**:
"I implemented three key adaptations:
1. Replaced `100vh` with `100dvh` (Dynamic Viewport Height) across full-screen layouts to prevent mobile browser address bars and virtual keyboards from clipping controls.
2. Made the control bar floating and glassmorphic (`backdrop-blur-md bg-dark-1/80`) with `flex-wrap` and adaptive padding (`p-2 sm:p-4`) so buttons stack gracefully on small viewports.
3. Converted the Chat and Participant sidebars on mobile screens into full-screen sliding bottom drawers (`fixed inset-x-0 bottom-0 max-h-[85dvh]`)."

---

### Q23: Why do we use `useCallback` for `sendMessage` in `useMeetingChat`?
**Answer**:
"`sendMessage` is passed as a prop to child components like `MeetingChat`. If it were not wrapped in `useCallback`, a new function reference would be created on every render of `useMeetingChat`, causing all child input components to re-render needlessly. `useCallback` ensures function identity remains stable across renders unless `call` or `user` changes."

---

### Q24: How does the application handle call device toggles (camera and microphone)?
**Answer**:
"In `MeetingSetup.tsx`, we use Stream's `call.camera.disable()`, `call.camera.enable()`, `call.microphone.disable()`, and `call.microphone.enable()`. We bind these to a toggle switch:
```tsx
const [isMicCamToggledOn, setIsMicCamToggledOn] = useState(false);
useEffect(() => {
  if (isMicCamToggledOn) {
    call?.camera.disable();
    call?.microphone.disable();
  } else {
    call?.camera.enable();
    call?.microphone.enable();
  }
}, [isMicCamToggledOn, call?.camera, call?.microphone]);
```
This lets users preview and mute their audio and video before entering the active room."

---

## Category E: Database and API Questions

### Q25: Why doesn't Meetx use Prisma and PostgreSQL?
**Answer**:
"For Meetx's current scope, introducing PostgreSQL and Prisma would add database hosting costs, connection pool management overhead (especially with serverless cold starts), and schema migration pipelines. Since Clerk already manages persistent user records and Stream maintains real-time call states, adding a relational database would introduce redundant state synchronization without adding direct functional value."

---

### Q26: When *would* you add a relational database to Meetx?
**Answer**:
"I would introduce a relational database (such as PostgreSQL with Prisma or Drizzle) if we expanded into:
1. **Persistent Organization Workspaces**: Multi-tenant team directories, channels, and department hierarchies.
2. **Permanent Chat Archival & Search**: Storing searchable message histories, attachments, and transcripts across months.
3. **Usage Analytics & Billing**: Tracking call durations, bandwidth consumed per user, and subscription tiers with Stripe."

---

### Q27: How is data validated in Server Actions?
**Answer**:
"In Server Actions like `admitUser`, input arguments are strictly typed with TypeScript interfaces. At runtime, we validate:
1. User authentication via `await currentUser()`.
2. Parameter presence (`if (!meetingId || !admittedUserId) throw new Error(...)`).
3. Domain business rules (e.g., verifying `callData.call.created_by.id === user.id`).
For larger scale, this can easily be paired with Zod schemas for runtime payload parsing."

---

### Q28: How does Stream's call metadata update work under the hood?
**Answer**:
"Stream's `call.update()` performs an atomic update on the call object in Stream's distributed key-value store. You pass a `custom` object, which is merged with existing metadata. Once committed, Stream's coordinator publishes a delta event across all active WebSocket signaling channels, updating each connected client's reactive `call.state` store."

---

### Q29: What HTTP status codes are returned by Server Actions?
**Answer**:
"Next.js Server Actions communicate over HTTP POST to the current route with an `Action-Id` header.
- On success, it returns HTTP `200 OK` with serialized return data.
- If an unhandled error is thrown (e.g., `throw new Error('Unauthorized')`), Next.js catches it and returns HTTP `500 Internal Server Error`, or serializes an error boundary payload depending on error masking configurations."

---

### Q30: How does Clerk handle JWT validation on incoming requests?
**Answer**:
"Clerk uses asymmetric cryptography (RS256). Clerk's servers issue session JWTs signed with a private key. In `middleware.ts`, the Clerk middleware verifies the JWT signature locally using Clerk's public JSON Web Key Set (JWKS), cached in memory. This allows authentication verification at edge speed without making a network roundtrip to Clerk on every request."

---

## Category F: Problem-Solving Questions

### Q31: How would you debug an issue where a participant can hear others but others cannot hear them?
**Answer**:
"I would follow a structured 4-step triage process:
1. **Browser Permission & Hardware Level**: Check if `navigator.mediaDevices.getUserMedia()` was granted audio permissions. Inspect whether the microphone is muted at the OS level or hardware switch.
2. **Stream Client Track State**: Inspect `call.microphone.state` in the console. Is `status === 'enabled'`? Is the audio track active (`track.readyState === 'live'`)?
3. **WebRTC PeerConnection Level**: Open `chrome://webrtc-internals`. Inspect the local audio track's RTP outbound stream (`RTCOutboundRtpStream`). Are `bytesSent` and `packetsSent` increasing? If `bytesSent` is 0, the audio track is not producing audio samples.
4. **Network & Firewall Level**: If packets are generated but not received by others, check ICE connection state. A firewall might be blocking outbound UDP packets on RTP media ports, indicating a need for TURN relay."

---

### Q32: A user reports that the meeting video quality is blurry and stuttering. How do you troubleshoot this?
**Answer**:
"1. **Check WebRTC Internals**: In `chrome://webrtc-internals`, analyze `packetsLost`, `jitter`, and `roundTripTime` on the active video track.
2. **Examine Bandwidth Estimation (BWE)**: Check `availableOutgoingBitrate`. If the user's Wi-Fi uplink is constrained, Stream's adaptive bitrate algorithm drops the resolution (e.g., from 720p to 240p) to preserve audio fidelity.
3. **Simulcast Layer Inspection**: Verify if the client is receiving the low-tier thumbnail stream rather than the high-tier speaker stream due to an incorrect layout state."

---

### Q33: How do you handle race conditions where two hosts try to admit the same participant simultaneously?
**Answer**:
"In our Server Action `admitUser()`, we perform array deduplication before saving:
```typescript
const updatedAllowed = decision === 'admit' && !currentAllowed.includes(admittedUserId)
  ? [...currentAllowed, admittedUserId]
  : currentAllowed;
```
Because the host check enforces that only one host exists (`call.created_by.id === user.id`), concurrent host conflicts cannot occur. However, if co-hosts were supported, we would use atomic array operations (`$addToSet` equivalent) or conditional version locking (`ETag`/version checks) on the call metadata."

---

### Q34: What happens if a user loses internet connectivity for 10 seconds during a call?
**Answer**:
"1. Stream's WebRTC layer detects ICE connection failure (`iceConnectionState === 'disconnected'`).
2. The SDK automatically initiates an **ICE restart**, attempting to re-establish media connectivity without tearing down the call session.
3. The UI calling state transitions to `CallingState.RECONNECTING`, rendering a loading state.
4. If the network reconnects within the heartbeat timeout (~15-30 seconds), ICE candidates renegotiate, media resumes smoothly, and the state returns to `JOINED`. If the timeout expires, it transitions to `OFFLINE` and redirects to the home screen."

---

### Q35: How do you prevent memory leaks when participants join and leave frequently?
**Answer**:
"Memory leaks in WebRTC apps usually stem from uncleaned event listeners and detached video streams:
1. **Explicit Unsubscribes in `useEffect`**: All event subscriptions (`call.on('custom')`, `setInterval`) return a cleanup function (`unsubscribe()`, `clearInterval()`) to unhook listeners on unmount.
2. **Track Disposal**: When unmounting or switching devices, we ensure camera/microphone tracks call `track.stop()`. Stream's React SDK handles media stream track recycling internally when components unmount.
3. **Client Disconnection**: In `StreamClientProvider.tsx`, the effect cleanup calls `client.disconnectUser()` to sever WebSocket connections cleanly."

---

## Category G: Design and Scalability Questions

### Q36: How would you architect Meetx to support 10,000 concurrent meetings?
**Answer**:
"1. **Stateless Web Tier**: Next.js App Router deployed on Vercel runs on serverless edge functions. It auto-scales horizontally to handle millions of page hits without maintaining sticky server sessions.
2. **Distributed SFU Edge Network**: Stream's architecture runs on geographically distributed edge media clusters (AWS/GCP edge nodes in US, EU, Asia). Signaling and media routing automatically assign users to the nearest regional SFU, preventing geographical bottlenecks.
3. **Client-Side Heavy Architecture**: Since media mixing happens at the edge and UI state rendering is on client devices, server CPU load remains negligible."

---

### Q37: How would you add a Breakout Rooms feature to Meetx?
**Answer**:
"1. **Parent-Child Call Hierarchy**: Represent breakout rooms as sub-calls with deterministic naming: `${parentCallId}-breakout-${roomIndex}`.
2. **Metadata Coordination**: The host updates the parent call metadata with room assignments: `{ breakoutRooms: [{ id: 'room-1', members: ['user-A', 'user-B'] }] }`.
3. **Client Transition**: When a client observes their assignment, they temporarily leave the parent SFU room (`parentCall.leave()`) and join the sub-room (`breakoutCall.join()`).
4. **Recall Signal**: When the host clicks 'End Breakouts', a custom broadcast event signals all sub-rooms to leave and re-join the primary parent call."

---

### Q38: How would you add end-to-end encryption (E2EE) to Meetx?
**Answer**:
"Standard WebRTC encrypts media hop-by-hop (Client $\to$ SFU $\to$ Client) using DTLS-SRTP. The SFU has access to unencrypted packets to route them.
To implement true E2EE:
1. Use the **WebRTC Insertable Streams API** (SFrame standard).
2. Before the video frame is encrypted with SRTP, an encryption transform step encrypts the payload using a shared meeting key (AES-GCM-256).
3. The SFU forwards the encrypted ciphertext without being able to decrypt it.
4. Receiving clients run a decryption transform using the meeting key before feeding the frame to the `<video>` renderer. Meeting keys would be derived via a secure key exchange mechanism (MLS - Messaging Layer Security)."

---

### Q39: How would you implement cloud call recording?
**Answer**:
"1. The host clicks 'Start Recording' in the UI.
2. The client triggers a Server Action which calls `call.startRecording()`.
3. An egress worker node on Stream's infrastructure joins the call as a silent virtual participant, captures composite audio/video, and writes to an MP4 container.
4. When `call.stopRecording()` is called, the file is uploaded to an AWS S3 bucket.
5. Stream fires a webhook to our server, which stores the recording download URL in the call's metadata or database."

---

### Q40: How would you optimize Meetx for low-bandwidth 3G mobile users?
**Answer**:
"1. **Audio-First Fallback**: If downlink bandwidth drops below 100 kbps, pause incoming video tracks and prioritize Opus audio (which functions cleanly at 24 kbps).
2. **Simulcast Layer Selection**: Force the mobile client to subscribe only to the lowest spatial resolution layer (180p @ 15fps).
3. **Discontinuous Transmission (DTX)**: Enable DTX and Voice Activity Detection (VAD) on the microphone to halt audio packet transmission when the user is silent."

---

## Category H: Security Questions

### Q41: How does Meetx prevent Cross-Site Scripting (XSS) in the meeting chat?
**Answer**:
"1. **React Automatic Escaping**: React treats all text strings inside JSX elements (`<p>{message.text}</p>`) as raw strings, automatically HTML-encoding characters like `<`, `>`, and `&`.
2. **No `dangerouslySetInnerHTML`**: We never use `dangerouslySetInnerHTML` or `innerHTML` to render user chat content.
3. **Sanitization on Input**: Text is trimmed and validated before transmission, preventing injection of malicious script tags or SVG vectors."

---

### Q42: What protects against CSRF (Cross-Site Request Forgery) attacks in Meetx?
**Answer**:
"Next.js Server Actions have built-in CSRF protection:
1. They only accept HTTP `POST` requests.
2. Next.js validates the `Origin` header against the `Host` header for all Server Action invocations. If the origin does not match the host domain, the request is rejected immediately.
3. Clerk session tokens are stored in `SameSite=Lax` or `Strict` cookies, preventing them from being transmitted in cross-origin requests."

---

### Q43: How do you prevent unauthorized users from eavesdropping on meetings?
**Answer**:
"1. **Unguessable Room IDs**: Generated via UUID v4 ($2^{122}$ randomness).
2. **Media Encryption**: All WebSockets use TLS (`wss://`), and all media streams are encrypted using DTLS-SRTP with AES-128-CM.
3. **Waiting Room Gating**: Even with a valid URL, a user cannot join the SFU media session without the host's explicit admission into `allowedUsers`."

---

### Q44: Where are API secrets stored, and how do you ensure they never leak into frontend bundles?
**Answer**:
"Secrets are stored in `.env.local` during development and in Vercel's encrypted Environment Variables in production. Next.js strictly enforces that only variables prefixed with `NEXT_PUBLIC_` are exposed to the client bundle. Sensitive keys like `CLERK_SECRET_KEY` and `STREAM_SECRET_KEY` omit this prefix and are only imported inside Server Actions (`'use server'`). If a developer accidentally imports a private secret in a client component, Next.js aborts compilation."

---

### Q45: How would you prevent DoS attacks on the `requestToJoinMeeting` action?
**Answer**:
"Currently, any signed-in user can knock. To prevent a malicious user from spamming knock requests:
1. Implement a **Rate Limiter** (e.g., Upstash Redis with token-bucket algorithm), capping knock requests to 3 per user per minute.
2. In the Server Action, check if `pendingRequests` already contains `user.id`. If already pending, reject subsequent requests immediately."

---

## Category I: Testing and Debugging Questions

### Q46: How would you unit test the `tokenProvider()` Server Action?
**Answer**:
"Using Jest or Vitest with mock implementations:
```typescript
jest.mock('@clerk/nextjs/server', () => ({
  currentUser: jest.fn(),
}));

test('throws error if user is unauthenticated', async () => {
  (currentUser as jest.Mock).mockResolvedValue(null);
  await expect(tokenProvider()).rejects.toThrow('User is not authenticated');
});

test('generates token when user is authenticated', async () => {
  (currentUser as jest.Mock).mockResolvedValue({ id: 'user_123' });
  const token = await tokenProvider();
  expect(typeof token).toBe('string');
});
```"

---

### Q47: How would you perform End-to-End (E2E) testing on video calls?
**Answer**:
"Using **Playwright** with Chromium flags:
1. Launch two browser contexts simultaneously simulating two participants.
2. Use Chromium flags `--use-fake-ui-for-media-stream` and `--use-fake-device-for-media-stream` to inject synthetic video/audio feeds without needing physical webcams.
3. Have Context A create the meeting and copy the link.
4. Have Context B navigate to the link, knock, and assert that Context A receives the join request toast.
5. Have Context A click 'Admit' and verify that both contexts successfully render video elements with `readyState >= 2`."

---

### Q48: What tool do you use to inspect WebRTC metrics in real-time?
**Answer**:
"I use Chrome's internal diagnostic tool: `chrome://webrtc-internals`. It displays:
- Every active `RTCPeerConnection`.
- Signaling SDP exchanges (Offer/Answer).
- ICE candidate pairs and active paths.
- Real-time time-series graphs for `bytesSent`, `bytesReceived`, `frameWidth`, `frameHeight`, `framesPerSecond`, `packetsLost`, and `jitter`."

---

### Q49: Why does Next.js sometimes produce hydration mismatch errors, and how did you prevent them?
**Answer**:
"Hydration mismatches occur when the HTML rendered on the server differs from the initial client render tree. In Meetx:
- Displaying dynamic dates (`new Date().toLocaleTimeString()`) on the home card initially caused mismatches because the server's timezone differed from the client's.
- I fixed this by ensuring dynamic timestamps are only rendered after mounting using a `mounted` state flag, or using stable server-side formatters."

---

### Q50: How do you verify that your production bundle contains no memory leaks?
**Answer**:
"1. Open Chrome DevTools $\to$ Memory Tab.
2. Join a meeting, run for 10 minutes, and leave.
3. Take a **Heap Snapshot**.
4. Filter by detached HTML video elements (`Detached HTMLVideoElement`). If count is 0, video DOM elements were cleaned up properly.
5. Check Allocation Instrumentation over timeline to verify closure retains are freed after unmount."

---

## Category J: Advanced Technical Questions

### Q51: What is Simulcast in WebRTC, and how does it work in Meetx?
**Answer**:
"Simulcast is a technique where a client encodes and transmits the same video stream at multiple resolutions and bitrates simultaneously (e.g., 1080p high, 720p medium, 180p low) to the SFU over a single WebRTC connection.
The SFU inspects each receiver's available downlink bandwidth and UI layout:
- If User A has pinned the speaker, the SFU sends them the 1080p high layer.
- If User B has a 10-person grid view on a mobile screen, the SFU sends them the 180p low layer.
This ensures weak mobile connections do not force the entire meeting to degrade in quality."

---

### Q52: What is the purpose of ICE (Interactive Connectivity Establishment)?
**Answer**:
"ICE is a networking framework (RFC 5245) used by WebRTC to discover the most efficient path for two endpoints to communicate across the internet:
1. It collects **host candidates** (local LAN IP).
2. It queries a STUN server to discover **server-reflexive candidates** (public IP/port through NAT).
3. It queries a TURN server to obtain **relay candidates** (fallback relay servers).
ICE performs connectivity checks on candidate pairs, selects the lowest-latency viable path, and transitions the connection to `connected`."

---

### Q53: Explain the difference between VP8, VP9, and H.264 video codecs.
**Answer**:
"- **VP8**: Open-source codec developed by Google. Fast encoding, low CPU usage, universally supported across all browsers. Standard for multi-party calls.
- **VP9**: Successor to VP8. Offers ~30-40% better compression efficiency at the cost of higher CPU consumption. Great for 4K and screen sharing.
- **H.264 (AVC)**: Industry-standard hardware-accelerated codec. Extremely battery-friendly on mobile devices (iOS/Android) due to dedicated hardware chips, but requires royalty licensing considerations.
Meetx uses VP8/H.264 via Stream's automated codec negotiation."

---

### Q54: What is Opus, and why is it preferred for WebRTC audio?
**Answer**:
"Opus is the standard audio codec for WebRTC (IETF RFC 6716). It is unmatched because:
1. It scales dynamically from 6 kbps (narrowband speech) to 510 kbps (high-fidelity stereo music).
2. It dynamically adapts its bitrate and frame size based on real-time network conditions.
3. It has built-in Forward Error Correction (FEC) and Packet Loss Concealment (PLC), maintaining clear voice communication even with 20-30% packet loss."

---

### Q55: What is clock drift, and how did it affect token generation in Meetx?
**Answer**:
"Clock drift refers to the slight divergence in system time between independent servers. If the server generating the JWT has a clock that is 2 seconds ahead of Stream's authentication server, Stream might evaluate the token's `iat` (issued at) claim as being in the future, rejecting it as invalid. In `tokenProvider()`, I subtracted 60 seconds from `issued` (`Date.now() / 1000 - 60`) to create a safety margin, eliminating clock-drift rejection errors."

---

### Q56: What is the difference between WebSockets and WebRTC?
**Answer**:
"- **WebSockets**: TCP-based, reliable, ordered, full-duplex protocol. Ideal for signaling, chat messages, and notifications where packet loss is unacceptable and small latency variations (100-300ms) are tolerable.
- **WebRTC**: UDP-based media protocol (SRTP/SCTP). Prioritizes real-time speed over guaranteed delivery. If a video packet is lost, it is dropped rather than re-transmitted, maintaining sub-150ms real-time conversational flow."

---

### Q57: How does Next.js 14 App Router render React Server Components (RSC) vs Client Components?
**Answer**:
"- **Server Components (Default)**: Execute only on the server. They have zero impact on the client JavaScript bundle, can directly access backend resources, and stream HTML to the browser using React Suspense.
- **Client Components (`'use client'`)**: Pre-rendered on the server into HTML, then hydrated with JavaScript in the browser. Required whenever using React hooks (`useState`, `useEffect`), browser APIs (`navigator`), or event handlers (`onClick`)."

---

### Q58: What is jitter, and how does WebRTC compensate for it?
**Answer**:
"Jitter is the variance in packet arrival time caused by network congestion or route changes. If packets leave at 20ms intervals but arrive at 10ms, 40ms, and 5ms intervals, audio sounds choppy. WebRTC uses an adaptive **Jitter Buffer** on the receiver side: it buffers incoming packets briefly, smoothing out playback timing so audio and video decode at a steady, intelligible cadence."

---

### Q59: Why do we use `100dvh` instead of `100vh` in modern mobile web development?
**Answer**:
"`100vh` represents the static viewport height including the area underneath the mobile browser's address and navigation bars. When the address bar collapses or expands, content styled with `100vh` gets clipped or shifts awkwardly. `100dvh` (Dynamic Viewport Height) dynamically tracks the visible screen area, adjusting automatically as browser chrome changes."

---

### Q60: How does Meetx handle graceful degradation when a user turns off their camera?
**Answer**:
"When a user toggles off their camera, `call.camera.disable()` stops the video capture track at the hardware level, turning off the device's physical webcam LED. The SFU stops forwarding video packets for that participant, and the UI layout automatically switches that participant's tile from a `<video>` element to an avatar placeholder with an animated audio indicator."

---

### Q61: What is the role of `crypto.randomUUID()` in meeting security?
**Answer**:
"It generates a cryptographically secure Version 4 UUID containing 122 bits of cryptographically random data. This prevents predictable sequence attacks (like guessing `/meeting/101`, `/meeting/102`), making room URLs impossible to enumerate or brute-force without authorized sharing."

---

### Q62: What is the purpose of `React.memo` on the `MeetingRoom` export?
**Answer**:
"`React.memo` is a higher-order component that performs a shallow comparison of props. Since `MeetingRoom` receives minimal props from its parent page, `React.memo` ensures that parent re-renders (such as route transitions or outer context changes) do not force `MeetingRoom` and its underlying media tracks to re-evaluate."

---

### Q63: How would you implement virtual backgrounds (background blur / image replacement)?
**Answer**:
"1. Capture webcam stream via `getUserMedia()`.
2. Feed each video frame into an edge machine-learning model (such as Google MediaPipe Selfie Segmentation) running on a WebWorker with WebAssembly or WebGL.
3. The model generates a binary segmentation mask separating the person from the background.
4. Render the masked person over a blurred canvas or replacement image.
5. Use `canvas.captureStream(30)` to generate a processed video track and pass it to Stream's `call.publish()`."

---

### Q64: What is the significance of the `NEXT_PUBLIC_` prefix in Next.js environment variables?
**Answer**:
"Next.js strictly parses environment variables at build time. Variables prefixed with `NEXT_PUBLIC_` are inlined into the client-side JavaScript bundle and are visible to anyone inspecting browser network calls. Non-prefixed variables are strictly isolated to the Node.js server runtime, safeguarding secrets like API signing keys and database credentials."

---

### Q65: If you had 2 more weeks to work on Meetx, what are the top 3 features you would build?
**Answer**:
"1. **Live Speech-to-Text Transcription & AI Meeting Summary**: Integrate the Deepgram or Whisper API over WebSockets to transcribe speech in real-time, feeding the transcript to Gemini 1.5 Flash to generate automated action items and meeting minutes.
2. **Breakout Rooms**: Implement automated sub-room splitting and host recall workflows for workshop scenarios.
3. **End-to-End Encrypted Data Channels**: Add end-to-end encrypted file sharing directly over WebRTC SCTP data channels without routing files through an intermediate server."

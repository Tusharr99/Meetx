# 07. Challenges and Technical Problem Solving

This document details the real engineering challenges encountered during the development and optimization of **Meetx**, how they were identified and resolved in the source code, the architectural trade-offs made, and a comprehensive guide to **Potential Interview Challenges** that interviewers commonly ask about real-time WebRTC applications.

---

## Part 1: Real Codebase Engineering Challenges

### Challenge 1: Video Stream Flickering & Audio-Level Track Tearing

#### 1. What was the technical challenge?
During live multi-participant video calls, participant video feeds experienced periodic micro-flickering (black frame flashes every 1-2 seconds), especially when someone started or stopped speaking. The video track would unmount from the DOM, recreate its `<video>` element, and renegotiate track attachment.

#### 2. Why did it occur?
In React, when a component is declared **inside** the render function of another component:
```tsx
// ❌ PROBLEMATIC ANTI-PATTERN IN MeetingRoom.tsx
const MeetingRoom = () => {
  // ... state & hooks ...
  const CallLayout = () => {
    switch (layout) {
      case 'grid': return <PaginatedGridLayout />;
      case 'speaker-right': return <SpeakerLayout participantsBarPosition="left" />;
      default: return <SpeakerLayout participantsBarPosition="right" />;
    }
  };

  return (
    <section>
      <CallLayout /> {/* React sees this as a BRAND NEW COMPONENT TYPE every render */}
    </section>
  );
};
```
Stream's `useCallStateHooks()` exposes observables such as speaking state, audio volume levels, and network quality stats. Every time a participant uttered a syllable, the audio level updated, triggering a re-render of `MeetingRoom`. Because `CallLayout` was defined inline, React's reconciliation engine saw a brand-new component reference (`prevCallLayout !== nextCallLayout`), completely tearing down the entire DOM subtree—including the WebRTC `<video>` elements—and recreating it from scratch.

#### 3. How was it resolved in actual code?
We eliminated the inner component declaration and used `useMemo` to memoize the layout JSX element, dependent solely on the `layout` state string:

```tsx
// ✅ OPTIMIZED IMPLEMENTATION IN components/MeetingRoom.tsx
const layoutComponent = useMemo(() => {
  switch (layout) {
    case 'grid':
      return <PaginatedGridLayout />;
    case 'speaker-right':
      return <SpeakerLayout participantsBarPosition="left" />;
    default:
      return <SpeakerLayout participantsBarPosition="right" />;
  }
}, [layout]);

// In the JSX render tree:
return (
  <section className="relative h-screen w-full overflow-hidden pt-4 text-white">
    <div className="relative flex size-full items-center justify-center">
      <div className="flex size-full max-w-[1000px] items-center">
        {layoutComponent} {/* Stable DOM reference; no unmounting on audio ticks */}
      </div>
      {/* ... */}
    </div>
  </section>
);
```
Furthermore, the entire `MeetingRoom` component was wrapped in `React.memo` to prevent parent re-renders from bubbling down into active media tracks.

#### 4. Trade-offs & Alternatives
- **Alternative 1: Moving layout outside the file entirely.**
  - *Trade-off*: Would require passing multiple callbacks and props down. `useMemo` provides the cleanest encapsulation while preserving 60fps render stability.
- **Alternative 2: Custom WebRTC canvas renderer.**
  - *Trade-off*: Excessive complexity and defeats the purpose of using Stream's battle-tested UI primitives.

---

### Challenge 2: Host-Controlled Admission (Waiting Room) Without a Dedicated Database

#### 1. What was the technical challenge?
Meetx needed an enterprise-grade "Waiting Room / Knocking" security feature:
- Only the meeting host can admit guests.
- Guests cannot view or hear participants until admitted.
- Links can be shared, but unauthorized guests must be gated.
- **Key constraint**: Meetx does not maintain a custom SQL/NoSQL database (e.g., PostgreSQL or MongoDB) for meetings. Everything had to be synchronized reliably in real time.

#### 2. Why did it occur?
In standard WebRTC apps, you store room states in Redis or a relational database, listening to WebSockets. In a Serverless Next.js architecture with Stream Video as the coordinator, managing atomic updates to participant states across distributed clients can lead to race conditions where multiple knock requests overwrite each other.

#### 3. How was it resolved in actual code?
We leveraged Stream Video's `call.update()` API using **custom call metadata** and atomic server-side mutations in `actions/stream.actions.ts`:

1. **State Partitioning in Call Custom Data**:
   - `custom.allowedUsers`: Array of Clerk user IDs permitted to bypass the waiting room.
   - `custom.pendingRequests`: Array of request objects `{ userId, userName, userImage, timestamp }`.

2. **Server-Side Authorization Gates**:
   ```typescript
   // actions/stream.actions.ts
   export async function admitUser({
     meetingId,
     admittedUserId,
     decision,
   }: {
     meetingId: string;
     admittedUserId: string;
     decision: 'admit' | 'reject';
   }) {
     const user = await currentUser();
     if (!user) throw new Error('Unauthorized');

     const call = streamServerClient.video.call('default', meetingId);
     const callData = await call.get();

     // Enforce that ONLY the meeting creator can admit users
     if (callData.call.created_by.id !== user.id) {
       throw new Error('Only the meeting host can admit participants');
     }

     const currentAllowed: string[] = (callData.call.custom?.allowedUsers as string[]) || [];
     const currentPending: any[] = (callData.call.custom?.pendingRequests as any[]) || [];

     const updatedPending = currentPending.filter((r) => r.userId !== admittedUserId);
     const updatedAllowed =
       decision === 'admit' && !currentAllowed.includes(admittedUserId)
         ? [...currentAllowed, admittedUserId]
         : currentAllowed;

     await call.update({
       custom: {
         ...callData.call.custom,
         pendingRequests: updatedPending,
         allowedUsers: updatedAllowed,
       },
     });

     return { success: true };
   }
   ```

3. **Frontend Guarding in `MeetingSetup.tsx` & `MeetingRoom.tsx`**:
   The waiting room checks `call.state.custom.allowedUsers`. If the current user is neither the creator (`call.state.createdBy.id === user.id`) nor in `allowedUsers`, they are kept in `MeetingSetup` showing a real-time pending notification ("Waiting for host to admit you...").

#### 4. Trade-offs & Alternatives
- **Alternative 1: Clerk Organization RBAC.**
  - *Drawback*: Requires every meeting guest to belong to a pre-configured enterprise organization. Fails for ad-hoc public meetings.
- **Alternative 2: Webhook-driven microservice.**
  - *Drawback*: Requires managing external web servers, increasing hosting cost and operational complexity.
- **Trade-off made**: Custom metadata updates have a ~200-500ms propagation latency over Stream's coordinator WebSockets, which is completely acceptable for admission control.

---

### Challenge 3: In-Meeting Live Ephemeral Chat with Instant Fallback

#### 1. What was the technical challenge?
Users required a live text chatbox during calls (similar to Zoom or Teams) that:
- Automatically resets when the call ends (no permanent chat cluttering a database).
- Synchronizes instantly between all active participants.
- Works even if custom WebSocket events encounter network packet drops.

#### 2. Why did it occur?
Stream Video is optimized for media streaming, not text chat (Stream has a separate Chat SDK which requires additional paid plans and credentials). We needed real-time messaging without introducing an extra paid dependency or external Redis cluster.

#### 3. How was it resolved in actual code?
We built a dual-channel sync engine in `hooks/useMeetingChat.ts`:
1. **Primary Transport (Stream Custom Events)**:
   When a user sends a message, it calls `call.sendCustomEvent({ type: 'chat-message', ... })`. All participants listen via `call.on('custom', (event) => ...)`.
2. **Persistence Fallback (Call Metadata Store)**:
   Simultaneously, `sendMeetingChatMessage` appends the message to `custom.chatMessages` (capped at the last 50 messages to avoid payload bloat).
3. **Optimistic UI Updates**:
   The sender's UI updates immediately before network confirmation, giving 0ms perceived latency.

```typescript
// hooks/useMeetingChat.ts snippet
const sendMessage = useCallback(
  async (text: string) => {
    if (!text.trim() || !user || !call) return;

    const newMessage: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      senderId: user.id,
      senderName: user.fullName || user.username || 'Participant',
      senderImage: user.imageUrl,
      text: text.trim(),
      timestamp: Date.now(),
    };

    // 1. Optimistic local update
    setMessages((prev) => [...prev, newMessage]);

    // 2. Broadcast via WebSocket custom event
    try {
      await call.sendCustomEvent({
        type: 'chat-message',
        ...newMessage,
      });
    } catch (err) {
      console.warn('Realtime event failed, falling back to Server Action:', err);
    }

    // 3. Sync to call custom metadata buffer
    await sendMeetingChatMessage({
      meetingId: call.id,
      message: newMessage,
    });
  },
  [call, user]
);
```

#### 4. Trade-offs & Alternatives
- **Trade-off**: Storing the last 50 messages in call metadata limits message history for very long meetings. However, since meeting chat is intended to be **ephemeral** (temporary links, quick questions), this matches user requirements perfectly and incurs zero extra database cost.

---

### Challenge 4: Stream Video Client Lifetime & Authentication Race Conditions

#### 1. What was the technical challenge?
When navigating between pages or refreshing the dashboard, the application occasionally threw:
`StreamVideoClient has already been initialized` or `User not authenticated in token provider`.

#### 2. Why did it occur?
In `providers/StreamClientProvider.tsx`, the `useEffect` hook depends on Clerk's user object:
```tsx
// ❌ PROBLEMATIC DEPENDENCY ARRAY
useEffect(() => {
  if (!isLoaded || !user) return;
  const client = new StreamVideoClient({ ... });
  setVideoClient(client);
}, [user, isLoaded]); // 'user' is an object reference that changes on every token refresh!
```
Every time Clerk refreshed the session token in the background, `user` became a new object reference, triggering the effect, tearing down the existing WebRTC client, and instantiating a new one mid-session.

#### 3. How was it resolved in actual code?
We stabilized the hook dependencies to depend strictly on primitive values:
```tsx
// ✅ STABILIZED IMPLEMENTATION IN providers/StreamClientProvider.tsx
useEffect(() => {
  if (!isLoaded || !user) return;
  if (!apiKey) throw new Error('Stream API key is missing');

  const client = new StreamVideoClient({
    apiKey,
    user: {
      id: user.id,
      name: user.username || user.id,
      image: user.imageUrl,
    },
    tokenProvider,
  });

  setVideoClient(client);

  return () => {
    client.disconnectUser();
    setVideoClient(undefined);
  };
}, [isLoaded, user?.id]); // Only re-runs if user ID genuinely changes or Clerk loads
```

---

### Challenge 5: Mobile Viewport Height Shifting & Virtual Keyboard Overlap

#### 1. What was the technical challenge?
On mobile devices (iOS Safari & Android Chrome), clicking the chat input caused the virtual keyboard to slide up, pushing the video call controls and participant grid off-screen. Additionally, CSS `height: 100vh` caused the bottom controls to be clipped behind mobile address bars.

#### 2. Why did it occur?
Classic `100vh` on mobile browsers includes the height of the browser's collapsible URL bar. When the address bar expands or shrinks, the viewport reflows. Furthermore, virtual keyboards resize visual viewports without updating layout viewports in older CSS specifications.

#### 3. How was it resolved in actual code?
1. **Upgraded Viewport Units to `100dvh` (Dynamic Viewport Height)**:
   Replaced all `h-screen` or `100vh` declarations in meeting containers with `h-[100dvh]`, ensuring the interface automatically responds to collapsible browser chrome.
2. **Floating Glassmorphic Control Bar with Flex Wrapping**:
   In `components/MeetingRoom.tsx`, control buttons wrap gracefully, padding scales down on screens `< 640px`, and dropdown menus flip to avoid boundary overflows.
3. **Full-Screen Mobile Drawers**:
   On mobile screens, the Chat and Participant lists transform from sidebars into sliding bottom drawers (`fixed inset-x-0 bottom-0 max-h-[85dvh]`), preserving the background call state while focusing user input.

---

## Part 2: Potential Interview Challenges (Hypothetical Scenarios)

These are deep technical challenges that senior interviewers frequently ask to assess your system design, networking, and scalability depth.

---

### Interview Scenario 1: "How would you handle NAT and Firewall traversal when WebRTC direct connection fails?"

#### Concept:
WebRTC requires devices to discover their public IP addresses and negotiate peer-to-peer or peer-to-server media paths through NAT (Network Address Translation).

#### The Technical Problem:
- **STUN (Session Traversal Utilities for NAT)** works for ~80-85% of standard routers (Full Cone, Restricted Cone NAT).
- Under **Symmetric NAT** (common in corporate offices, universities, cellular 4G/5G carriers), every outgoing connection to a different destination IP/port gets mapped to a new external port. STUN fails because the port reported by the STUN server is different from the port expected by the media server.

#### How Meetx Solves This:
Meetx relies on **Stream Video's Global SFU Infrastructure**, which provisions distributed **TURN (Traversal Using Relays around NAT)** servers:
1. During ICE (Interactive Connectivity Establishment) candidate gathering, the client gathers three types of candidates:
   - `host`: Local IP address on the Wi-Fi/LAN.
   - `srflx` (Server Reflexive): Public IP/port discovered via STUN.
   - `relay`: Relayed address provided by a TURN server over UDP/TCP/TLS (port 443).
2. If symmetric NAT blocks UDP or firewalls block high-range ports, the WebRTC stack falls back to **TURN over TLS (Port 443)**, disguising media packets as standard HTTPS traffic to bypass enterprise firewalls.

---

### Interview Scenario 2: "How would you scale Meetx from 10 participants to 500 participants in a single meeting?"

#### The Technical Problem:
In a 10-person call, each participant sends 1 video stream and receives 9. That is `10 * 9 = 90` downstream tracks.
In a 500-person call:
- Full mesh: `500 * 499 ≈ 250,000` connections (device crashes instantly).
- Basic SFU: Forwarding all 499 video streams to all 500 participants = `500 * 499 = 249,500` server streams (user bandwidth saturated).

#### Architectural Solution (How to explain to the interviewer):
1. **SFU Selective Forwarding & Active Speaker Detection**:
   The SFU does not forward 499 video streams to every participant. It forwards:
   - High-definition video for the active speaker (1 stream).
   - Low-definition thumbnail video for the top 5-8 most recent speakers or pinned users.
   - Audio-only tracks for remaining participants (with silence suppression / DTX).
2. **Simulcast & SVC (Scalable Video Coding)**:
   - The publisher encodes their video stream into 3 spatial layers:
     - **High**: 1080p @ 2.5 Mbps (for pinned/spotlight view).
     - **Medium**: 720p @ 800 kbps (for standard grid view).
     - **Low**: 180p @ 150 kbps (for thumbnail bar).
   - The SFU intelligently routes only the Low layer to participants whose UI shows thumbnail tiles, saving ~85% downlink bandwidth.
3. **WebRTC BWE (Bandwidth Estimation) & Congestion Control**:
   - Clients send RTCP (Real-time Transport Control Protocol) Receiver Reports (RR) containing packet loss and jitter metrics.
   - Using Google Congestion Control (GCC), the SFU automatically steps down bitrate before packet loss causes visible video freezing.

---

### Interview Scenario 3: "What happens if a user's Clerk or Stream authentication token expires in the middle of a 2-hour meeting?"

#### The Technical Problem:
JSON Web Tokens (JWTs) have a short expiration time (e.g., 1 hour). If a token expires mid-call, subsequent API calls or media renegotiations will fail with `401 Unauthorized`.

#### How It Is Architected in Meetx:
1. **Token Refresh Handshake**:
   In `StreamClientProvider.tsx`, the client is initialized with a `tokenProvider` function rather than a static token string:
   ```typescript
   const client = new StreamVideoClient({
     apiKey,
     user: { id: user.id, ... },
     tokenProvider: tokenProvider, // Function reference, NOT static string!
   });
   ```
2. **Automatic Lifecycle Renewal**:
   - The Stream SDK tracks token validity internally.
   - When the token reaches ~80% of its lifetime (e.g., 5 minutes before expiration), the SDK automatically invokes the registered `tokenProvider` function.
   - `tokenProvider` calls the Next.js Server Action `tokenProvider()`, which queries Clerk's `currentUser()` and signs a fresh Stream JWT with a new 1-hour expiration.
   - The existing WebRTC PeerConnection continues uninterrupted without audio/video dropouts.

---

### Interview Scenario 4: "How do you prevent malicious users from tampering with Meeting ID parameters in the URL to join private calls?"

#### The Technical Problem:
Meeting URLs follow the format `/meeting/[id]`. A malicious user could brute-force IDs (e.g., `meeting/123`, `meeting/test`) or copy a leaked meeting URL.

#### Defensive Architecture in Meetx:
1. **Cryptographically Secure Room IDs**:
   Instant meetings generated by `MeetingTypeList.tsx` use UUID v4 (`crypto.randomUUID()`), providing $2^{122}$ possible combinations, making brute-force enumeration mathematically impossible.
2. **Host Admission Gatekeeper**:
   Even if an attacker guesses or intercepts a valid UUID:
   - They land on the `/meeting/[id]` route.
   - The route checks `call.state.custom.allowedUsers`.
   - The attacker is placed in the waiting room state and cannot establish a media connection until the host explicitly clicks "Admit" in the `JoinRequestsManager` interface.
3. **Server-Side Token Gating**:
   A user cannot even instantiate a Stream video call without a valid token generated by `actions/stream.actions.ts`. The Server Action validates that the requester has a verified Clerk session. Unauthenticated requests are rejected immediately at the server boundary.

---

## Summary Matrix for Interview Quick Recall

| Challenge / Scenario | Root Cause | Actual / Recommended Solution |
| :--- | :--- | :--- |
| **Video Blinking** | Inline component recreation in `MeetingRoom.tsx` | Memoize layout with `useMemo`, wrap in `React.memo` |
| **Waiting Room** | No custom database for admission state | Store `allowedUsers` & `pendingRequests` in Stream custom call metadata |
| **In-Call Chat** | Needed zero-cost ephemeral chat | Dual-transport: WebSocket custom events + 50-message metadata buffer |
| **Token Reset** | Object reference changing in `useEffect` deps | Switch dependencies from `[user]` to `[isLoaded, user?.id]` |
| **Mobile Clipping** | `100vh` ignores mobile address bar/keyboard | Switch to `100dvh`, responsive drawer sheet, flex wrapping |
| **Symmetric NAT** | Port randomization blocks direct P2P | Stream SFU with TURN over TLS (port 443) fallback |
| **500-Participant Scale** | N-way bandwidth explosion | SFU Active Speaker forwarding, Simulcast (High/Med/Low layers) |
| **Mid-Call Token Expiry** | JWT expires during long meetings | Pass async `tokenProvider` function for transparent proactive renewal |

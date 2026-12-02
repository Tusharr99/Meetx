# 15. Realistic Technical Mock Interview

This document is a complete transcript of a high-level technical interview for a **Full-Stack / Frontend / Real-Time Systems Engineer** role. It simulates the depth, back-and-forth dialogue, whiteboard system design, and code drilling typical of top tech companies.

---

## Participants
- **Interviewer**: Staff Software Engineer & Technical Architect (15+ years experience)
- **Candidate**: You (defending Meetx)

---

## Phase 1: Candidate Introduction & Project Architecture

**Interviewer**: Welcome! I see you built **Meetx**, a video conferencing web application. Can you give me an overview of the architecture and explain what motivated your technology choices?

**Candidate**:
"Thank you! Meetx is a full-stack, enterprise-grade video conferencing platform built with Next.js 14 App Router, WebRTC via Stream Video's Selective Forwarding Unit (SFU) edge network, and Clerk for identity and access management.

The motivation behind the architecture was to deliver a low-latency, scalable conferencing tool with zero dedicated database overhead. Instead of spinning up a traditional relational database and managing connection pools for serverless functions, I adopted a **Dual-BaaS model**:
1. **Clerk** manages user identities, OAuth providers, and session tokens.
2. **Stream Video Coordinator** manages real-time room states, WebRTC signaling, participant status, and custom metadata for admission control and ephemeral in-call chat.
3. **Next.js Server Actions** act as the server-side authorization layer, securely signing JWTs using our private secrets without exposing them to client bundles.

The frontend is built with TypeScript, Tailwind CSS, and Shadcn UI, with deep optimizations for WebRTC track stability and mobile responsiveness using `100dvh`."

**Interviewer**: Interesting. You mentioned using an SFU rather than a peer-to-peer mesh. Why? At what scale does P2P fail, and what does the SFU buy you?

**Candidate**:
"In a pure P2P mesh network, every participant establishes a bidirectional peer connection with every other participant. For $N$ participants, each client must upload $N-1$ video streams and download $N-1$ video streams. By the time you reach 4 or 5 participants, a user's home Wi-Fi uplink is completely saturated.

An SFU—Selective Forwarding Unit—solves this by acting as a media relay. Each participant sends their audio and video stream **once** to the SFU uplink. The SFU then selectively forwards those streams to the other participants. It doesn't decode or transcode the video (like an MCU does), so server CPU overhead is low, but it enables active-speaker detection, bandwidth adaptation, and Simulcast. It scales comfortably to 100+ participants per room."

---

## Phase 2: Live Code & WebRTC Deep Dive

**Interviewer**: Let's dig into the code. When building video applications in React, developers frequently encounter re-rendering bugs. Did you run into any performance bottlenecks or video glitching during development?

**Candidate**:
"Yes, absolutely. We encountered a critical bug where participant video tiles flashed black every 1-2 seconds whenever someone was speaking.

When I investigated with Chrome DevTools React Profiler and `chrome://webrtc-internals`, I found the culprit was in `components/MeetingRoom.tsx`. We had defined an inline helper component inside `MeetingRoom`:
```tsx
const CallLayout = () => {
  switch (layout) {
    case 'grid': return <PaginatedGridLayout />;
    // ...
  }
};
```
Stream's `useCallStateHooks` publishes frequent audio level updates. Every time a participant uttered a word, `MeetingRoom` re-rendered. Because `CallLayout` was declared inside the function body, React's reconciliation algorithm treated it as a brand-new component type on every render. This caused React to completely unmount the DOM subtree—including the HTML `<video>` elements bound to WebRTC media tracks—and recreate them.

I resolved it by converting `CallLayout` into a memoized JSX element using `useMemo`:
```tsx
const layoutComponent = useMemo(() => {
  switch (layout) {
    case 'grid': return <PaginatedGridLayout />;
    case 'speaker-right': return <SpeakerLayout participantsBarPosition="left" />;
    default: return <SpeakerLayout participantsBarPosition="right" />;
  }
}, [layout]);
```
And then wrapped `MeetingRoom` in `React.memo`. This stabilized the DOM references, cutting re-renders during active speech by over 80% and completely stopping video flickering."

**Interviewer**: Excellent diagnosis. Now, let's talk about security. How does your waiting room feature work? Specifically, how do you prevent an attacker from modifying client-side JavaScript to bypass the waiting room and force their way into the call?

**Candidate**:
"The waiting room security is enforced server-side.
When a call is created, its custom metadata initializes `allowedUsers: [creatorId]`. If an unadmitted guest navigates to `/meeting/[id]`, the frontend renders `MeetingSetup` showing 'Knock to Join'.

If an attacker tampers with their client-side code and tries to force-mount `MeetingRoom`, they still cannot bypass the security because:
1. **WebRTC Media Authorization**: The client requires a valid Stream user token generated by our `tokenProvider()` Server Action. The Server Action confirms they are signed in via Clerk.
2. **Host Admission Gatekeeper**: When a user knocks, it invokes `requestToJoinMeeting()`, appending their user ID to `pendingRequests`. The host alone has the authority to call `admitUser()`.
3. **Server-Side Host Verification**: In `actions/stream.actions.ts`:
```typescript
if (callData.call.created_by.id !== user.id) {
  throw new Error('Only the meeting host can admit participants');
}
```
The Server Action inspects Clerk's authenticated session on the server and verifies that the caller's ID matches the call creator's ID. An attacker cannot forge this check because our `STREAM_SECRET_KEY` is never sent to the browser."

---

## Phase 3: Whiteboard System Design Challenge

**Interviewer**: Let's do a system design exercise. Suppose Meetx needs to support a **10,000-person company All-Hands webinar**. The CEO and executives will speak with video, and 9,995 employees will watch live and submit text questions. How would you architect this?

**Candidate**:
"A 10,000-person interactive WebRTC room is not practical or cost-effective because maintaining 10,000 bidirectional signaling and SRTP connections on an SFU creates unnecessary overhead.

Here is how I would design the **Webinar Broadcast Architecture**:

```
[Speakers (5-10 Users)]
         │  (WebRTC Bidirectional)
         ▼
[Interactive SFU Cluster] ─── Composite Egress (RTMP / HLS Transcoder)
                                       │
                                       ▼
                       [Global CDN (Cloudflare / Fastly)]
                                       │
                                       ▼ (Low-Latency HLS / LL-DASH)
                       [9,995 Viewers (Read-Only Players)]
```

### 1. Two-Tier Participant Topology:
- **Interactive Tier (Speakers/Hosts)**: The 5-10 speakers connect to Meetx via standard WebRTC SFU. They have sub-150ms bidirectional latency for natural conversation.
- **Broadcast Tier (Audience)**: We spin up an egress worker node on the SFU. This worker captures the composite mixed video and pushes an RTMP stream into a video transcoding pipeline (e.g., AWS MediaLive or Stream Live Broadcast).
- The pipeline packages the stream into **Low-Latency HLS (LL-HLS)** with 2-second chunk durations and serves it via a global CDN. Viewers watch the stream with a 2-3 second latency, which is virtually imperceptible for an all-hands broadcast.

### 2. Scalable Audience Interaction (Q&A / Chat):
- If 10,000 users send chat messages over WebSockets directly to the call coordinator, it will cause severe socket fan-out saturation.
- We decouple webinar chat from the video room. We use **Redis Pub/Sub** backed by a cluster of Node.js WebSocket servers or a managed service like AWS AppSync / Ably.
- We implement rate limiting (e.g., 1 message per 10 seconds per viewer) and active upvoting for Q&A questions."

---

## Phase 4: Edge Cases, Failure Modes & Debugging

**Interviewer**: What happens when a user on a mobile device transitions from home Wi-Fi to cellular 4G while on an active call in Meetx?

**Candidate**:
"When switching networks:
1. The local IP address changes, invalidating the existing ICE candidate path.
2. The WebRTC connection drops into `disconnected` state.
3. Stream's SDK triggers an **ICE Restart**. It generates a new SDP offer with the `ice-restart` flag, gathers new candidates on the 4G network interface, and conducts connectivity checks with the SFU.
4. In our UI, `useCallCallingState()` transitions to `CallingState.RECONNECTING`, displaying a temporary reconnection indicator.
5. Once the 4G ICE candidates are validated, media packets resume flowing, and the state returns to `JOINED` without forcing the user to re-enter or reload the webpage."

**Interviewer**: How did you handle clock drift between your server and Stream's authentication servers?

**Candidate**:
"In `actions/stream.actions.ts`, when generating the user token with `streamClient.generateUserToken()`, system clocks between servers can drift by a few seconds. If our server's clock was 2 seconds ahead, Stream's validation server would evaluate the `issued` (iat) claim as being in the future and reject the token as invalid.
I resolved this by subtracting 60 seconds from the issued timestamp:
```typescript
const issued = Math.floor(Date.now() / 1000) - 60;
```
This provided a safe 1-minute buffer, ensuring tokens are accepted immediately regardless of minor NTP clock skew."

---

## Phase 5: Interviewer Debrief & Evaluation Scorecard

```
┌────────────────────────────────────────────────────────┐
│             CANDIDATE EVALUATION SCORECARD             │
├──────────────────────────┬───────┬─────────────────────┤
│ Dimension                │ Score │ Assessment          │
├──────────────────────────┼───────┼─────────────────────┤
│ WebRTC & Networking      │ 5 / 5 │ Exceptional depth   │
│ React & Performance      │ 5 / 5 │ Pinpointed DOM bug  │
│ System Architecture      │ 5 / 5 │ Pragmatic Dual-BaaS │
│ System Design (Webinar)  │ 5 / 5 │ Clean SFU/CDN split │
│ Security & Auth          │ 5 / 5 │ Strict server gates │
├──────────────────────────┴───────┴─────────────────────┤
│ VERDICT: STRONG HIRE (Senior Engineer / Tech Lead)    │
└────────────────────────────────────────────────────────┘
```

### Interviewer's Internal Notes:
- *"The candidate demonstrated genuine mastery of the code. They did not speak in vague generalities—they cited exact function names (`admitUser`, `useMeetingChat`, `tokenProvider`), detailed the React reconciliation breakdown that caused video blinking, and gave a textbook explanation of ICE restarts and clock drift."*
- *"Architectural maturity was evident in their justification of the Dual-BaaS model. They understood why NOT having a dedicated database was an advantage for this serverless use case."*
- *"The candidate is thoroughly prepared for technical interviews."*

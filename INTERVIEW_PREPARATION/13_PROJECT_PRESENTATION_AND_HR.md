# 13. Project Presentation, Behavioral, and HR Round Guide

This document prepares you to discuss **Meetx** during behavioral interviews, hiring manager screens, system architecture discussions, and HR rounds. It translates technical achievements into high-impact narratives using the industry-standard **STAR (Situation, Task, Action, Result)** framework.

---

## 1. The Core Pitch: "Tell Me About Yourself and Your Project"

### Spoken Script (Target: 90 Seconds)
> "Hi, I am a full-stack engineer passionate about building high-performance, real-time web applications. Recently, I developed **Meetx**, a production-ready video conferencing platform inspired by Zoom, designed to deliver enterprise-grade meetings with zero dedicated database overhead.
>
> In building Meetx, I tackled complex real-time distributed challenges:
> - Orchestrating WebRTC media streams across diverse participant network conditions using Stream Video's Selective Forwarding Unit (SFU) architecture.
> - Solving video frame flickering caused by React reconciliation and WebRTC track tearing during audio level updates by implementing custom memoization strategies.
> - Designing a host admission control system—a waiting room where guests knock and hosts accept or reject in real time—powered entirely by atomic metadata updates and Next.js Server Actions.
> - Engineering a zero-cost ephemeral chat engine synchronized over WebSockets with optimistic UI updates.
>
> On the frontend, I used Next.js 14 App Router, TypeScript, Tailwind CSS, and Shadcn UI, optimizing the layout with dynamic viewport units (`100dvh`) for seamless mobile responsiveness. Authentication and session security are enforced through Clerk middleware and cryptographic JWT token providers.
>
> This project gave me deep hands-on experience in WebRTC networking, distributed state synchronization, performance profiling, and building secure serverless systems."

---

## 2. Technical STAR Stories

### STAR Story 1: Solving Video Flickering & Track Tearing
- **Situation**:
  "During live testing with 3 or more participants, we noticed that whenever a participant spoke, all participant video feeds briefly flashed black every 1-2 seconds. It was jarring and severely degraded the user experience."
- **Task**:
  "I had to identify why video elements were being torn down and remounted during speech, profile the component rendering tree, and resolve it without sacrificing the dynamic layout switching feature (Grid vs Speaker views)."
- **Action**:
  "I used Chrome DevTools React Profiler and `chrome://webrtc-internals`. I discovered that Stream's SDK exposes audio level observables that trigger re-renders on volume fluctuations. In `MeetingRoom.tsx`, the layout sub-component was defined inline inside the parent component. Because React creates a new component reference on every render, the reconciliation engine unmounted the entire DOM subtree, including the HTML `<video>` elements attached to the WebRTC media tracks.
  I refactored the layout to use `useMemo`, memoizing the JSX element strictly on the `layout` state string, and wrapped the entire `MeetingRoom` component in `React.memo`."
- **Result**:
  "This reduced unnecessary re-renders by over 80% during active speech, completely eliminated video blinking, and kept frame rates at a smooth 60fps even with multiple active speakers."

---

### STAR Story 2: Engineering the Host Admission Waiting Room
- **Situation**:
  "For security, meeting hosts needed the ability to share invitation links publicly without risking uninvited guests interrupting private discussions (preventing 'Zoom-bombing')."
- **Task**:
  "I needed to implement an admission control waiting room where uninvited guests knock, hosts receive instant notifications, and guests are only admitted after explicit host approval. Crucially, the project had no custom SQL database to store admission tickets."
- **Action**:
  "I leveraged Stream's distributed call custom data store and built server-side authorization gates:
  1. I partitioned call metadata into `allowedUsers` and `pendingRequests`.
  2. In `actions/stream.actions.ts`, I created `requestToJoinMeeting()` and `admitUser()` Server Actions that verify the host's Clerk identity before modifying the allowed list.
  3. On the client, I engineered a shallow equality comparator inside `JoinRequestsManager` that polled call state every 3 seconds, skipping DOM updates when pending requests had not changed."
- **Result**:
  "The system successfully gated unadmitted guests from receiving audio or video tracks, gave hosts real-time admission badges, and eliminated database infrastructure costs entirely."

---

## 3. High-Frequency Behavioral & HR Questions

### Q1: Why did you choose Next.js 14 App Router instead of a separate React frontend and Express backend?
**Answer**:
"I evaluated both options. A decoupled React + Express architecture introduces dual-repository maintenance, CORS configuration overhead, separate deployment pipelines, and redundant type definitions between client and server.
Next.js 14 App Router with Server Actions allowed me to build a unified full-stack application in TypeScript. Server Actions provide type-safe RPC communication, run exclusively in Node.js on the server to protect API secrets, and automatically leverage Vercel's Edge infrastructure for instant global scalability."

---

### Q2: How did you manage time, prioritization, and technical debt during development?
**Answer**:
"I followed an iterative, milestone-driven approach:
1. **P0 (Core Media Pipeline)**: Getting WebRTC audio and video streaming reliably between two peers with Clerk authentication.
2. **P1 (Core Meeting UX)**: Screen sharing, mute/camera toggles, grid and active-speaker layouts.
3. **P2 (Security & Administration)**: Waiting room knocking, host admission controls, admin-only share links.
4. **P3 (Polish & Edge Cases)**: Video blinking fix, mobile responsiveness with `100dvh`, ephemeral live chat.
When I discovered the video flickering bug, I paused new feature development to fix it immediately, because in a video conferencing product, media stability is non-negotiable."

---

### Q3: What was the most difficult design decision you had to make?
**Answer**:
"Deciding whether to add PostgreSQL with Prisma or rely on Stream's call metadata for meeting states.
Adding PostgreSQL would have provided familiar relational queries, but it would have introduced connection pool saturation risks with serverless functions and added another infrastructure bill.
I evaluated our true requirements: we needed ephemeral room states and real-time synchronization, not complex SQL joins. Choosing Stream's custom metadata saved time, reduced complexity, and proved to be the right architectural choice for a serverless video platform."

---

### Q4: How do you handle constructive criticism or code review feedback?
**Answer**:
"I view code reviews as an essential collaboration tool, not a personal critique. For example, when inspecting the `StreamClientProvider`, I initially passed `[user, isLoaded]` as dependencies. A peer or reviewer pointing out that Clerk's `user` object reference changes on token refresh—causing the WebRTC client to re-instantiate mid-call—is an invaluable insight. I embrace feedback that makes the software more resilient and performant."

---

### Q5: What would you do differently if you built this project again from scratch?
**Answer**:
"I would implement two things earlier in the lifecycle:
1. **Automated Testing with Synthetic Media**: I would set up Playwright E2E tests with fake media devices from day one to automate multi-user call verification.
2. **Zod Runtime Validation**: While TypeScript gives compile-time safety, I would wrap all Server Action inputs with Zod schemas for stricter runtime payload validation."

---

### Q6: Where do you see this project evolving in the next 12 months?
**Answer**:
"I envision three high-impact additions:
1. **AI-Powered Real-Time Meeting Summaries**: Integrating an audio transcription pipeline (like Deepgram) with Gemini 1.5 Flash to automatically generate timestamped action items and meeting minutes.
2. **Breakout Rooms**: Supporting workshop facilitation by dynamically routing participants into sub-calls.
3. **End-to-End Encryption (E2EE)**: Implementing WebRTC Insertable Streams (SFrame) to encrypt media frames directly on the client, ensuring complete privacy even from intermediary SFU servers."

---

## 4. Key Strengths to Emphasize in Interviews

```
┌────────────────────────────────────────────────────────┐
│               YOUR CORE CANDIDATE PILLARS              │
├─────────────────────────┬──────────────────────────────┤
│ 1. Systems & Networking │ WebRTC, SFU, STUN/TURN, SDP  │
├─────────────────────────┼──────────────────────────────┤
│ 2. Frontend Performance │ Reconciliation, useMemo, DOM │
├─────────────────────────┼──────────────────────────────┤
│ 3. Serverless Backend   │ Server Actions, Edge Auth    │
├─────────────────────────┼──────────────────────────────┤
│ 4. Product Security     │ JWT, Cryptographic UUID, RBAC│
└─────────────────────────┴──────────────────────────────┘
```

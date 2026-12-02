# 01. Project Overview — Meetx

---

## 1. Executive Summary

| Attribute | Details |
| :--- | :--- |
| **Project Name** | **Meetx** |
| **One-Line Description** | A modern, production-grade video conferencing platform built with Next.js 14 App Router, WebSockets, WebRTC SFU via Stream Video SDK, and Clerk Authentication featuring host admission control, in-call live chat, and zero-flicker streaming. |
| **Architecture Paradigm** | Serverless / Hybrid Next.js (Server Components + Client Components + Server Actions) with Managed Edge WebRTC SFU |
| **Primary Languages** | TypeScript, React 18, Next.js 14, Tailwind CSS |
| **Target Platforms** | Web, Mobile Web (iOS Safari, Android Chrome), Tablets |

---

## 2. Problem Statement

Video conferencing is no longer a luxury; it is critical infrastructure for remote teams, educators, telehealth, and personal communication. However:
1. **Security Vulnerabilities ("Zoom-bombing")**: Traditional open meeting links permit anyone with a URL to enter and disrupt calls. Most lightweight open-source clones allow direct entry without host authorization.
2. **WebRTC Complexity & Infrastructure Cost**: Building scalable WebRTC from scratch requires deploying, maintaining, and scaling complex Mesh, MCU (Multipoint Control Unit), or SFU (Selective Forwarding Unit) media servers, signaling servers, STUN/TURN servers, and handling network jitter across continents.
3. **Flickering & UI Re-render Bottlenecks**: Many React-based video apps suffer from continuous video track tearing, frame drops, and blinking when component state updates (such as participant volume changes or chat activity).
4. **Mobile Usability Gaps**: Most desktop-first clones break on mobile screens—control bars wrap into three rows, and opening chat squashes the video down to unviewable dimensions.

---

## 3. Why Meetx Was Built

**Meetx** was engineered to solve these exact challenges:
- **Enterprise-Grade Host Governance**: Implemented an explicit **Host Admission Gate (Waiting Room / Knocking)**. Only the meeting administrator can share the invitation link and admit or deny participants into the live call.
- **Managed Global SFU Architecture**: Leveraged **Stream Video SDK** backed by a distributed edge SFU network. Instead of peer-to-peer mesh (which overwhelms client bandwidth beyond 4 users), Stream’s SFU routes individual media streams efficiently, enabling high-definition multi-party calls.
- **Ephemeral In-Meeting Chat**: Built low-latency in-call messaging running directly over the meeting's real-time coordinator WebSockets without requiring a heavy external chat database.
- **Performance & Zero-Flicker Rendering**: Architected a memoized video layout tree that completely eliminates component unmounting and WebRTC track resets during live audio and participant state fluctuations.
- **True Mobile Responsiveness**: Redesigned the meeting experience with dynamic viewport height (`100dvh`), floating glassmorphic pill controls, and full-screen modal overlays on mobile viewports.

---

## 4. Real-World Use Cases

1. **Confidential Business Meetings**: Internal executive standups, interviews, and board reviews where unintended participants must be held in a waiting lobby until verified.
2. **Remote Education & Classroom Lectures**: Instructors act as hosts; students request entry and can participate via video, audio, or live chat.
3. **Telehealth Consultations**: Doctors consult patients one-on-one; patients wait in the digital waiting room until the physician admits them.
4. **Personal Video Rooms**: Every registered user has a dedicated, permanent personal meeting room link for quick drop-in conversations.

---

## 5. Main Objectives & Target Users

### Objectives
- Deliver sub-100ms signaling and low-latency audio/video transmission.
- Guarantee host authority over meeting access and link distribution.
- Ensure zero video flickering caused by React state changes.
- Provide a clean, dark-themed responsive UI for both desktop and mobile.

### Target Users
- **Meeting Hosts / Admins**: Team leads, recruiters, teachers, managers who create and control meetings.
- **Meeting Participants / Guests**: Attendees who join via invite links, wait for approval, and participate with video/mic/chat.
- **Individual Users**: Anyone needing an instant room or personal meeting ID for regular check-ins.

---

## 6. Key Features (Implemented vs. Planned)

### A. Fully Implemented Features (Verified in Codebase)
- **Authentication & User Management**: Clerk-powered email, password, and social OAuth login with protected routes via `middleware.ts`.
- **Instant Meeting Creation**: One-click meeting generation with custom UUIDs, immediately rendering a share link modal before joining.
- **Scheduled Meetings**: Date and time picker integration (`react-datepicker`) to schedule future calls with custom descriptions.
- **Personal Meeting Room**: Dedicated static room bound to the user's unique Clerk ID (`/meeting/${user.id}?personal=true`).
- **Host Admission Control (Waiting Room)**:
  - Non-host attendees are intercepted in [`WaitingRoom.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/WaitingRoom.tsx).
  - Attendees can test their camera and microphone preview while waiting.
  - Hosts receive real-time knocking notifications via [`JoinRequestsManager.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/JoinRequestsManager.tsx) with **Admit**, **Deny**, and **Admit All** actions.
  - Cryptographically verified server actions prevent unauthorized permission granting.
- **Admin-Only Link Sharing**:
  - Only the host sees the "Share Link" button inside the active meeting room and on meeting cards.
  - Native browser sharing (`navigator.share`) on mobile devices.
- **In-Call Live Chatbox ([`MeetingChat.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/MeetingChat.tsx))**:
  - Ephemeral chat running over Stream WebSockets.
  - Unread notification badges on the control bar.
  - Sender identification, host badges, timestamps, auto-scrolling, and Enter-key sending.
  - Full-screen focused drawer on mobile; docked side panel on desktop.
- **Zero-Flicker Layout Switching**: Grid view, Speaker-Left, and Speaker-Right layouts memoized with `React.memo` and `useMemo`.
- **In-Call Controls**: Camera mute/unmute, microphone mute/unmute, participant roster, end call for everyone (host-only).
- **Meeting History & Recordings**: Upcoming calls list, previous calls list, and recording replay integration (`CallList.tsx`).
- **Production Resilience**: Branded Error Boundary (`app/error.tsx`), custom 404 handler (`app/not-found.tsx`), and remote image domain allowlisting for Google and GitHub avatars.

### B. Partially Implemented / Dependent on External Tier
- **Cloud Recording**: The UI and SDK triggers are implemented (`useGetCalls.ts`, `queryRecordings()`), but actual recording storage requires enabling Stream Video's server-side egress / AWS S3 recording bucket in the Stream Dashboard.
- **Live Transcription**: SDK supports transcription hooks (`useIsCallTranscribingInProgress`), but requires an active third-party speech-to-text API provider configured on Stream backend.

### C. Future Enhancements
- End-to-end encryption (E2EE) using WebRTC insertable streams.
- Virtual background blur and replacement via WebAssembly / MediaPipe ML models.
- Persistent meeting notes / collaborative whiteboard exportable to PDF.
- Breakout rooms for large group workshops.

---

## 7. Functional & Non-Functional Requirements

### Functional Requirements
1. The system must authenticate users before allowing room creation or participation.
2. The system must generate unique, non-colliding meeting IDs (`crypto.randomUUID()`).
3. The system must allow hosts to admit or deny participants in real time.
4. The system must transmit audio and video bidirectional streams over WebRTC.
5. The system must allow participants to send and receive text messages during the call.
6. The host must be able to terminate the call for all participants simultaneously.

### Non-Functional Requirements
1. **Performance**: Media rendering must maintain 30+ FPS video with no unmounting or flickering during call state changes.
2. **Security**: Server Actions must authenticate callers; guest users must never possess admin tokens or direct admission rights.
3. **Availability & Scalability**: Media routing must scale across multiple users without overloading peer CPU/bandwidth (achieved via SFU).
4. **Responsiveness**: All interactive controls must function on viewports from 320px (mobile) to 4K desktop screens.
5. **Observability & Error Handling**: Graceful error screens and non-blocking toast notifications for network/device errors.

---

## 8. Technical Interview Pitch (3 Versions)

### 30-Second Elevator Pitch
> *"Meetx is a full-stack, enterprise-style video conferencing application built with Next.js 14, TypeScript, Stream Video SDK, and Clerk. Unlike basic Zoom clones, Meetx features strict host admission control with a real-time knocking waiting room, an in-call live chatbox, and an admin-only share link mechanism. I architected the media layer using Stream's Selective Forwarding Unit (SFU) and optimized the React reconciliation tree with memoization to completely eliminate video flickering during live calls."*

### 1-Minute Pitch
> *"I built Meetx to solve real-world video conferencing challenges like unauthorized meeting access and client-side rendering bottlenecks. The application uses Clerk for authentication and Next.js App Router for server-rendered page shells. 
> For media streaming, instead of an unscalable peer-to-peer mesh, Meetx connects to Stream's global SFU edge network. I implemented a waiting room architecture where guests knock to join; the host receives instant WebSocket notifications with individual or batch admit/deny controls, secured by server actions that prevent role spoofing. 
> To enhance collaboration, I built an ephemeral in-call chat system over the call's signaling layer with unread counters and mobile drawers. Finally, I optimized the rendering pipeline by isolating audio observables from layout components, eliminating the track-tearing video blink common in React WebRTC applications."*

### 3-Minute Technical Architecture Pitch
> *"Meetx is a production-ready video conferencing system designed with a modern Serverless/BaaS architecture. The frontend is built on Next.js 14, React 18, and Tailwind CSS, while authentication is managed through Clerk JWTs. 
> 
> When designing the media layer, I evaluated P2P mesh versus an SFU. In a mesh topology, each participant uploads an $N-1$ stream, saturating uplink bandwidth around 4 to 5 users. By utilizing Stream Video's Selective Forwarding Unit (SFU), each client uploads exactly one video and audio track, and the SFU distributes downlinks adaptively.
> 
> A key engineering challenge I tackled was the admission control system. In typical open implementations, anyone with a URL enters immediately. In Meetx, non-admin participants are intercepted in a Waiting Room where they can test camera and microphone preview. Behind the scenes, a Next.js Server Action updates the call's custom metadata and dispatches an instant custom event. The host's client receives this via WebSockets, displaying a floating admission manager that lets them admit or deny guests individually or in bulk. All admission rights are verified on the server against Clerk session IDs, completely eliminating client-side tampering.
> 
> Another major problem was video flickering. In live calls, participant volume and speaking status emit continuous state changes. The original code declared the layout component inside the render function, causing React to treat it as a new component type on every render and destroying the underlying HTML5 video elements. I refactored the layout with `React.memo` and `useMemo`, decoupling audio level subscriptions from the video DOM tree. This ensured zero track tearing.
> 
> Lastly, I built an ephemeral in-call chat directly on Stream's real-time coordinator channel with optimistic local updates, mobile overlay drawers, and dynamic viewport handling (`100dvh`), resulting in a seamless Zoom-like experience across desktop and mobile."*

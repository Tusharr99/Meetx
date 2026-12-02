# 02. System Architecture & Diagrams — Meetx

---

## 1. High-Level Architectural Paradigm

Meetx follows a **Modern Serverless / BaaS (Backend-as-a-Service) Hybrid Architecture**. Rather than deploying a monolithic Node.js/Express server and maintaining dedicated WebRTC media servers (like Kurento, Janus, or mediasoup), Meetx leverages:
1. **Next.js 14 App Router**: Acts as the full-stack web host, combining React Server Components (RSC), Client Components, and secure Server Actions.
2. **Clerk Authentication Service**: Manages user registration, session management, OAuth handshakes, and cryptographic JWT tokens.
3. **Stream Video Edge SFU Network**: Provides real-time signaling over WebSockets and media routing via a globally distributed Selective Forwarding Unit (SFU).

---

## 2. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph ClientLayer["Client Layer (Browsers & Mobile)"]
        UserA["Host Client (Browser/Mobile)"]
        UserB["Participant Client (Browser/Mobile)"]
    end

    subgraph AppServer["Next.js 14 Server Runtime"]
        Middleware["Clerk Middleware (Route Guarding)"]
        ServerActions["Server Actions (stream.actions.ts)"]
        RSC["Server Components & Static Shells"]
    end

    subgraph ExternalServices["External Cloud & BaaS Services"]
        ClerkAuth["Clerk Identity Provider (Auth & JWTs)"]
        StreamCoordinator["Stream Coordinator (Signaling & Custom State)"]
        StreamSFU["Stream Global Edge SFUs (WebRTC Media Relays)"]
    end

    UserA <-->|"HTTPS / UI Navigation"| AppServer
    UserB <-->|"HTTPS / UI Navigation"| AppServer

    AppServer <-->|"Auth Verification"| ClerkAuth
    ServerActions <-->|"API Secret / Call Updates"| StreamCoordinator

    UserA <-->|"WebSocket Signaling & Custom Events"| StreamCoordinator
    UserB <-->|"WebSocket Signaling & Custom Events"| StreamCoordinator

    UserA <==|"SRTP WebRTC Tracks (Audio/Video/Screen)"==> StreamSFU
    UserB <==|"SRTP WebRTC Tracks (Audio/Video/Screen)"==> StreamSFU
```

### Explanation of Diagram 1
- **Client Layer**: Runs React 18 in modern web browsers or mobile browsers. Clients talk to Next.js for page assets and Server Actions.
- **Next.js App Server**: Validates requests through `middleware.ts`. Server Actions execute securely on the server using `STREAM_SECRET_KEY` and Clerk's `currentUser()`.
- **Clerk Identity Provider**: Issues and verifies cryptographic session tokens.
- **Stream Coordinator**: Handles WebSocket signaling (ICE candidate exchange, SDP offers/answers, custom event broadcasts like chat and knocking).
- **Stream SFU**: Ingests one media stream per participant and distributes downlinks to peers using WebRTC/SRTP.

---

## 3. Frontend Architecture

The frontend uses Next.js 14's **App Router** pattern with directory-based route groups:

```
app/
├── (auth)/                  --> Unauthenticated Auth Route Group
│   ├── sign-in/             --> Clerk Sign-In Page
│   └── sign-up/             --> Clerk Sign-Up Page
├── (root)/                  --> Authenticated Route Group wrapped in StreamVideoProvider
│   ├── (home)/              --> Dashboard Layout with Navbar & Sidebar
│   │   ├── page.tsx         --> Dashboard Home (Clock + Quick Actions)
│   │   ├── upcoming/        --> Upcoming meetings list
│   │   ├── previous/        --> Previous meetings history
│   │   ├── recordings/      --> Meeting recordings viewer
│   │   └── personal-room/   --> User's static personal meeting room
│   └── meeting/[id]/        --> Meeting Page (Waiting Room / Setup / Meeting Room)
├── error.tsx                --> Global Error Boundary
├── not-found.tsx            --> Custom 404 handler
└── layout.tsx               --> Root layout with ClerkProvider & Toaster
```

### State Management Strategy
Meetx avoids heavy global state stores like Redux or Zustand by using **Domain-Specific Scoped State**:
1. **User Identity State**: Managed by Clerk's `useUser()` hook and Context.
2. **Call Session & WebRTC State**: Managed by Stream's `StreamVideoClient` and `StreamCall` context providers (`useCallStateHooks`, `useCallCallingState`, `useCallCustomData`).
3. **In-Call Ephemeral State**: Encapsulated in isolated custom hooks like `useMeetingChat` and `useGetCallById`.
4. **Modal/Dialog State**: Standard localized React `useState` for modals (`ShareMeetingModal`, `MeetingModal`).

---

## 4. Backend Architecture & Server Actions

Meetx uses **Next.js 14 Server Actions** (`'use server'`) instead of traditional REST API route handlers (`/api/...`). 

### Why Server Actions?
- **Zero API Boilerplate**: Direct type-safe async function invocation from client components without writing `fetch('/api/...')` boilerplate.
- **Server-Side Security**: Runs strictly in a Node.js server environment with access to `process.env.STREAM_SECRET_KEY`.
- **Clerk Integration**: Seamlessly retrieves authenticated user sessions using `currentUser()`.

### Core Server Actions (`actions/stream.actions.ts`)
| Function | Purpose | Security Guarantee |
| :--- | :--- | :--- |
| `tokenProvider()` | Issues user JWT for Stream Video SDK | Validates authenticated user; sets 1-hour expiration |
| `requestToJoinMeeting(callId)` | Adds guest to call's `pendingRequests` | Strictly uses authenticated `user.id` |
| `checkAdmissionStatus(callId)` | Queries if user is approved/denied/pending | Prevents client bypass; checks call custom data |
| `admitUser(callId, targetUserId)` | Adds guest to `allowedUsers` whitelist | **Host Verification**: Only creator/admin can execute |
| `denyUser(callId, targetUserId)` | Adds guest to `deniedUsers` blacklist | **Host Verification**: Only creator/admin can execute |
| `admitAllUsers(callId)` | Admits all waiting guests in bulk | **Host Verification**: Only creator/admin can execute |
| `sendMeetingChatMessage(callId, message)` | Stores message & broadcasts to room | Sanitizes text; enforces server-verified `senderId` and `isHost` |

---

## 5. Database Architecture: BaaS & Metadata Persistence

Meetx does **not** maintain a traditional SQL database. Instead, it utilizes a **Dual BaaS Persistence Architecture**:

```mermaid
flowchart LR
    subgraph ClerkDatabase["Clerk Managed Identity Store"]
        Users["Users (ID, Email, Name, Image, OAuth)"]
        Sessions["Active Sessions & JWTs"]
    end

    subgraph StreamDatabase["Stream Coordinator Real-Time Store"]
        Calls["Calls (Call ID, Created By, Starts At, Ended At)"]
        CallMembers["Call Members & Roles"]
        CustomData["Call Custom Object (allowedUsers, pendingRequests, chatMessages)"]
        Recordings["Call Recordings (URLs, timestamps)"]
    end

    NextServer["Next.js Server Actions"] --> ClerkDatabase
    NextServer --> StreamDatabase
```

### The `Call.custom` Document Schema
Stream allows each call to store a custom JSON document. Meetx structures this document as follows:

```typescript
interface MeetingCustomData {
  description?: string;        // Meeting title / description
  adminId?: string;            // Clerk User ID of meeting owner
  allowedUsers?: string[];     // Array of admitted Clerk user IDs
  deniedUsers?: string[];      // Array of rejected Clerk user IDs
  pendingRequests?: Array<{    // Waiting room queue
    userId: string;
    name: string;
    image?: string;
    requestedAt: string;
  }>;
  chatMessages?: Array<{       // Temporary in-call chat buffer (last 100 messages)
    id: string;
    senderId: string;
    senderName: string;
    senderImage?: string;
    text: string;
    timestamp: string;
    isHost?: boolean;
  }>;
}
```

---

## 6. Sequence Diagram: Knocking & Host Admission Flow

This is the most critical workflow in Meetx:

```mermaid
sequenceDiagram
    autonumber
    actor Guest as Participant (Guest)
    participant NextClient as Participant Browser
    participant ServerAction as Next.js Server Action
    participant StreamCoord as Stream Coordinator (WebSocket)
    participant HostClient as Host Browser
    actor Host as Meeting Host (Admin)

    Guest->>NextClient: Navigates to /meeting/[id]
    NextClient->>ServerAction: requestToJoinMeeting(callId)
    ServerAction->>StreamCoord: Fetch Call details
    ServerAction->>ServerAction: Verify Guest is NOT Host & NOT in allowedUsers
    ServerAction->>StreamCoord: Update call.custom with new pendingRequest
    ServerAction->>StreamCoord: sendCustomEvent('join_request', user)
    NextClient-->>Guest: Render WaitingRoom ("Waiting for host...")
    
    StreamCoord-->>HostClient: Event 'join_request' pushed via WebSocket
    HostClient-->>Host: Display JoinRequestsManager banner ("X wants to join")

    Host->>HostClient: Clicks "Admit" button
    HostClient->>ServerAction: admitUser(callId, guestUserId)
    ServerAction->>ServerAction: Verify caller is meeting admin
    ServerAction->>StreamCoord: Move guest from pendingRequests to allowedUsers
    ServerAction->>StreamCoord: sendCustomEvent('join_approved', guestUserId)

    StreamCoord-->>NextClient: Event 'join_approved' pushed via WebSocket
    NextClient->>NextClient: setIsAdmitted(true)
    NextClient-->>Guest: Render MeetingSetup / MeetingRoom
    Guest->>NextClient: Clicks "Join Meeting"
    NextClient->>StreamCoord: call.join() (WebRTC connection established)
```

### Explanation of Diagram 4
1. The guest opens the link and the browser calls `requestToJoinMeeting`.
2. The server action determines the user is not yet admitted and registers them in `pendingRequests`.
3. The server broadcasts a `join_request` custom event across the Stream coordinator.
4. The host's client receives the event via active WebSocket and pops up the `JoinRequestsManager` notification banner.
5. The host clicks **Admit**. The server action verifies the host's identity and updates the whitelist.
6. The server fires `join_approved`. The guest's client receives this and automatically transitions the guest from `WaitingRoom` to the live meeting.

---

## 7. WebRTC Media Architecture (SFU vs Mesh)

```mermaid
graph TD
    subgraph MeshTopology["Mesh Topology (P2P) - NOT USED"]
        A((User 1)) <--> B((User 2))
        A <--> C((User 3))
        A <--> D((User 4))
        B <--> C
        B <--> D
        C <--> D
    end

    subgraph SFUTopology["SFU Topology (Stream) - USED IN MEETX"]
        U1((User 1)) -->|1 Upload Track| SFU["Stream SFU Server"]
        U2((User 2)) -->|1 Upload Track| SFU
        U3((User 3)) -->|1 Upload Track| SFU
        SFU -->|Downlinks| U1
        SFU -->|Downlinks| U2
        SFU -->|Downlinks| U3
    end
```

### Why SFU was Chosen
- In a **Mesh** network, each participant sends their video to every other participant. For $N$ participants, total upload connections = $N \times (N-1)$. A 5-person call requires 20 streams, crashing client bandwidth and mobile CPUs.
- In an **SFU (Selective Forwarding Unit)**, each participant uploads their stream **once** to Stream’s edge server. The SFU forwards copies to other peers, adapting quality (simulcast) based on each recipient's available bandwidth.

---

## 8. Error Handling & Reconnection Architecture

Meetx implements a multi-tier resilience model:
1. **Network Disconnects**: If a WebSocket drops momentarily, Stream Video SDK maintains an internal exponential backoff reconnection loop.
2. **Event Loss Fallback**: To safeguard against dropped WebSockets, `JoinRequestsManager` and `WaitingRoom` run a 3-second backup polling check against server actions.
3. **React Render Failures**: Handled gracefully by [`app/error.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/app/error.tsx) with a non-destructive retry mechanism.
4. **Invalid Routes**: Handled by [`app/not-found.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/app/not-found.tsx) with direct navigation back to `/`.

# 06. Database & APIs Deep Dive — Meetx

This document details the exact data storage structures, schemas, and API interfaces implemented in **Meetx**. In interviews, candidates often fail by claiming they used databases that don't exist in the codebase. This guide explains the actual **Serverless & BaaS Persistence Model** used.

---

## 1. Database Architecture: The BaaS Reality

Meetx does **not** run an independent SQL (PostgreSQL, MySQL) or NoSQL (MongoDB) database server. Instead, it uses a **Dual-BaaS Distributed Persistence Architecture**:

```mermaid
flowchart TD
    subgraph Client["Next.js Application"]
        Frontend["React Components"]
        ServerActions["Next.js Server Actions"]
    end

    subgraph ClerkDB["1. Clerk Identity Database"]
        AuthUser["User Profiles (id, email, username, image, oauth)"]
        Sessions["Session Tokens & Refresh Keys"]
    end

    subgraph StreamDB["2. Stream Coordinator Data Store"]
        Calls["Calls Collection (id, cid, created_by, starts_at, ended_at)"]
        Members["Call Memberships & Roles"]
        CustomMetadata["Call Custom Document (allowedUsers, pendingRequests, chatMessages)"]
        RecordingsTable["Recordings (url, start_time, end_time, filename)"]
    end

    Frontend -->|JWT Session Cookie| ClerkDB
    ServerActions -->|Session Introspection| ClerkDB
    Frontend -->|WebSocket Sync| StreamDB
    ServerActions -->|API Key & Secret Mutation| StreamDB
```

---

## 2. Data Schemas & Models

### Model 1: Clerk User Profile (Identity Store)
| Field | Type | Description | Primary / Foreign Key |
| :--- | :--- | :--- | :--- |
| `id` | `String` | Unique Clerk user identifier (e.g. `user_2t...`) | **Primary Key** |
| `username` | `String \| null` | User's chosen public username | Unique |
| `firstName` | `String \| null` | User's first name | Attribute |
| `lastName` | `String \| null` | User's last name | Attribute |
| `imageUrl` | `String` | CDN URL of user's profile image | Attribute |
| `emailAddresses` | `Array<Object>` | Verified email addresses | Attribute |

---

### Model 2: Stream Call Document (Real-Time Store)
| Field | Type | Description | Constraints |
| :--- | :--- | :--- | :--- |
| `id` | `String` | Unique meeting UUID | **Primary Key** |
| `type` | `String` | Call type (e.g., `'default'`) | Index |
| `cid` | `String` | Compound identifier (`default:<id>`) | Unique |
| `created_by` | `UserResponse` | Creator metadata (`id`, `name`, `image`) | **Foreign Key** (`created_by.id` -> Clerk `user.id`) |
| `starts_at` | `String (ISO)` | Scheduled start timestamp | Indexed for sorting |
| `ended_at` | `String (ISO) \| null` | Timestamp when host ended call | Nullable |
| `custom` | `Object` | Arbitrary custom JSON document | Described below |

---

### Model 3: `Call.custom` JSON Schema (Admission & Chat State)
Stored directly inside the Stream Call document, modified via `call.update()`:

```typescript
{
  "description": string,          // e.g. "Q3 Product Architecture Review"
  "adminId": string,              // Clerk user ID of meeting organizer (Foreign Key)
  "allowedUsers": string[],       // Array of admitted Clerk user IDs (Whitelist)
  "deniedUsers": string[],        // Array of rejected Clerk user IDs (Blacklist)
  "pendingRequests": [            // Knocking queue (Waiting room)
    {
      "userId": string,           // Clerk user ID (Foreign Key)
      "name": string,             // Full name or username
      "image": string,            // Avatar URL
      "requestedAt": string       // ISO Timestamp
    }
  ],
  "chatMessages": [               // Ephemeral in-call chat buffer (Last 100 messages)
    {
      "id": string,               // Message UUID (Primary Key)
      "senderId": string,         // Clerk user ID (Foreign Key)
      "senderName": string,       // Sender display name
      "senderImage": string,      // Avatar URL
      "text": string,             // Sanitized message content (Max 1000 chars)
      "timestamp": string,        // Formatted time string (e.g., "12:45 PM")
      "isHost": boolean           // Whether sender is call admin
    }
  ]
}
```

---

## 3. Database Queries & CRUD Operations

### 1. Create Call (Insert)
- **File**: `components/MeetingTypeList.tsx`
- **SDK Method**: `call.getOrCreate({ data: { starts_at, custom } })`
- **Operation**: Upserts a new Call document in Stream's database.

### 2. Read / Query Calls (Select with Filter & Sort)
- **File**: `hooks/useGetCalls.ts`
- **SDK Method**: `client.queryCalls({ filter_conditions, sort })`
- **Actual Code Query**:
  ```typescript
  const { calls } = await client.queryCalls({
    sort: [{ field: 'starts_at', direction: -1 }],
    filter_conditions: {
      starts_at: { $exists: true },
      $or: [
        { created_by_user_id: user.id },
        { members: { $in: [user.id] } },
      ],
    },
  });
  ```
- **Explanation**: Retrieves all calls where the user is either the creator (`created_by_user_id`) or an enrolled member, ordered descending by scheduled time.

### 3. In-Memory Subsetting (Derived Queries)
- **Upcoming Calls**: `startsAt && new Date(startsAt) > now`
- **Past Calls**: `(startsAt && new Date(startsAt) < now) || !!endedAt`
- **Recordings**: Calls mapping `meeting.queryRecordings()` to retrieve Amazon S3 / Stream replay URLs.

### 4. Update Call Custom Data (Patch)
- **File**: `actions/stream.actions.ts`
- **SDK Method**: `call.update({ custom: updatedCustom })`
- **Operation**: Atomic patch of `allowedUsers`, `pendingRequests`, or `chatMessages`.

### 5. Terminate Call (Soft/Hard Delete)
- **File**: `components/EndCallButton.tsx`
- **SDK Method**: `call.endCall()`
- **Operation**: Marks `ended_at = now()`, disconnects all peer WebRTC sessions, and triggers call tear-down.

---

## 4. Complete APIs & Server Actions Reference

Meetx uses **Next.js 14 Server Actions** as type-safe RPC (Remote Procedure Call) endpoints.

### API & Server Actions Table

| Action Name | Invocation Type | Auth Required? | Input Parameters | Return Value | Frontend Caller |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `tokenProvider` | Server Action (POST) | **Yes** (Clerk session) | *None* | `string` (JWT Token) | `StreamClientProvider.tsx` |
| `requestToJoinMeeting` | Server Action (POST) | **Yes** (Clerk session) | `callId: string` | `{ status: 'approved' \| 'denied' \| 'pending', isAdmin: boolean }` | `WaitingRoom.tsx` |
| `checkAdmissionStatus` | Server Action (POST) | **Yes** (Clerk session) | `callId: string` | `{ status: 'approved' \| 'denied' \| 'pending' \| 'not_requested', isAdmin: boolean }` | `WaitingRoom.tsx` |
| `admitUser` | Server Action (POST) | **Yes** (Host Only) | `callId: string, targetUserId: string` | `{ success: boolean }` | `JoinRequestsManager.tsx` |
| `denyUser` | Server Action (POST) | **Yes** (Host Only) | `callId: string, targetUserId: string` | `{ success: boolean }` | `JoinRequestsManager.tsx` |
| `admitAllUsers` | Server Action (POST) | **Yes** (Host Only) | `callId: string` | `{ success: boolean }` | `JoinRequestsManager.tsx` |
| `getPendingRequests` | Server Action (POST) | **Yes** (Clerk session) | `callId: string` | `JoinRequest[]` | `JoinRequestsManager.tsx` |
| `sendMeetingChatMessage` | Server Action (POST) | **Yes** (Clerk session) | `callId: string, message: LiveChatMessage` | `{ success: boolean }` | `useMeetingChat.ts` |
| `getMeetingChatMessages` | Server Action (POST) | **Yes** (Clerk session) | `callId: string` | `LiveChatMessage[]` | `useMeetingChat.ts` |

---

## 5. WebRTC Real-Time Signaling Events (WebSocket Protocol)

In addition to Server Actions, clients exchange bidirectional real-time events over the active call WebSocket connection:

| Event Name | Direction | Payload | Trigger / Purpose |
| :--- | :--- | :--- | :--- |
| `join_request` | Server $\rightarrow$ Clients | `{ user: JoinRequest }` | Dispatched when a guest knocks in the waiting room |
| `join_approved` | Server $\rightarrow$ Clients | `{ userId: string }` | Dispatched when host clicks **Admit** for a user |
| `join_denied` | Server $\rightarrow$ Clients | `{ userId: string }` | Dispatched when host clicks **Deny** for a user |
| `join_approved_all` | Server $\rightarrow$ Clients | `{ userIds: string[] }` | Dispatched when host clicks **Admit All** |
| `live_chat_message` | Client $\leftrightarrow$ Clients | `{ message: LiveChatMessage }` | Dispatched when any participant sends a chat message |
| `call.ended` | Server $\rightarrow$ Clients | `{ call_cid: string }` | Stream SDK event notifying peers that call was terminated |

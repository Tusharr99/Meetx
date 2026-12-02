# 05. Feature-by-Feature Implementation Walkthrough — Meetx

This document breaks down the concrete, code-verified implementation of every major feature in **Meetx**. For each feature, we examine the problem, relevant files, execution flow, code implementation, and network communication.

---

## Feature 1: Authentication & Protected Routing

### 1. What it does
Provides secure user signup, login, session persistence, and automatic redirection of unauthenticated visitors.

### 2. Relevant Files
- [`middleware.ts`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/middleware.ts)
- [`app/layout.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/app/layout.tsx)
- [`app/(auth)/sign-in/[[...sigin-in]]/page.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/app/(auth)/sign-in/[[...sigin-in]]/page.tsx)
- [`app/(auth)/sign-up/[[...sign-up]]/page.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/app/(auth)/sign-up/[[...sign-up]]/page.tsx)

### 3. Execution Flow
```
User navigates to /meeting/123
       │
       ▼
Next.js Edge Middleware (middleware.ts)
       │
       ├──► Has valid Clerk Session Cookie?
       │        ├──► YES: Request passes through to page component
       │        └──► NO:  Redirect to /sign-in?redirect_url=/meeting/123
       ▼
User completes Clerk login (Google OAuth or Email/Pass)
       │
       ▼
Clerk sets secure HTTP-only session cookie and redirects user to target meeting
```

### 4. Code Implementation
In `middleware.ts`:
```typescript
const protectedRoute = createRouteMatcher([
  '/',
  '/upcoming',
  '/meeting(.*)',
  '/previous',
  '/recordings',
  '/personal-room',
]);

export default clerkMiddleware((auth, req) => {
  if (protectedRoute(req)) auth().protect();
});
```

---

## Feature 2: Instant Meeting Creation & Share Link Generation

### 1. What it does
Allows an authenticated user to start an instant video call with one click, creates the call session on Stream's servers, and immediately displays a share link dialog before joining.

### 2. Relevant Files
- [`components/MeetingTypeList.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/MeetingTypeList.tsx)
- [`components/ShareMeetingModal.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/ShareMeetingModal.tsx)

### 3. Execution Flow
1. User clicks the **"New Meeting"** card on the dashboard.
2. A modal prompts: *"Start an Instant Meeting"*.
3. User clicks **"Start Meeting"**:
   - `crypto.randomUUID()` generates a unique meeting ID (e.g., `8d2f-4a3b-...`).
   - `client.call('default', id)` initializes the call object.
   - `call.getOrCreate()` posts to Stream's API, recording the creator as `adminId` and adding them to `allowedUsers`.
   - The UI displays [`ShareMeetingModal`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/ShareMeetingModal.tsx) displaying the direct invite link with **"Copy Link"**, **"Share via App"**, and **"Join Meeting Now"** buttons.

### 4. Code Implementation
In `components/MeetingTypeList.tsx`:
```typescript
const id = crypto.randomUUID();
const call = client.call('default', id);
if (!call) throw new Error('Failed to create meeting');

const startsAt = new Date(Date.now()).toISOString();
const description = 'Instant Meeting';

await call.getOrCreate({
  data: {
    starts_at: startsAt,
    custom: {
      description,
      adminId: user.id,
      allowedUsers: [user.id], // Admin is auto-admitted
      deniedUsers: [],
      pendingRequests: [],
    },
  },
});

setCallDetail(call);
setIsShareModalOpen(true);
```

---

## Feature 3: Host Admission Control (Waiting Room / Knocking)

### 1. What it does
Prevents unauthorized participants from directly entering a call. When a guest arrives, they enter a waiting room while a knocking notification appears on the host's screen. The host can admit or deny entry in real time.

### 2. Relevant Files
- [`app/(root)/meeting/[id]/page.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/app/(root)/meeting/[id]/page.tsx)
- [`components/WaitingRoom.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/WaitingRoom.tsx)
- [`components/JoinRequestsManager.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/JoinRequestsManager.tsx)
- [`actions/stream.actions.ts`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/actions/stream.actions.ts)

### 3. Execution Flow & Architecture
1. **Participant Arrival**:
   - Participant visits `/meeting/[id]`.
   - `page.tsx` checks if `user.id === call.state.createdBy.id` (Admin) or if `user.id` is inside `call.custom.allowedUsers`.
   - If not admitted, renders `<WaitingRoom call={call} onAdmitted={...} />`.
2. **Knocking Request**:
   - `WaitingRoom.tsx` executes the server action `requestToJoinMeeting(callId)`.
   - The server validates the user session via Clerk, appends the user to `custom.pendingRequests`, saves to Stream, and broadcasts a WebSocket event:
     ```typescript
     await call.sendCustomEvent({
       type: 'join_request',
       user: newRequest,
     });
     ```
3. **Host Notification & Decision**:
   - Inside `MeetingPage`, the host's active `<JoinRequestsManager call={call} />` listens to `call.on('custom')`.
   - Upon receiving `join_request`, a floating banner pops up showing the guest's name and photo with **Admit** and **Deny** buttons.
   - If the host clicks **Admit**:
     - Executes server action `admitUser(callId, guestUserId)`.
     - The server validates that caller is the meeting admin, removes the guest from `pendingRequests`, adds them to `allowedUsers`, and broadcasts `call.sendCustomEvent({ type: 'join_approved', userId })`.
4. **Instant Entry**:
   - The guest's `WaitingRoom` receives the `join_approved` event via WebSocket.
   - Invokes `onAdmitted()`, triggering an instant transition to `MeetingSetup` / `MeetingRoom` without requiring a page reload.

### 4. Code Implementation
In `actions/stream.actions.ts`:
```typescript
export const admitUser = async (callId: string, targetUserId: string) => {
  const user = await currentUser();
  if (!user) throw new Error('User is not authenticated');

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const createdById = callResponse.call.created_by?.id;
  const custom = (callResponse.call.custom || {}) as MeetingCustomData;
  const adminId = custom.adminId || createdById;

  // Strict Host Security Validation
  if (user.id !== adminId && user.id !== createdById) {
    throw new Error('Only the meeting admin can give permission to join');
  }

  const currentAllowed = custom.allowedUsers || (adminId ? [adminId] : []);
  const updatedAllowed = Array.from(new Set([...currentAllowed, targetUserId]));
  const updatedPending = (custom.pendingRequests || []).filter(
    (r) => r.userId !== targetUserId
  );

  await call.update({
    custom: { ...custom, adminId, allowedUsers: updatedAllowed, pendingRequests: updatedPending },
  });

  await call.sendCustomEvent({ type: 'join_approved', userId: targetUserId });
  return { success: true };
};
```

---

## Feature 4: Admin-Only Link Sharing

### 1. What it does
Guarantees that only the meeting organizer possesses the interface and permissions to distribute the meeting invitation link.

### 2. Relevant Files
- [`components/MeetingRoom.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/MeetingRoom.tsx)
- [`components/MeetingCard.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/MeetingCard.tsx)
- [`components/CallList.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/CallList.tsx)

### 3. Execution Flow
- Inside `MeetingRoom`: Evaluates `isMeetingOwner = user.id === call.state.createdBy.id`.
- The "Share" button in the bottom control bar is conditionally rendered **only** when `isMeetingOwner === true`.
- In dashboard meeting lists (`CallList.tsx`), each call card compares `meeting.state.createdBy.id === user.id`. The "Copy Link" button is suppressed for non-owners.

---

## Feature 5: In-Meeting Live Ephemeral Chatbox

### 1. What it does
Provides real-time text messaging between call participants during an active call session, complete with host badges, unread notification counters, and temporary session storage.

### 2. Relevant Files
- [`components/MeetingChat.tsx`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/components/MeetingChat.tsx)
- [`hooks/useMeetingChat.ts`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/hooks/useMeetingChat.ts)
- [`actions/stream.actions.ts`](file:///c:/Users/ASUS/Desktop/projects/github%20project/Meetx/actions/stream.actions.ts)

### 3. Dual-Channel Message Flow
```
User types message & presses Enter
       │
       ▼
useMeetingChat.ts
       │
       ├──► 1. Optimistic Update: Appends to local messages state immediately
       │
       ├──► 2. Signaling Push: call.sendCustomEvent({ type: 'live_chat_message', message })
       │       └──► Broadcasted via Stream WebSocket to all connected peers in 0ms
       │
       └──► 3. Server Action Sync: sendMeetingChatMessage(callId, message)
               └──► Sanitizes text, stamps verified sender ID, buffers in call.custom
```

### 4. Code Implementation
In `hooks/useMeetingChat.ts`:
```typescript
const sendMessage = useCallback(
  async (text: string) => {
    if (!call?.id || !user?.id || !text.trim()) return;

    const isHost = Boolean(call.state.createdBy && call.state.createdBy.id === user.id);
    const newMsg: LiveChatMessage = {
      id: crypto.randomUUID(),
      senderId: user.id,
      senderName: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || 'Participant',
      senderImage: user.imageUrl || '',
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isHost,
    };

    setMessages((prev) => [...prev, newMsg]);

    try {
      await call.sendCustomEvent({ type: 'live_chat_message', message: newMsg });
    } catch (err) {
      console.warn('sendCustomEvent fallback triggered:', err);
    }

    await sendMeetingChatMessage(call.id, newMsg);
  },
  [call, user]
);
```

---

## Feature 6: Zero-Flicker Layout Switching & Optimization

### 1. The Problem
In standard Stream implementations, `CallLayout` was declared as an inline arrow component inside `MeetingRoom`. Every time any participant spoke (triggering audio level updates), `MeetingRoom` re-rendered. React saw a new function reference for `<CallLayout />`, unmounted the previous layout, destroyed all HTML5 `<video>` tags, and re-bound WebRTC streams—causing an annoying, continuous black blink.

### 2. The Solution
1. **Memoized Element Instance**:
   ```typescript
   const layoutComponent = useMemo(() => {
     switch (layout) {
       case 'grid': return <PaginatedGridLayout />;
       case 'speaker-right': return <SpeakerLayout participantsBarPosition="left" />;
       default: return <SpeakerLayout participantsBarPosition="right" />;
     }
   }, [layout]);
   ```
2. **Decoupled Admin Check**: Replaced `useLocalParticipant()` with static Clerk `user.id === call.state.createdBy.id`. This prevents `MeetingRoom` from re-rendering on microphone volume fluctuations.
3. **Component Memoization**: Wrapped the entire exported component in `React.memo(MeetingRoom)`.

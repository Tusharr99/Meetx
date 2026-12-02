# 03. Comprehensive Codebase Walkthrough — Meetx

This document provides a line-by-line, directory-by-directory technical walkthrough of the Meetx codebase. Every file's purpose, design, responsibilities, and connections to the rest of the application are explained in clear, simple English.

---

## 1. Directory Tree Overview

```
Meetx/
├── actions/
│   └── stream.actions.ts             # Next.js Server Actions (Auth tokens, Admission, In-call Chat)
├── app/
│   ├── (auth)/                       # Authentication Route Group (Clerk SignIn/SignUp)
│   ├── (root)/                       # Protected Application Route Group
│   │   ├── (home)/                   # Dashboard views (Home, Upcoming, Previous, Recordings, Personal)
│   │   └── meeting/[id]/             # Meeting room page (Waiting room -> Setup -> Call room)
│   ├── error.tsx                     # Global Next.js Error Boundary
│   ├── not-found.tsx                 # Custom 404 page
│   ├── globals.css                   # Global styles, animations, Stream CSS overrides
│   └── layout.tsx                    # Root Layout (ClerkProvider, Inter font, Toaster)
├── components/
│   ├── ui/                           # Radix UI + Tailwind design primitives (Button, Dialog, Input, etc.)
│   ├── Alert.tsx                     # Generic feedback & permission card
│   ├── CallList.tsx                  # Queries & maps calls (Upcoming, Previous, Recordings)
│   ├── EndCallButton.tsx             # Host-only button to terminate meeting for everyone
│   ├── HomeCard.tsx                  # Interactive action cards on home dashboard
│   ├── JoinRequestsManager.tsx       # Real-time knocking manager for the meeting host
│   ├── Loader.tsx                    # Animated loading spinner
│   ├── MeetingCard.tsx               # Reusable card component for call history/recordings
│   ├── MeetingChat.tsx               # In-call ephemeral chatbox side-drawer / overlay
│   ├── MeetingModal.tsx              # Generic modal wrapper for scheduling / joining
│   ├── MeetingRoom.tsx               # Main active call view (Video layouts, control bar)
│   ├── MeetingSetup.tsx              # Pre-call hardware preview (Mic/Cam toggle, Device settings)
│   ├── MeetingTypeList.tsx           # Dashboard action triggers (Instant, Schedule, Join)
│   ├── MobileNav.tsx                 # Mobile slide-out sheet navigation drawer
│   ├── Navbar.tsx                    # Fixed top navigation header
│   ├── ShareMeetingModal.tsx         # Host-only dialog to copy/share meeting invite link
│   ├── Sidebar.tsx                   # Desktop left navigation bar
│   └── WaitingRoom.tsx               # Guest waiting room before host approval
├── constants/
│   └── index.ts                      # Navigation links and attendee avatar constants
├── hooks/
│   ├── useGetCallById.ts             # Loads a specific Stream Call instance by ID
│   ├── useGetCalls.ts                # Queries past, upcoming, and recorded calls
│   └── useMeetingChat.ts             # Real-time WebSocket live chat management hook
├── lib/
│   └── utils.ts                      # Tailwind class merging utility (clsx + twMerge)
├── providers/
│   └── StreamClientProvider.tsx      # StreamVideoClient instantiation & Context provider
├── middleware.ts                     # Clerk route protection & auth enforcement
├── next.config.mjs                   # Next.js configuration & image remotePatterns
└── tailwind.config.ts                # Tailwind CSS custom themes, colors, and animations
```

---

## 2. Root Configuration & Middleware

### `middleware.ts` — Route Security Gatekeeper
- **Purpose**: Intercepts every incoming HTTP request and enforces user authentication before rendering protected pages.
- **How it works**:
  ```typescript
  import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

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
- **Line-by-Line Breakdown**:
  - `createRouteMatcher([...])`: Defines an array of route patterns that require authentication. Notice `'/meeting(.*)'` captures any meeting URL (e.g., `/meeting/abc-123`).
  - `auth().protect()`: If an unauthenticated user attempts to access any route in the matcher, Clerk immediately redirects them to `/sign-in`.
  - `matcher: ['/((?!.+\\.[\\w]+$|_next).*)', '/', '/(api|trpc)(.*)']`: Ensures static assets (images, CSS, JS chunks) bypass auth middleware for fast delivery.

---

### `providers/StreamClientProvider.tsx` — Stream SDK Initializer
- **Purpose**: Creates and provides a persistent, authenticated `StreamVideoClient` instance to the entire app.
- **Key Code**:
  ```typescript
  const StreamVideoProvider = ({ children }: { children: ReactNode }) => {
    const [videoClient, setVideoClient] = useState<StreamVideoClient>();
    const { user, isLoaded } = useUser();

    useEffect(() => {
      if (!isLoaded || !user) return;
      if (!API_KEY) throw new Error('Stream API key is missing');

      const client = new StreamVideoClient({
        apiKey: API_KEY,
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
    }, [isLoaded, user?.id]);

    if (!videoClient) return <Loader />;

    return <StreamVideo client={videoClient}>{children}</StreamVideo>;
  };
  ```
- **Crucial Engineering Detail**:
  - Notice the dependency array: `[isLoaded, user?.id]`. 
  - In earlier iterations, depending on the entire `user` object caused the client to re-initialize whenever Clerk synced tokens in the background, which severed WebRTC streams. Relying strictly on `user?.id` ensures the client is instantiated **exactly once** per session.
  - The cleanup function `client.disconnectUser()` prevents zombie WebSocket connections when logging out.

---

## 3. Server Actions (`actions/stream.actions.ts`)

This file is the backend brain of Meetx. It runs strictly on the Node.js server (`'use server'`).

### 1. `tokenProvider()`
- **Purpose**: Creates an encrypted JWT allowing the user's browser to authenticate with Stream's coordinator API.
- **Code**:
  ```typescript
  export const tokenProvider = async () => {
    const user = await currentUser();
    if (!user) throw new Error('User is not authenticated');
    
    const streamClient = new StreamClient(STREAM_API_KEY, STREAM_API_SECRET);
    const expirationTime = Math.floor(Date.now() / 1000) + 3600; // 1 hour
    const issuedAt = Math.floor(Date.now() / 1000) - 60;

    return streamClient.createToken(user.id, expirationTime, issuedAt);
  };
  ```
- **Security Check**: `STREAM_SECRET_KEY` is never exposed to the client. The browser only receives the signed token valid for 60 minutes.

### 2. `requestToJoinMeeting(callId)`
- **Purpose**: Invoked when a non-admin participant opens `/meeting/[id]`.
- **Logic**:
  1. Retrieves call details via `streamClient.video.call('default', callId).get()`.
  2. Inspects `custom.allowedUsers` and `custom.adminId`.
  3. If user is the host or already in `allowedUsers`, returns `{ status: 'approved' }`.
  4. If user is in `deniedUsers`, returns `{ status: 'denied' }`.
  5. Otherwise, adds user's info to `pendingRequests` array, persists it via `call.update()`, and sends an immediate custom event `call.sendCustomEvent({ type: 'join_request', user: newRequest })`.

### 3. `admitUser(callId, targetUserId)` & `denyUser(callId, targetUserId)`
- **Purpose**: Gives the meeting admin exclusive authority to admit or reject guests.
- **Security Guard**:
  ```typescript
  if (user.id !== adminId && user.id !== createdById) {
    throw new Error('Only the meeting admin can give permission to join');
  }
  ```
  Even if someone sends a curl request to this server action, it checks Clerk's verified `currentUser().id`. If the caller is not the call creator, it immediately throws an unauthorized error.

### 4. `sendMeetingChatMessage(callId, message)`
- **Purpose**: Receives live chat messages, sanitizes them, and records them in the active call session's custom data buffer.
- **Sanitization & Anti-Spoofing**:
  ```typescript
  const sanitizedText = (message.text || '').trim().slice(0, 1000); // Caps payload size
  const isHost = user.id === adminId || user.id === createdById;    // Overrides client claims

  const validatedMessage: LiveChatMessage = {
    id: message.id || crypto.randomUUID(),
    senderId: user.id,                                              // Server-verified identity
    senderName: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || 'Participant',
    senderImage: user.imageUrl || '',
    text: sanitizedText,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    isHost,
  };
  ```

---

## 4. Meeting Page & Lifecyle (`app/(root)/meeting/[id]/page.tsx`)

This page orchestrates the entire participant lifecycle:

```typescript
const MeetingPage = () => {
  const { id } = useParams();
  const { isLoaded, user } = useUser();
  const { call, isCallLoading } = useGetCallById(id);
  const [isSetupComplete, setIsSetupComplete] = useState(false);

  const isAdmin = Boolean(
    user?.id && call &&
    (call.state?.createdBy?.id === user.id || (call.state?.custom as any)?.adminId === user.id)
  );

  const isUserAllowed = Boolean(
    isAdmin ||
    (user?.id && call && Array.isArray((call.state?.custom as any)?.allowedUsers) &&
     (call.state.custom as any).allowedUsers.includes(user.id))
  );

  const [isAdmitted, setIsAdmitted] = useState(isUserAllowed);
  ...
```

### Component State Machine
The page acts as a deterministic state machine:

```
[User Arrives]
       │
       ▼
Is Call Loading or User Not Loaded?  ───► Render <Loader />
       │
       ▼
Does Call Exist? ─────────────────────► No ───► Render "Call Not Found"
       │
       ▼
Is User Denied? ──────────────────────► Yes ──► Render <Alert title="Permission Denied" />
       │
       ▼
Is User Admitted (or Admin)?
       │
       ├──► NO  ──► Render <WaitingRoom onAdmitted={() => setIsAdmitted(true)} />
       │
       └──► YES ──► Is Setup Complete?
                         │
                         ├──► NO  ──► Render <MeetingSetup setIsSetupComplete={true} />
                         └──► YES ──► Render <MeetingRoom />
```

---

## 5. Key UI & Functional Components

### `MeetingRoom.tsx` — The Live Call Container
- **Layout Memoization**:
  ```typescript
  const layoutComponent = useMemo(() => {
    switch (layout) {
      case 'grid': return <PaginatedGridLayout />;
      case 'speaker-right': return <SpeakerLayout participantsBarPosition="left" />;
      default: return <SpeakerLayout participantsBarPosition="right" />;
    }
  }, [layout]);
  ```
  `layoutComponent` is memoized against `layout`. When audio indicators or participant lists change, React reconciles without remounting the video grid.
- **Admin-Gated Share Button**:
  ```typescript
  {isMeetingOwner && (
    <button onClick={() => setIsShareModalOpen(true)} title="Share Meeting Link">
      <Share2 size={18} />
      <span>Share</span>
    </button>
  )}
  ```
  Guaranteed: non-admin attendees never see or interact with the share link trigger.

### `MeetingChat.tsx` & `useMeetingChat.ts` — In-Call Live Messaging
- **Dual Delivery Strategy**:
  1. Client sends message via `call.sendCustomEvent({ type: 'live_chat_message', message })` for 0ms WebSocket push to peers.
  2. Concurrently calls `sendMeetingChatMessage(call.id, message)` to store it in the active session buffer.
- **Unread Badge & Sounding**:
  `useMeetingChat` listens to `call.on('custom')`. If the incoming message belongs to another user and `isChatOpen === false`, it increments `unreadCount` and displays a toast preview.

### `JoinRequestsManager.tsx` — Host Admission HUD
- Renders only when `isMeetingOwner === true` and `pendingRequests.length > 0`.
- Floats at the top center of the host's viewport with glassmorphic styling.
- Features single-request action buttons (**Admit** / **Deny**) or a multi-user expandable list with **Admit All**.
- Background polling compares request IDs with shallow equality to avoid superfluous re-renders when the queue is unchanged.

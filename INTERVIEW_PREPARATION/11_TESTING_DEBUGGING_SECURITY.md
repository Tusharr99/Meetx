# 11. Testing, Debugging, and Security Audit

This document provides an exhaustive technical analysis of **Meetx**'s testing posture, debugging methodologies, real-time performance profiling, and enterprise security safeguards. It details what is currently implemented, identifies areas for test coverage expansion, and outlines actionable test suites.

---

## Part 1: Security Audit & Protection Mechanisms

### 1. Authentication & Authorization Architecture
Meetx enforces security across three distinct perimeter boundaries:

```
[Browser Client] 
      │  (1) Route Protection: Clerk Edge Middleware
      ▼
[Next.js App Router]
      │  (2) Server Action Authorization: currentUser() + Master Secret
      ▼
[Stream Video SFU]
      │  (3) Room Access Gating: custom.allowedUsers & Host Approval
      ▼
[Encrypted WebRTC Media] (DTLS-SRTP AES-128-CM)
```

#### A. Route Protection (`middleware.ts`)
- Implemented using Clerk's `clerkMiddleware()`.
- Unauthenticated users attempting to access protected routes (`/`, `/upcoming`, `/previous`, `/recordings`, `/personal-room`, `/meeting/*`) are intercepted at the edge and redirected to `/sign-in`.
- Public routes (`/sign-in(.*)`, `/sign-up(.*)`) are explicitly whitelisted.

#### B. Server-Side Privilege Separation (`actions/stream.actions.ts`)
- **Master Secret Isolation**: `STREAM_SECRET_KEY` is never prefixed with `NEXT_PUBLIC_`. It is strictly confined to server-side execution.
- **Host Impersonation Prevention**: In `admitUser()`, the server explicitly verifies that the requester's authenticated Clerk ID matches `call.created_by.id`. A non-host cannot admit participants even if they invoke the action with a valid meeting ID.
- **Clock Drift Safety**: Tokens backdate their `issued` claim by 60 seconds to prevent rejection due to NTP server discrepancies.

#### C. Meeting ID Unpredictability
- Instant calls generate IDs using `crypto.randomUUID()`.
- Version 4 UUIDs provide 122 bits of cryptographic entropy, preventing brute-force enumeration attacks (unlike sequential integer IDs such as `/meeting/1042`).

#### D. XSS & Injection Prevention
- **Zero `dangerouslySetInnerHTML`**: All user inputs in the in-call chat (`MeetingChat.tsx`) are rendered as raw text nodes within React JSX, ensuring automatic HTML entity encoding by React's rendering engine.
- **Sanitization**: Chat messages are trimmed and validated on both client and server before broadcast.

#### E. CSRF Defense
- Next.js Server Actions automatically validate the `Origin` header against the `Host` header for all incoming POST requests, preventing cross-origin invocation from malicious websites.
- Clerk session cookies are protected with `SameSite=Lax` and `HttpOnly` flags.

---

## Part 2: Current Testing Status & Recommendations

### 1. Current Test Posture
- **TypeScript Strict Mode**: The codebase runs on TypeScript with strict type checking enabled (`tsconfig.json`).
- **Static Linting**: Configured with ESLint and `eslint-config-next`.
- **Automated Tests**: Currently, there are no automated unit tests (`*.test.ts`) or End-to-End (E2E) suites in the repository. Testing has been conducted via manual QA.

### 2. Recommended Testing Strategy for Production
To bring Meetx to enterprise production readiness, three testing tiers should be introduced:

```
                  ┌────────────────────────┐
                  │  End-to-End (E2E) Tests│  (Playwright: 2 Synthetic Peers)
                  ├────────────────────────┤
                  │    Integration Tests   │  (React Testing Library + Hooks)
                  ├────────────────────────┤
                  │       Unit Tests       │  (Jest / Vitest: Server Actions)
                  └────────────────────────┘
```

---

### 3. Concrete Test Suite Implementations

#### A. Unit Test Suite: `actions/stream.actions.test.ts`
Tests token generation, clock skew handling, and host admission authorization.

```typescript
// __tests__/stream.actions.test.ts
import { tokenProvider, admitUser } from '@/actions/stream.actions';
import { currentUser } from '@clerk/nextjs/server';

jest.mock('@clerk/nextjs/server', () => ({
  currentUser: jest.fn(),
}));

jest.mock('@stream-io/node-sdk', () => {
  return {
    StreamClient: jest.fn().mockImplementation(() => ({
      generateUserToken: jest.fn().mockReturnValue('mocked-jwt-token'),
      video: {
        call: jest.fn().mockReturnValue({
          get: jest.fn().mockResolvedValue({
            call: {
              created_by: { id: 'host-user-123' },
              custom: { allowedUsers: [], pendingRequests: [{ userId: 'guest-456' }] },
            },
          }),
          update: jest.fn().mockResolvedValue({}),
        }),
      },
    })),
  };
});

describe('Stream Server Actions', () => {
  afterEach(() => jest.clearAllMocks());

  test('tokenProvider throws error if user is unauthenticated', async () => {
    (currentUser as jest.Mock).mockResolvedValue(null);
    await expect(tokenProvider()).rejects.toThrow('User is not authenticated');
  });

  test('tokenProvider returns token for valid user', async () => {
    (currentUser as jest.Mock).mockResolvedValue({ id: 'user_abc' });
    const token = await tokenProvider();
    expect(token).toBe('mocked-jwt-token');
  });

  test('admitUser throws error if caller is not the meeting host', async () => {
    (currentUser as jest.Mock).mockResolvedValue({ id: 'imposter-user-999' });
    await expect(
      admitUser({
        meetingId: 'meet-123',
        admittedUserId: 'guest-456',
        decision: 'admit',
      })
    ).rejects.toThrow('Only the meeting host can admit participants');
  });
});
```

#### B. Hook Integration Test: `useMeetingChat.test.ts`
Tests optimistic state updates and WebSocket message deduplication.

```typescript
// __tests__/useMeetingChat.test.ts
import { renderHook, act } from '@testing-library/react';
import { useMeetingChat } from '@/hooks/useMeetingChat';

const mockCall: any = {
  id: 'call-1',
  state: { custom: { chatMessages: [] } },
  on: jest.fn().mockReturnValue(() => {}),
  sendCustomEvent: jest.fn().mockResolvedValue({}),
};

jest.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: { id: 'user-1', fullName: 'Alice' } }),
}));

jest.mock('@/actions/stream.actions', () => ({
  sendMeetingChatMessage: jest.fn().mockResolvedValue({ success: true }),
}));

describe('useMeetingChat Hook', () => {
  test('optimistically appends sent message to state', async () => {
    const { result } = renderHook(() => useMeetingChat(mockCall));

    await act(async () => {
      await result.current.sendMessage('Hello everyone!');
    });

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0].text).toBe('Hello everyone!');
    expect(mockCall.sendCustomEvent).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Hello everyone!' })
    );
  });
});
```

#### C. E2E Dual-Browser Test: `e2e/meeting-flow.spec.ts` (Playwright)
Simulates Host creating a meeting and Guest knocking in the waiting room.

```typescript
// e2e/meeting-flow.spec.ts
import { test, expect, chromium } from '@playwright/test';

test('Host admits knocking participant in waiting room', async () => {
  // Launch two isolated browser contexts with synthetic media devices
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });

  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();

  const hostPage = await hostContext.newPage();
  const guestPage = await guestContext.newPage();

  // 1. Host logs in and creates meeting
  await hostPage.goto('http://localhost:3000');
  // ... perform Clerk login ...
  await hostPage.click('text="New Meeting"');
  await hostPage.click('text="Start Meeting"');
  const meetingUrl = hostPage.url();

  // 2. Guest opens meeting URL
  await guestPage.goto(meetingUrl);
  // ... perform Clerk login as Guest ...
  await expect(guestPage.locator('text="Knock to Join"')).toBeVisible();
  await guestPage.click('text="Knock to Join"');

  // 3. Host sees badge and clicks admit
  await expect(hostPage.locator('text="Join Requests"')).toBeVisible();
  await hostPage.click('text="Join Requests"');
  await hostPage.click('text="Admit"');

  // 4. Assert guest transitions into active MeetingRoom
  await expect(guestPage.locator('video')).toBeVisible({ timeout: 10000 });
  await browser.close();
});
```

---

## Part 3: Debugging & Performance Profiling Guide

### 1. WebRTC Diagnostic Pipeline
When troubleshooting audio/video issues in production, use this diagnostic hierarchy:

```
[Level 1: UI State]
  └─ Inspect call.state.callingState (JOINING, JOINED, RECONNECTING, OFFLINE)
[Level 2: Hardware Permissions]
  └─ Inspect navigator.mediaDevices.enumerateDevices() & track.readyState
[Level 3: WebSockets & Signaling]
  └─ Inspect Network Tab -> Filter WS -> Frame payload (SDP offer/answer)
[Level 4: Media Engine & ICE]
  └─ Open chrome://webrtc-internals -> Outbound/Inbound RTP streams
```

### 2. Essential Metrics in `chrome://webrtc-internals`
- **`packetsLost`**: If packets lost > 2-3%, participants will experience robotic voice or frozen video frames. Indicates network congestion or UDP firewall throttling.
- **`jitter`**: Variance in packet transit time. Values > 30ms trigger jitter buffer expansion, introducing audio delay.
- **`roundTripTime` (RTT)**: Time taken for an RTCP packet to travel to the SFU and back. Values < 150ms are optimal for conversational real-time communication.
- **`availableOutgoingBitrate`**: Google Congestion Control estimate of client uplink capacity. If this collapses below 300 kbps, the SDK throttles resolution down to thumbnail tier.

### 3. Memory Profiling & DOM Leak Detection
In React WebRTC applications, failing to unmount `<video>` elements causes GPU memory retention:
1. Open Chrome DevTools $\to$ **Memory** tab.
2. Join a meeting, toggle layout between Grid and Speaker 10 times, then leave the call.
3. Take a **Heap Snapshot** and search for `HTMLVideoElement`.
4. If detached DOM nodes exist (`Detached HTMLVideoElement`), verify that `layoutComponent` is memoized and that the Stream Video client's `disconnectUser()` was invoked.

---

## Testing & Security Checklist for Interview

| Capability | Current Codebase Status | Recommended Enterprise Next Step |
| :--- | :--- | :--- |
| **Authentication Gate** | ✅ Clerk Edge Middleware active | Add automated session expiry redirect test |
| **Host Authorization** | ✅ Verified in Server Action logic | Add unit tests with mock Clerk session |
| **XSS Protection** | ✅ React JSX auto-escaping | Implement Content Security Policy (CSP) headers |
| **CSRF Protection** | ✅ Next.js Origin/Host header checks | Enforce SameSite=Strict cookies |
| **Unit Tests** | ⚠️ Not yet committed in repository | Add Jest suite for `actions/stream.actions.ts` |
| **E2E Tests** | ⚠️ Manual QA currently | Add Playwright fake-media test suite |
| **Performance Profiling**| ✅ `useMemo` layout stabilization | Add automated Lighthouse CI performance checks |

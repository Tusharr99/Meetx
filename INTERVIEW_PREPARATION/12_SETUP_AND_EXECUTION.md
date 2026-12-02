# 12. Setup, Execution, and Troubleshooting Guide

This guide provides step-by-step instructions to clone, configure, run, build, and debug **Meetx** on a local development machine or production deployment.

---

## 1. System Prerequisites

Before starting, ensure your local development environment meets the following specifications:

| Requirement | Supported Version | Verification Command |
| :--- | :--- | :--- |
| **Node.js** | `v18.17.0` or higher (`v20.x` recommended) | `node -v` |
| **npm** / **pnpm** / **yarn** | `npm v9+` or `pnpm v8+` | `npm -v` |
| **Git** | `v2.30+` | `git --version` |
| **Modern Browser** | Chrome 110+, Edge 110+, Firefox 110+, Safari 16+ | WebRTC & MediaDevices support required |
| **Hardware** | Working webcam & microphone (or virtual media emulator) | Required for video testing |

---

## 2. External Service Account Setup

Meetx relies on two cloud services. You must create free developer accounts for both:

### A. Clerk Authentication
1. Go to [Clerk Dashboard](https://dashboard.clerk.com) and sign in.
2. Click **Create Application**.
3. Name it `Meetx` and select standard authentication options (Email, Google, GitHub).
4. Navigate to **API Keys** in the sidebar.
5. Copy:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (starts with `pk_test_...`)
   - `CLERK_SECRET_KEY` (starts with `sk_test_...`)

### B. Stream Video
1. Go to [GetStream.io](https://getstream.io/) and create an account.
2. In the dashboard, click **Create App** and choose **Video**.
3. Navigate to your app dashboard.
4. Copy:
   - **Key**: `NEXT_PUBLIC_STREAM_API_KEY`
   - **Secret**: `STREAM_SECRET_KEY`

---

## 3. Installation & Configuration

### Step 1: Clone the Repository
```bash
git clone https://github.com/your-username/meetx.git
cd meetx
```

### Step 2: Install Dependencies
```bash
npm install
# or if using pnpm
pnpm install
```

### Step 3: Configure Environment Variables
Create a file named `.env.local` in the project root:

```env
# Clerk Authentication Configuration
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_YOUR_CLERK_PUBLISHABLE_KEY
CLERK_SECRET_KEY=sk_test_YOUR_CLERK_SECRET_KEY

# Clerk Routing URLs
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up

# Stream Video Configuration
NEXT_PUBLIC_STREAM_API_KEY=YOUR_STREAM_API_KEY
STREAM_SECRET_KEY=YOUR_STREAM_SECRET_KEY

# Public URL (for meeting share links)
NEXT_PUBLIC_BASE_URL=http://localhost:3000
```

> **Security Rule**: Never commit `.env.local` to Git. Ensure `.gitignore` includes `.env*`.

---

## 4. Running the Development Server

Start the local development server:

```bash
npm run dev
```

Open your browser and navigate to:
```
http://localhost:3000
```

The application will automatically redirect unauthenticated traffic to `/sign-in`. Once authenticated via Clerk, the main dashboard will be accessible.

---

## 5. Production Build & Linting

### Type Checking
To verify that all TypeScript types, interfaces, and component props are strictly valid without emitting JS files:
```bash
npx tsc --noEmit
```

### Linting
To check code formatting and Next.js best practice rules:
```bash
npm run lint
```

### Production Build
To create an optimized production build:
```bash
npm run build
```

To run the production build locally:
```bash
npm start
```

---

## 6. Common Errors & Troubleshooting

### Issue 1: "User is not authenticated" when entering a meeting room
- **Symptom**: Red error toast: `User is not authenticated` or `No API key`.
- **Cause**: Clerk session has not loaded yet or `STREAM_SECRET_KEY` is missing from `.env.local`.
- **Fix**:
  1. Verify `.env.local` contains all four keys: Clerk Publishable/Secret and Stream Key/Secret.
  2. Restart the Next.js development server (`Ctrl+C` then `npm run dev`) so Node.js reloads the environment variables.

### Issue 2: Camera or Microphone Not Found in Browser
- **Symptom**: Browser displays `NotFoundError: Requested device not found` or black video tile.
- **Cause**: Browser blocked media device access or no physical webcam is connected.
- **Fix**:
  1. In Chrome, click the **Padlock / Tune icon** in the URL address bar.
  2. Ensure **Camera** and **Microphone** permissions are set to **Allow**.
  3. If testing on a desktop without a webcam, use Chrome's fake media flags:
     ```bash
     chrome.exe --use-fake-ui-for-media-stream --use-fake-device-for-media-stream
     ```

### Issue 3: Next.js Build Fails with Google Fonts / Network Sandbox Error
- **Symptom**: `Failed to fetch font file from Google Fonts` during `next build`.
- **Cause**: Next.js attempts to download `Inter` font at build time. If building in an offline or sandboxed environment without internet access, font download fails.
- **Fix**: Ensure internet connectivity during build or configure fallback local font definitions in `app/layout.tsx`.

### Issue 4: Port 3000 Already in Use
- **Symptom**: `Error: listen EADDRINUSE: address already in use :::3000`.
- **Cause**: Another Node.js or Next.js process is occupying port 3000.
- **Fix**:
  - Run Next.js on an alternate port:
    ```bash
    npm run dev -- -p 3001
    ```
  - Or terminate the existing process:
    - **Windows (PowerShell)**:
      ```powershell
      Get-Process -Id (Get-NetTCPConnection -LocalPort 3000).OwningProcess | Stop-Process -Force
      ```
    - **macOS / Linux**:
      ```bash
      kill -9 $(lsof -ti:3000)
      ```

### Issue 5: Participant Video Flickers on Speaking
- **Symptom**: Video tile flickers black every time an audio spike occurs.
- **Cause**: Layout component defined inside render loop instead of being memoized.
- **Fix**: Ensure `components/MeetingRoom.tsx` uses `useMemo` for `layoutComponent` and is wrapped in `React.memo` (already verified in current codebase).

---

## 7. Deployment Instructions (Vercel)

Deploying Meetx to production takes less than 3 minutes using Vercel:

1. Push your code to a GitHub repository:
   ```bash
   git add .
   git commit -m "feat: complete meetx video conferencing platform"
   git push origin main
   ```
2. Navigate to [Vercel Dashboard](https://vercel.com) and click **Add New Project**.
3. Import your GitHub repository.
4. Under **Environment Variables**, add the six variables:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
   - `CLERK_SECRET_KEY`
   - `NEXT_PUBLIC_CLERK_SIGN_IN_URL` (`/sign-in`)
   - `NEXT_PUBLIC_CLERK_SIGN_UP_URL` (`/sign-up`)
   - `NEXT_PUBLIC_STREAM_API_KEY`
   - `STREAM_SECRET_KEY`
   - `NEXT_PUBLIC_BASE_URL` (set to your Vercel production domain, e.g., `https://meetx-live.vercel.app`)
5. Click **Deploy**. Vercel will build the Server Components and deploy Server Actions to edge regions worldwide.

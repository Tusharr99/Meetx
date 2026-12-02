# Meetx Technical Interview Preparation Package

Welcome to the **Meetx Technical Interview Preparation Package**. This comprehensive, 16-file documentation suite was authored from a rigorous, line-by-line inspection of the actual **Meetx** codebase. It is designed to equip you with complete technical mastery so you can explain every architectural decision, line of code, network protocol, and failure mode with confidence during technical interviews.

---

## Complete Table of Contents

| # | Document | Primary Focus & Description |
| :-: | :--- | :--- |
| **01** | [01_PROJECT_OVERVIEW.md](./01_PROJECT_OVERVIEW.md) | High-level overview, problem statement, target users, 30s/1m/3m elevator pitches. |
| **02** | [02_SYSTEM_ARCHITECTURE.md](./02_SYSTEM_ARCHITECTURE.md) | Full-stack architecture, 4 Mermaid diagrams (High-level, Components, Data Flow, Sequence). |
| **03** | [03_CODEBASE_WALKTHROUGH.md](./03_CODEBASE_WALKTHROUGH.md) | Directory-by-directory, file-by-file walkthrough explaining roles, imports, and execution flow. |
| **04** | [04_TECHNOLOGY_EXPLANATION.md](./04_TECHNOLOGY_EXPLANATION.md) | Deep dive into Next.js 14, WebRTC, Stream SFU, Clerk, Tailwind, Shadcn across 10 dimensions each. |
| **05** | [05_FEATURE_IMPLEMENTATION.md](./05_FEATURE_IMPLEMENTATION.md) | Step-by-step implementation of 6 core features with code snippets and flow diagrams. |
| **06** | [06_DATABASE_AND_APIS.md](./06_DATABASE_AND_APIS.md) | Dual-BaaS architecture, Stream call custom metadata schema, and Server Action API tables. |
| **07** | [07_CHALLENGES_AND_SOLUTIONS.md](./07_CHALLENGES_AND_SOLUTIONS.md) | Real codebase bugs resolved (video blinking, waiting room) + hypothetical interview challenges. |
| **08** | [08_IMPORTANT_CODE_EXPLANATION.md](./08_IMPORTANT_CODE_EXPLANATION.md) | Line-by-line analysis of top 6 critical functions, inputs, outputs, logic, and interview questions. |
| **09** | [09_INTERVIEW_QUESTIONS_AND_ANSWERS.md](./09_INTERVIEW_QUESTIONS_AND_ANSWERS.md) | **65 project-specific interview Q&As** across 10 categories with follow-up strategies. |
| **10** | [10_TECHNICAL_TRADEOFFS.md](./10_TECHNICAL_TRADEOFFS.md) | Critical evaluation of architectural trade-offs (SFU vs Mesh, Server Actions vs REST, BaaS vs DB). |
| **11** | [11_TESTING_DEBUGGING_SECURITY.md](./11_TESTING_DEBUGGING_SECURITY.md) | Security audit, XSS/CSRF defenses, recommended Jest & Playwright test suites, WebRTC metrics. |
| **12** | [12_SETUP_AND_EXECUTION.md](./12_SETUP_AND_EXECUTION.md) | Step-by-step guide to run, build, and troubleshoot Meetx locally and deploy to Vercel. |
| **13** | [13_PROJECT_PRESENTATION_AND_HR.md](./13_PROJECT_PRESENTATION_AND_HR.md) | STAR behavioral stories, HR responses, time management, and candidate positioning pillars. |
| **14** | [14_LAST_MINUTE_REVISION.md](./14_LAST_MINUTE_REVISION.md) | **15-minute quick-study guide**: 30s pitch, 20 core concepts, 10 interview traps, rapid Q&A. |
| **15** | [15_MOCK_INTERVIEW.md](./15_MOCK_INTERVIEW.md) | Realistic simulation transcript of a technical interview (Staff Engineer vs Candidate) with scorecard. |
| **16** | [README.md](./README.md) | Master index and structured study roadmaps. |

---

## Recommended Study Roadmaps

### Path A: The 3-Day Comprehensive Master Plan (Recommended)
- **Day 1: Architectural Foundations & Technologies**
  - Read [01_PROJECT_OVERVIEW.md](./01_PROJECT_OVERVIEW.md) and practice the 3 pitches out loud.
  - Study [02_SYSTEM_ARCHITECTURE.md](./02_SYSTEM_ARCHITECTURE.md) and understand the 4 Mermaid diagrams.
  - Review [04_TECHNOLOGY_EXPLANATION.md](./04_TECHNOLOGY_EXPLANATION.md) and [10_TECHNICAL_TRADEOFFS.md](./10_TECHNICAL_TRADEOFFS.md) to defend your technology choices.
- **Day 2: Codebase Walkthrough & Deep Implementation**
  - Read [03_CODEBASE_WALKTHROUGH.md](./03_CODEBASE_WALKTHROUGH.md) and [05_FEATURE_IMPLEMENTATION.md](./05_FEATURE_IMPLEMENTATION.md).
  - Study [08_IMPORTANT_CODE_EXPLANATION.md](./08_IMPORTANT_CODE_EXPLANATION.md) line by line (pay special attention to `tokenProvider`, `admitUser`, and `useMeetingChat`).
  - Read [07_CHALLENGES_AND_SOLUTIONS.md](./07_CHALLENGES_AND_SOLUTIONS.md) to understand how the video blinking issue was fixed.
- **Day 3: Interview Q&A, Security & Mock Rehearsal**
  - Work through all 65 questions in [09_INTERVIEW_QUESTIONS_AND_ANSWERS.md](./09_INTERVIEW_QUESTIONS_AND_ANSWERS.md).
  - Review [11_TESTING_DEBUGGING_SECURITY.md](./11_TESTING_DEBUGGING_SECURITY.md) and [13_PROJECT_PRESENTATION_AND_HR.md](./13_PROJECT_PRESENTATION_AND_HR.md).
  - Rehearse the mock interview in [15_MOCK_INTERVIEW.md](./15_MOCK_INTERVIEW.md) aloud.

---

### Path B: The 1-Day Accelerated Sprint (When Interview is Tomorrow)
1. **Morning**:
   - Read [01_PROJECT_OVERVIEW.md](./01_PROJECT_OVERVIEW.md) (Memorize the 90-second intro).
   - Read [02_SYSTEM_ARCHITECTURE.md](./02_SYSTEM_ARCHITECTURE.md) (Trace the 4 diagrams).
   - Read [07_CHALLENGES_AND_SOLUTIONS.md](./07_CHALLENGES_AND_SOLUTIONS.md) (Understand video flickering and waiting room).
2. **Afternoon**:
   - Read [08_IMPORTANT_CODE_EXPLANATION.md](./08_IMPORTANT_CODE_EXPLANATION.md) (Know what the key functions do).
   - Read [10_TECHNICAL_TRADEOFFS.md](./10_TECHNICAL_TRADEOFFS.md) (Be ready for "Why not a SQL DB?").
3. **Evening**:
   - Read [09_INTERVIEW_QUESTIONS_AND_ANSWERS.md](./09_INTERVIEW_QUESTIONS_AND_ANSWERS.md) (Test yourself on Category B, D, and H).
   - Read [15_MOCK_INTERVIEW.md](./15_MOCK_INTERVIEW.md) to get into the interviewer's mindset.

---

### Path C: The 15-Minute Emergency Review (Right Before the Call)
1. Open [14_LAST_MINUTE_REVISION.md](./14_LAST_MINUTE_REVISION.md).
2. Read the **30-Second Elevator Pitch** twice.
3. Review the **10 Common Interview Traps** to avoid embarrassing mistakes.
4. Scan the **20 Core Concepts in 1 Sentence Each**.
5. Keep the **File Path Quick-Reference Table** open in another tab for instant recall.

---

## Key Technical Truths to Remember

> [!IMPORTANT]
> **No Custom SQL/NoSQL Database**: Meetx does not use PostgreSQL, MongoDB, or Prisma. It uses a **Dual-BaaS** model (Clerk for Users, Stream Video Coordinator for Room Metadata). Be proud of this design decision—it eliminates connection pooling issues and server maintenance for serverless deployments!

> [!TIP]
> **The Video Blinking Bug**: The root cause was an inline component declaration (`CallLayout = () => ...`) inside `MeetingRoom.tsx` being re-created on audio level changes. The fix was converting it to `useMemo` and wrapping `MeetingRoom` with `React.memo`.

> [!NOTE]
> **Security Boundaries**: Meeting IDs are unguessable UUID v4s. Media is encrypted via DTLS-SRTP. Host admission is verified server-side inside Next.js Server Actions using Clerk's `currentUser()` and the private `STREAM_SECRET_KEY`.

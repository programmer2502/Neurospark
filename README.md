# NeuroSpark

NeuroSpark is a polished college-project demonstration of a caregiver-led developmental-support experience. It is not a healthcare service, validated screening tool, or diagnostic system. Do not enter real patient information.

## Current demonstration

| Area | Status |
| --- | --- |
| Responsive organic-blue landing page and animated Three.js hero | Implemented; WebGL scene has a non-WebGL loading fallback |
| Demo sign-in/out and protected workspace navigation | Browser-only demonstration state; **not Supabase Auth** and not secure authentication |
| Autism-related and dyslexia-related conversation flows | Seven prompts per demo flow: multiple-choice, short-answer, and paragraph formats, plus skip/pause/restart and progress |
| Conversation assistant | Answer-aware acknowledgements and a separate general-knowledge question mode. Without credentials, curated educational answers are clearly labelled as demo responses; optional provider calls remain server-side |
| Summary and PDF report | Multi-page report with prompt-by-prompt responses, answered/skipped/not-reached counts, response-format counts, and non-diagnostic interpretation limits |
| Education and charts | General autism/dyslexia learning cards with references, plus an illustrative chart counting example prompt topics (not clinical or prevalence data) |
| Professional directory and filters | Implemented using fictional demo profiles; credentials and availability are not verified |
| Slot selection and reservation | Working demonstration route with a process-local conflict guard; **not durable or safe across multiple servers** |
| Payment | Simulated only; no Razorpay order, payment, charge, or card data. Razorpay credentials are not used by this demo |
| Consultation room, messages, video/mic controls | Local simulation only; browser camera/microphone are not accessed and no clinician is connected |
| Supabase schema and RLS | Migration foundation provided; app is not yet connected to Supabase |
| Admin/professional verification, real cancellation/rescheduling, durable history | Not implemented |

## Local setup

Prerequisites: Node.js 20.9 or later and npm.

1. Copy `.env.example` to `.env.local` if you want to configure a server-side AI provider. Leave those fields empty to use the scripted demo.
2. Install dependencies with `npm install` (in PowerShell, use `npm.cmd install` if script execution blocks `npm`).
3. Start the development server with `npm run dev` (or `npm.cmd run dev` in PowerShell).
4. Open `http://localhost:3000` in a browser.
5. Run `npm run lint` and `npm run build` before a presentation or deployment.

On Windows PowerShell, if `npm` reports that `npm.ps1` is blocked, use the `.cmd` shim (`npm.cmd install`, `npm.cmd run dev`, `npm.cmd run lint`, and `npm.cmd run build`). This avoids changing the machine's PowerShell execution policy.

## AI configuration

Set `AI_API_URL`, `AI_API_KEY`, and `AI_MODEL` in `.env.local`. The URL must be a trusted OpenAI-compatible chat-completions endpoint. Requests are made from the server route; the key is never intentionally sent to browser code. Keep the key private, use provider-side spend limits, and do not send real child or patient data. Without credentials, the assistant uses answer-aware scripted acknowledgements and curated general-information answers, clearly labelled as demo mode. If a provider call fails, it falls back to that mode. The configured provider still needs privacy, retention, age/guardian-consent, and clinical-safety review before any real-world use.

## Supabase setup (future integration)

The initial schema and row-level security policies are in `database/migrations/001_initial_schema.sql`. The current app does **not** use Supabase Auth, queries, storage, or a persistent database; putting Supabase values in `.env.local` alone does not activate those features. Before connecting it, review every policy, provision roles only through trusted server-side code, implement guardian consent and retention/deletion, and run tests using separate users to verify isolation. Never expose a service-role key to the browser.

## Razorpay test setup (not yet wired)

The current checkout is a clearly marked simulation; no real Razorpay order or verified payment can occur. `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are reserved placeholders only. A real test-mode integration requires authenticated durable appointments, server-side order creation from database-owned amounts, signature verification, idempotent webhook handling, and verified booking status transitions. Do not describe the current demo as a successful payment.

## Demo walkthrough

1. From the landing page, choose **Get started** and enter a fictional email. This only toggles a local demo session; it does not create an account.
2. Start either conversation, acknowledge the consent notice, then choose a topic. Try the multiple-choice, brief-answer, and paragraph prompts; use **Ask a general question** to get educational information without advancing the flow. Skip, pause/resume, or restart as needed.
3. Review the descriptive summary and download the multi-page PDF. It includes response-format and completion counts, not a screening score or interpretation.
4. Explore the fictional professional directory, filter profiles, choose a date/time, review the booking, then complete the no-charge simulated checkout.
5. Open the consultation-room simulation to test local chat, timer, and camera/microphone toggle visuals. No device is accessed and no professional is connected.

## Architecture

- `app/`: Next.js App Router page, metadata, styles, and server routes.
- `components/`: responsive experience, 3D hero, and reusable UI patterns.
- `components/education-insights.tsx`: cited general-information cards and illustrative prompt-topic chart.
- `lib/`: demonstration content and shared types.
- `database/migrations/`: initial PostgreSQL schema and RLS foundation.
- `.env.example`: configuration placeholders only.

## Safety and known limitations

- Autism- and dyslexia-related flows contain **prototype demonstration items—not a validated instrument**. No diagnosis, risk score, or clinical interpretation is generated.
- The report's analysis counts only which prompts were answered, skipped, or not reached and the response format. It does not interpret content, identify symptoms, or make comparisons.
- The public education chart counts topics in the prototype's own prompt set. It is not population, prevalence, or clinical data.
- Fictional professionals, qualifications, prices, slots, payment, video, and consultation chat are all demonstrations.
- Demo appointments are stored in browser local storage; conversation messages remain in page memory. This is not a privacy or security boundary.
- The appointment conflict guard is in-memory and only useful for a single local process. Production booking must use a transaction and a database uniqueness constraint.
- No real email verification, password reset, session isolation, persistent authenticated profile, admin portal, credential verification, or secure multi-user data access exists yet.
- No actual Razorpay checkout, server payment verification, WebRTC, or clinician connection is included.
- Run lint and build locally after installing dependencies; verify the new chat modes, PDF output, and mobile education charts in the browser before presenting.

## Production readiness checklist

Before a real-world launch: implement Supabase Auth and server-enforced authorization; review RLS and penetration-test user isolation; establish guardian consent, clinical governance, privacy/retention and deletion controls; verify all professionals; replace in-memory booking with atomic durable reservations; implement Razorpay test-to-live controls with server-side verification and webhooks; add WebRTC only after consent/security review; accessibility-test with assistive technology; run automated and device QA; and obtain legal, security, and clinical review.
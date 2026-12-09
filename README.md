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
| Experimental Autism research workbench | Additive Streamlit companion; child, adolescent and adult cohorts are inspected separately. Exploratory experiments predict a questionnaire-threshold label, not a diagnosis. |
| Experimental Dyslexia research workbench | Independent data contract and candidate pipeline architecture are prepared; acquisition of suitable literacy-task data and independent reference labels is pending; no Dyslexia training is done. |

## Experimental ML workbench (separate companion)

The original project is a Next.js/TypeScript application. It has been preserved; the optional Streamlit research workbench runs alongside it as a separate local process. The proposed paper is in `research/`. Three Autism ARFF cohorts plus their dataset descriptions are in `datasets/`. No Dyslexia dataset is available. The Next.js education section can link to the companion when `NEXT_PUBLIC_RESEARCH_LAB_URL` is configured; this is not an embedded Streamlit page or production integration.

The workbench keeps the two workflows independent:

- **Autism candidates:** Logistic Regression, Random Forest, XGBoost.
- **Dyslexia candidates:** Decision Tree (CART), Random Forest, SVM.
- Autism EDA shows data dictionaries, missingness, exact duplicates, questionnaire-threshold class counts, age distribution, and raw previews for each cohort independently.
- In all three observed files, `result` equals the sum of `A1_Score`–`A10_Score`, and `Class/ASD` is `YES` at scores 7–10, otherwise `NO`. Training therefore excludes `result` **and all ten question fields**. The resulting experiment predicts only this derived proxy label from ancillary fields; never call its metrics clinical accuracy or diagnosis performance.
- After explicit in-app acknowledgment, the Autism module compares Logistic Regression, Random Forest, and XGBoost separately per cohort. Exact duplicates and missing labels are removed; imputers/encoders/scalers are fit within CV folds. A stratified random holdout is reserved before 2–5-fold train-only CV. Candidate selection uses CV macro F1 then CV accuracy; balanced sample weights are applied in each fit. Binary metrics use the selected positive class and correct binary specificity. No participant ID exists, so participant-grouped splitting cannot be verified; all results are exploratory and row-split.
- The comparison, confusion matrix, optional SHAP summary, and aggregate-only PDF report are exposed in the workbench. SHAP contributions are not medical causes. Cohort artifacts are separate under `artifacts/<cohort>/autism/best_pipeline.joblib`; artifacts are git-ignored.
- Dyslexia’s required schema records age, language, literacy task performance and an independent professionally grounded reference label, with participant ID for grouped splitting. No suitable dataset exists, so no Dyslexia fitting or results are shown.

### Streamlit setup

Prerequisites: Python 3.10+ and pip. From the project root, create and activate a virtual environment, then install the Python requirements and start the companion:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
streamlit run streamlit_app.py
```

The existing Next.js app remains available separately with its existing npm setup. To show its optional research-workbench link locally, set `NEXT_PUBLIC_RESEARCH_LAB_URL=http://localhost:8501` in `.env.local` and restart Next.js. Do not expose this local URL as a production service without appropriate authentication, authorization, privacy, and deployment controls.

### Data findings and interpretation limits

| Cohort | Rows × columns | `Class/ASD` NO / YES | Exact duplicate rows | Missing fields |
| --- | ---: | ---: | ---: | --- |
| Children | 292 × 21 | 151 / 141 | 2 | age 4; ethnicity 43; relation 43 |
| Adolescent | 104 × 21 | 41 / 63 | 1 | ethnicity 6; relation 6 |
| Adult | 704 × 21 | 515 / 189 | 5 | age 2; ethnicity 95; relation 95 |

Age ranges observed: children 4–11 (4 age values missing); adolescent 12–16 (but 7 `age_desc` values say 12–15); adult 17–383 (18 age-17 records conflict with `18 and more`; age 383 is an outlier; 2 missing ages). These are surfaced, not silently corrected. Dataset documentation names Fadi Fayez Thabtah and references the UCI Machine Learning Repository. The Adult file matches [UCI Autism Screening Adult](https://archive.ics.uci.edu/dataset/426/autism%2Bscreening%2Badult), DOI 10.24432/C5F019, CC BY 4.0. The local child/adolescent descriptions do not establish their individual licence; confirm before redistribution/use.

The class is a thresholded screening score, not a clinical gold standard. Because there is no participant ID, a participant-level holdout is not possible with the supplied files. No claims of clinical validity/generalization are made. The data are global/categorical and are not Kannada/English validated for the intended local context.

Uploads and local processing are not a production privacy boundary. Use only data allowed for this prototype. Dyslexia data acquisition, permissions, language/age validation and professional review are pending.

### Methodology, architecture and tests

See [System architecture](docs/system-architecture.md), [Dataset description](docs/dataset-description.md), and [ML methodology](docs/ml-methodology.md). Run the data/logic checks with `python -m unittest discover -s tests` in the configured project environment. The app’s plots are generated live from each separate cohort; it does not store fabricated or static EDA figures.

## Local setup

Prerequisites for the preserved web application: Node.js 20.9 or later and npm. The optional research workbench additionally requires Python 3.10+ and pip; see its setup section above.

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
- `streamlit_app.py`: optional Streamlit experimental ML/EDA companion.
- `neuro_ml/`: dataset preparation, independent Autism/Dyslexia model pipelines, evaluation, and PDF reporting.
- `requirements.txt`: Python workbench dependencies.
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
- The optional ML workbench has no included research paper or datasets; no model is trained and no results are claimed until suitable permitted labeled data are provided.
- Run lint and build locally after installing dependencies; verify the new chat modes, PDF output, and mobile education charts in the browser before presenting.

## Production readiness checklist

Before a real-world launch: implement Supabase Auth and server-enforced authorization; review RLS and penetration-test user isolation; establish guardian consent, clinical governance, privacy/retention and deletion controls; verify all professionals; replace in-memory booking with atomic durable reservations; implement Razorpay test-to-live controls with server-side verification and webhooks; add WebRTC only after consent/security review; accessibility-test with assistive technology; run automated and device QA; and obtain legal, security, and clinical review.
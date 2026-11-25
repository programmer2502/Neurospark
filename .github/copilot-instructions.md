# NeuroSpark workspace guidance

- Treat NeuroSpark as a non-clinical college-project demonstration. Never add diagnoses, screening claims, risk scores, percentages, or unsupported clinical interpretation.
- Clearly label scripted AI, fictional professionals, demo appointments, simulated payment, and mock video/chat. Never imply a real clinician or payment is connected.
- Do not use real patient data. Minimize sensitive data, obtain consent before conversation flows, and avoid collecting identifying details about minors.
- Keep provider secrets server-only. Validate API inputs and outputs, cap prompt/history sizes, and use explicit error/fallback behavior.
- For any future Supabase integration, enforce authorization in server code and RLS; never rely on front-end role checks. Do not expose service-role credentials.
- For booking, use durable database transactions/unique constraints before enabling production appointments. Payment state must be verified server-side and idempotently before confirming a real booking.
- Use TypeScript, Next.js App Router, Tailwind CSS v4, Framer Motion, Lucide, and React Three Fiber where appropriate. Keep the responsive blue/pearl visual system and respect reduced-motion preferences.
- Run `npm run lint` and `npm run build` after code changes when Node.js is available. Update README feature status and limitations when integrations change.

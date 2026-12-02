# DermaConnect

DermaConnect is a local teledermatology referral prototype. Express serves the patient portal and clinician workspace; SQLite stores referrals in `referrals.db`.

## Run locally

```sh
npm install
export NODE_ENV=development
export DOCTOR_PASSWORD="choose-a-local-password"
export SESSION_SECRET="choose-a-long-random-secret"
npm run seed
npm start
```

Open `http://127.0.0.1:3000` for the patient portal or `http://127.0.0.1:3000/doctor.html` for the clinician workspace. The server creates or migrates `referrals.db` on startup. Optional settings are `PORT` (default `3000`), `DB_PATH` (default `./referrals.db`), and `APPOINTMENT_START_HOUR` / `APPOINTMENT_END_HOUR` (UTC hour values; defaults `9` and `17`). For automatic restart during development, use `npm run dev` with the same environment variables.

`.env.example` is a configuration template; this app does not load `.env` automatically. Export values in the shell as above or use a Node-supported env-file option. In development, if `SESSION_SECRET` is omitted, a random secret is generated once and stored in the SQLite `app_config` table so sessions survive restarts. If `DOCTOR_PASSWORD` is omitted in development, the clinician demo password is `doctor123`. Production startup requires both `DOCTOR_PASSWORD` and `SESSION_SECRET`; it never uses the development demo password.

## Patient access and data

- Patient accounts are created from the root website. Passwords are stored as per-account salted scrypt hashes.
- Patient and clinician sessions use separate HttpOnly, SameSite=Strict cookies: `patient_session` and `doc_session`. Unsafe requests require a same-origin `Origin` or `Referer` header.
- `POST /api/referrals` requires a patient session and attaches the new referral to that account.
- `/api/patient/*` endpoints return only the signed-in patient’s data. Consultation links are available only for owned referrals in `in_consult`.
- When a referral enters `in_consult`, the patient’s Consultation Details page and clinician referral detail can embed the same Jitsi room inside DermaConnect. Both screens also keep a direct Jitsi link as a fallback.
- `GET /api/referrals/:ref/status` requires the owning patient session; it returns only `{ "status": "..." }`.
- Clinician-shared reports use `patient_summary`, separate from private `doctor_notes`.

SQLite stores patients, referrals, status events, appointment requests, notifications, and clinician-entered prescription drafts. Schema changes are additive; existing anonymous referrals remain available to clinicians and are not assigned to a patient.

The patient portal does not store medical information in local storage. Appointment and notification entries are created from real patient or clinician actions.

## Lesion assessment

The intake form records five separate ABCDE features: `asym` (A, asymmetry), `border` (B, border irregularity), `color` (C, color variation), `diam` (D, diameter over 6 mm or enlarging), and `evo` (E, evolving change). `sym` records active symptoms separately; it is not an ABCDE feature. Existing referrals containing only `asym` remain readable. The form counter counts only the five ABCDE keys, while the existing triage rules continue to count distinct sign keys, including `sym`. See [ARCHITECTURE.md](docs/ARCHITECTURE.md) for the exact rules.

## Languages

The shared interface language selector offers 19 choices, including Kannada and other Indian languages. Translation coverage is partial; untranslated interface strings fall back to English and a notice explains the limitation. Clinical information and user-authored chat/referral text remain in their original language. No external translation API or API key is used.

## Optional AI-assisted triage

The patient can opt in to AI-assisted urgency review. With consent and `ANTHROPIC_API_KEY` set on the server, the app sends age, sex, body area, duration, selected features, history, and supplementary answers to Anthropic's Claude Messages API. Account identity, referral ID, and uploaded photos are not sent by this integration. Under-18 assessments always use local rules. Local text red flags can raise a result to urgent, and AI can raise the tier but cannot lower it. Provider errors fall back to local rules; every result remains a decision aid that requires clinician review. AI-assisted calls are limited to 8 per patient per 15 minutes per process. Do not use real patient information with this prototype. Since `.env.example` is not loaded automatically, export `ANTHROPIC_API_KEY` in the server environment before starting the app. See [SECURITY.md](docs/SECURITY.md) for limitations.

## Clinician prescription draft (demo only)

After a referral enters consultation, a clinician can enter a prescription draft, edit it, approve it, and record a **mock pharmacy send**. The clinician supplies every medication detail; no model selects a drug or dose. If Anthropic is configured, the optional formatter receives only populated field names and can arrange their display order; it receives no entered medication values or patient/referral identifiers. The patient sees approved records under Consultation Reports. A mock send only updates the local database and creates a notification; it does not contact a pharmacy. Use fictional values only. See [API.md](docs/API.md), [DATABASE.md](docs/DATABASE.md), and [SECURITY.md](docs/SECURITY.md).

## Patient-wide chat

- `GET /api/patient/chat` reads the signed-in patient’s thread only.
- `POST /api/patient/chat/messages` stores a patient message and optional callback request, with a per-patient rate limit.
- `PATCH /api/patient/chat/read` marks clinician replies read for that patient.
- `GET /api/doctor/chat` and `GET /api/doctor/chat/:threadId` are clinician-session-only inbox routes.
- `POST /api/doctor/chat/:threadId/messages` stores a clinician reply for the thread’s owning patient.

Chat is stored-message based and manually refreshed, not realtime. Patient messages do not trigger automated replies. Callback requests are recorded for the authorized clinician; email/SMS delivery and staffing/response-time commitments require a separate operational integration.

The separate `GET` and `POST /api/referrals/:ref/messages` endpoints support referral-specific messages, but are **not yet used by the UI**. The patient portal and clinician inbox currently use the patient-wide chat endpoints listed above.

## Prototype security

This is a prototype, not a production clinical system. Use fictional information only. In production, the server refuses to start unless both `DOCTOR_PASSWORD` and `SESSION_SECRET` are set. The `Secure` cookie attribute is enabled when `NODE_ENV=production`, so production must use HTTPS. See [SECURITY.md](SECURITY.md) and the detailed [security documentation](docs/SECURITY.md) for implemented protections and known limitations.

## Project documentation

The documents below are based on the current route handlers, schema migration, frontend, and seed script; compatibility endpoints and known limitations are labeled explicitly.

- [API reference](docs/API.md) — endpoint methods, authentication, request/response shapes, and errors.
- [Database reference](docs/DATABASE.md) — current tables, legacy fields, and Mermaid ER diagram.
- [Architecture](docs/ARCHITECTURE.md) — system/request diagrams, folder structure, and exact triage rules.
- [Security](docs/SECURITY.md) — implemented controls, limitations, and production work still required.
- [Five-minute demo script](docs/DEMO_SCRIPT.md) — fake accounts and expected patient/clinician results.
- [Testing guide](docs/TESTING.md) — commands, test inventory, and recorded results.
- [Design patent notes](docs/DESIGN_PATENT_NOTES.md) — screen layouts, figure suggestions, and functional/ornamental elements.
- [Project report outline](docs/REPORT_OUTLINE.md) — report sections populated from this codebase.
- [Viva Q&A](docs/VIVA_QA.md) — 25 project questions with concise answers.

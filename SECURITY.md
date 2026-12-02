# Security status and known limitations

For the detailed current security inventory and production checklist, see [docs/SECURITY.md](docs/SECURITY.md). This root-level summary is retained for readers who start at the project root.

DermaConnect is a fictional-data prototype for a college project. It is not ready to store real patient information or to provide clinical care.

## Protections implemented

- Patient passwords use per-account salted scrypt hashes.
- Patient and clinician sessions use signed, server-side sessions in HttpOnly, SameSite=Strict cookies. Production cookies also use `Secure`.
- Production startup requires explicit `DOCTOR_PASSWORD` and `SESSION_SECRET` values.
- Unsafe requests require an `Origin` or `Referer` matching the request origin.
- Patient referral, report, appointment, photo, and chat reads enforce account ownership. Clinician routes require a clinician session.
- JSON request bodies are capped; photo uploads are size-limited and checked against supported image signatures.
- API errors use a consistent JSON envelope. Security headers and audit records are added for selected actions.
- In-memory rate-limit and failed-login records are periodically pruned when expired.

## Known limitations

- Schema migration currently supports version 1 only. Future schema changes need explicit forward migrations.
- Several legacy relationships are not enforced with SQLite foreign keys, including referral ownership, status events, and patient-wide chat references.
- The SQLite database and uploaded photos are not encrypted at rest. Chat content is stored as ordinary database text; it is not end-to-end encrypted.
- Rate limiting and login-attempt tracking are process-local. Limits reset on restart and are not shared across multiple server processes.
- The language selector offers 19 choices, but only English is marked fully translated. Missing and newly added text falls back to English; machine translation is not provided.
- Patient-wide chat is manually refreshed, has no real-time delivery or response-time guarantee, and records callback requests without sending email or SMS. Referral-specific messages exist in the API but are not yet used by the UI.
- Jitsi links use public meet.jit.si rooms. A link holder may be able to join; this prototype does not provision authenticated meeting rooms or provide clinical-grade video security.
- The application has not had a privacy, regulatory, penetration, or production deployment review.

## Before any production deployment

Use managed secrets and HTTPS, encrypt storage and backups, move rate limits to shared infrastructure, add database constraints and tested forward migrations, review video-room access, define retention and incident-response policies, and obtain the necessary privacy, security, and regulatory reviews. Do not use real patient data until those steps are complete.

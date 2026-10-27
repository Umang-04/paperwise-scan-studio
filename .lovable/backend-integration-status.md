# Backend integration status

## Implemented
- Existing PDFCreature design, local library, scanner and PDF tools preserved.
- Email signup with name, password confirmation, show/hide, basic strength feedback and terms/privacy acceptance.
- Login, verification confirmation/resend, forgot-password and public recovery page.
- Session verification, account-aware home navigation and cache cleanup on logout.
- Private profile editing, account creation date and calculated cloud PDF storage usage.
- Explicit Save to cloud per local document and direct PDF cloud upload.
- Cloud metadata listing without PDF downloads, pagination, debounced search, sort, refresh and reconnect refresh.
- PDF download, open into existing editor, conflict-checked rename and delete with storage cleanup.
- Duplicate-content hashing, upload rollback and local/cloud separation.
- Authenticated account deletion removes cloud objects, metadata, usage and auth account.
- Existing AI model retained; grounded passage retrieval, recent follow-up context, external-processing consent, authentication, 20 requests/hour and persisted terminal access blocks added.
- Upstream AI output streamed and consumed on the server; the existing task-oriented interface displays the final answer.

## Database and storage
- Tables: profiles, documents, ai_usage, ai_service_state.
- Private bucket: pdfcreature-documents, maximum 25 MB per file.
- Profiles: owner-only SELECT and limited-column UPDATE; signup trigger and existing-user backfill.
- Documents: owner-only SELECT/INSERT/UPDATE/DELETE, owner/date index, immutable storage identity and timestamp conflict checks.
- Storage: owner-path-scoped INSERT/SELECT/UPDATE/DELETE.
- AI usage and service state: inaccessible through ordinary user Data API; usage consumed through authenticated database function.
- No private keys placed in browser code. Existing generated integration clients retained.

## Verified results
- Hosted auth and database health check successful.
- Database migrations applied; policies inspected through hosted read query.
- Automatic build log reports build OK after edits.
- Seven Vitest rule tests pass (paths, size/type restrictions, retrieval, signup validation).
- Browser navigation verified for home, auth, files, settings, assistant, recovery, terms, privacy and tools; no page errors observed.
- Password mismatch shown correctly before signup submission.
- Mobile scanner rendered at 390 × 844 without horizontal overflow; real camera unavailable state displayed.
- Actual AI service test returned HTTP 200 and correctly answered “780 rupees” from supplied invoice text.

## Not verified / limitations
- No auth users exist. Managed session minting failed, so authenticated upload/list/download/rename/delete, account deletion, cross-device access and adversarial ownership tests have NOT been exercised end-to-end.
- Email confirmation, delivery, expired verification and full reset-link behavior need a real confirmed account. Hosted redirect allowlists were not inspected.
- Real phone camera, torch and camera switching were not tested.
- Offline operations are not queued; explicit retry and reconnect list refresh are used.
- Profile scan preferences remain device-local; only profile fields are stored remotely.
- Task-based chat history remains browser-local; no new threaded/cloud history or token-by-token frontend transport was introduced.
- AI rate limit is enforced in the database but has not been exercised with an authenticated account.
- Password PDF protection/unlocking and Office conversion remain existing configuration-required tools.
- Basic Terms and Privacy text is newly drafted and requires the owner's legal review before public release.
- Cloud account deletion intentionally leaves each device's local copies intact.

## Next verification
Create an account, confirm its email and sign in. Then verify the private cloud actions and isolation using authenticated sessions before treating this as production-ready.
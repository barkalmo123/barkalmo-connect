# Trust, Safety and Security Operations

## Core principles
- Least privilege; deny by default; verify every request server-side.
- Automated detection is triage and evidence support, not a substitute for accountable human judgment.
- Separate account lifecycle actions from moderation sanctions.
- Preserve user privacy, reporter confidentiality, proportionality, reviewability and auditability.

## Case lifecycle
1. Intake: accept a report or server-generated signal; validate target and reporter; apply per-account/IP/device rate limits; deduplicate related reports without treating volume as proof.
2. Evidence: snapshot relevant identifiers, content references, timestamps, policy version, provenance and integrity hashes. Minimize collection; restrict evidence access; do not expose private messages to ordinary moderators without a documented, authorized safety basis.
3. Automated triage: classify suspected policy area, severity, confidence and urgency. Store model/rule version and signal explanation. Low-confidence cases go to human review. Never use protected traits or inferred sensitive attributes as risk features.
4. Protective controls: where credible imminent risk exists, permit narrow, time-limited containment such as upload throttling, session revocation or temporary messaging limits. Record trigger, scope, expiry and reviewer. Do not permanently delete or terminate automatically.
5. Human investigation: authorized reviewer assesses evidence, context, counter-evidence, history relevant to the same policy, and proportionality. Reviewer scope is case- and role-bound.
6. Decision: moderators may recommend action within delegated authority. Platform account suspension/termination requires Superadmin authorization or a specific, auditable delegation. Deletion is a separate lifecycle operation and must not be used to erase evidence or bypass appeal.
7. Notice: send a private notice with policy clause, affected content/action, reason, start/end, appeal deadline and route, except where delayed notice is legally required or would create a safety risk.
8. Appeal: route to Superadmin or explicitly assigned manager; prefer a reviewer independent of the original decision. Allow new evidence. Record outcome and reasons.
9. Closure: preserve the case audit trail, enforce retention expiry and verify all temporary controls are removed or renewed with fresh authorization.

## Roles
- Superadmin: configure policy, appoint/revoke managers, assign cases, review every high-impact action, authorize platform-level suspension/termination, reverse/edit active sanctions, resolve escalations and view immutable audit history.
- Trust & Safety manager: access only assigned cases and actions explicitly delegated; cannot grant themselves scope or appoint others.
- Moderator/analyst: triage and recommend; no platform-level suspension, termination or deletion authority unless separately granted by Superadmin.
- User: report, view own notices, appeal, export own account data and request voluntary deactivation/reactivation/deletion.
- System automation: score, prioritize, rate-limit and apply approved temporary containment; never self-grant human roles or authorize permanent sanctions.

## Required immutable records
Case, report, target, evidence reference/hash, signal provenance, policy version, assignment history, reviewer notes, decision proposal, approving Superadmin, reason code, scope, start/end, notice delivery, appeal submission, appeal reviewer, appeal decision, reversals, data retention and all privileged reads/exports.

## Anti-fraud and intrusion controls
- Central Account OIDC with PKCE, issuer/audience/JWKS validation, short-lived sessions, secure HttpOnly cookies, rotation and revocation.
- MFA and step-up verification for recovery, new devices, exports, connected apps and sensitive account actions.
- Login, OTP, recovery, search, messaging, posting, reporting and upload rate limits with distributed counters and abuse-resistant idempotency.
- Device/session inventory, anomaly alerts, credential-stuffing defenses, breached-password checks through approved providers, CSRF protection and strict origin validation.
- Parameterized SQL, RLS on every exposed table, least-privilege grants, object-level authorization, secure headers, CSP, input validation and output encoding.
- Private-by-default media uploads, file signature/type validation, size limits, quarantine, Bouncer scan, checksum binding and controlled signed delivery.
- Secrets only in managed secret stores; key rotation; no tokens, passwords, private message bodies or signed URLs in logs.
- Dependency and container scanning, SBOM, patching, backups, restore drills, incident response, security monitoring and independent penetration testing.
- Security event logs are append-only, access-controlled and monitored for tampering.
- No scraping, credential collection, covert surveillance or unauthorized third-party integrations.

## Required tests before enforcement is enabled
Test privilege escalation, cross-account access, object IDOR, report confidentiality, duplicate reports, appeal independence, manager scope boundaries, Superadmin approval, revocation, audit immutability, session fixation, CSRF, XSS, SQL injection, SSRF, file polyglots, malware bypass, rate-limit evasion, replay and data export leakage.

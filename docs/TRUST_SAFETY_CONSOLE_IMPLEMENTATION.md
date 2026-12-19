# Trust & Safety Console — implementation milestone

## Delivered in this milestone
- Added a protected-console entry at `/admin/trust-safety`. It intentionally renders a locked state and does not expose case data.
- Added a fail-closed API boundary at `/api/v1/admin/trust-safety`; GET and POST return HTTP 503 until identity, role, database and audit adapters are wired.
- Added explicit case transition, decision approval, appeal independence, lifecycle transition, case visibility and page-size policy helpers.
- Added repository/dispatcher interfaces for assigned-case reads, authorized transitions, approved decisions and idempotent Superadmin alerts.
- Added an append-only audit event contract with hash-chain fields and no mutation/delete interface.

## Authorization rules
- Every privileged request must derive the actor from a verified Central Account session. Never accept subject, role, manager assignment or approval identity from request JSON.
- Require step-up MFA for high-impact decisions and appeal review.
- A manager can only see cases assigned to that exact subject, before assignment expiry, within the recorded permission set. Managers cannot assign themselves, delegate onward or widen their own scope.
- A reviewer cannot approve their own proposed high-impact sanction.
- High-impact actions are temporary account suspension, termination and deletion. They require Superadmin approval, or a narrow, explicit, unexpired and unrevoked delegation recorded by a Superadmin.
- Appeals require a different reviewer from the original decision maker. A reasoned outcome must be persisted as a new event.
- Account lifecycle requests are distinct from enforcement. User-initiated deactivation, reactivation and deletion require verified ownership and step-up authentication. Platform enforcement requires an authorized Superadmin decision.
- Reports and risk scores do not establish guilt. Automation may prioritize cases and recommend narrowly scoped, expiring containment; it cannot authorize permanent sanctions.

## Still not production-enabled
The page and API are deliberately locked. The repository has not yet verified the Central Account OIDC issuer/session contract, production database driver, role mapping, case/evidence tables, notification dispatcher or append-only audit store. The existing Connect schema has no policies and no browser-role grants; do not grant browser access as a shortcut.

## Next implementation gates
1. Confirm the live Central Account issuer, audience, JWKS and session verification contract.
2. Create and review the isolated Connect Trust & Safety schema extension through the Supabase CLI migration workflow.
3. Implement server-only repository adapters and append-only audit storage; test hash-chain continuity and privileged-read audit.
4. Implement role/assignment resolution from trusted server-side records, not user-editable profile metadata.
5. Add notification queue and idempotent Superadmin alerts.
6. Add case/evidence retention, redaction, legal hold and access review.
7. Add integration tests for IDOR, reporter confidentiality, manager scope escalation, self-approval, expired/revoked delegation, appeal independence, account lifecycle separation and audit tampering.
8. Only then expose Superadmin controls. Do not enable enforcement before these gates pass.

# Trust & Safety Database Extension Plan

## Verified current state (2026-12-19)
- Supabase project: Barkalmo shop, selected Shop with mose account.
- Applied migration: `20261219150002_connect_initial_schema`.
- Dedicated `connect` schema: 26 tables.
- All 26 tables have RLS enabled.
- `anon` and `authenticated` have no schema usage or table privileges. `service_role` is the only role with Connect schema/table access.
- Supabase security advisor reports 26 `rls_enabled_no_policy` findings for Connect. This is currently fail-closed because client roles have no grants; it is not a completed RLS implementation.
- Do not expose the schema or add client grants until the Central Account identity/session contract and policy model are verified.
- Do not change Shop's `public` schema, commerce tables, Auth settings or unrelated functions while implementing Connect.

## Gaps in the initial moderation tables
The current `moderation_reports`, `moderation_actions` and `moderation_appeals` provide only basic report intake, action records and appeal state. They do not fully support:
- case grouping, triage severity and case assignment;
- evidence provenance, hashes, access classification and retention;
- automated risk assessments with model/rule version, findings, confidence, limitations and recommendations;
- Superadmin alerts and acknowledgement;
- manager delegation with exact permissions, expiry and revocation;
- explicit approval of account suspension/termination;
- sanction amendment/reversal history;
- account deactivation/reactivation/deletion requests distinct from enforcement;
- independent appeal assignment and reasoned appeal outcomes;
- append-only privileged-access and moderation audit events.

## Proposed isolated Connect objects
Create only in `connect` after a reviewed CLI migration:
1. `moderation_cases`: normalized case state, target, priority, policy version and linked report references.
2. `moderation_evidence`: evidence references, provenance, content hash, collected time, classification, retention expiry and access audit.
3. `moderation_automated_reviews`: model/rule version, confidence, findings, policy clauses, limitations, urgency and recommended next step.
4. `moderation_assignments`: manager subject, assigning Superadmin, explicit permission set, case scope, expiry and revocation.
5. `moderation_decision_approvals`: proposed action, decision scope, reason, proposed-by, approving Superadmin/delegated authority, approval time and expiry.
6. `moderation_action_events`: append-only action history for creation, approval, amendment, expiry, reversal and restoration. Never overwrite the original decision.
7. `account_lifecycle_requests`: user-initiated deactivation, reactivation and deletion with identity verification, state, notices and completion/retention tracking.
8. `account_enforcement_state`: effective restrictions and their scope/expiry, separate from voluntary deactivation.
9. `trust_safety_notifications`: Superadmin/assigned-manager alerts and delivery/acknowledgement state.
10. `security_audit_events`: append-only sensitive-action log, including privileged reads, exports, role changes, assignments and session revocation.

## Workflow invariants
- Report volume is never proof and never directly determines a sanction.
- Automated review creates a triage summary and alert; it does not decide guilt.
- Automated containment is narrowly scoped, time-limited, justified by credible urgent risk, and reviewed by a human.
- Permanent suspension, termination and deletion require explicit Superadmin authorization or a recorded, narrow, time-limited delegation.
- Superadmin can amend or reverse active sanctions; each amendment is a new immutable event referencing the previous decision.
- Managers can only access cases and actions within their assignment. They cannot self-assign, expand permissions or delegate onward.
- Appeals are reviewed by Superadmin or an expressly assigned manager; independent review is preferred and the reasoned outcome is recorded.
- Reporter identity is hidden from the reported account. Private message evidence requires documented, narrowly authorized access.
- Voluntary account deactivation/reactivation/deletion is not a moderation penalty.
- Every case transition, assignment, evidence access, approval, notice, appeal and reversal is auditable.

## Migration and release gate
1. Confirm the authoritative Central Account issuer, subject, JWT/session validation and trusted server actor context.
2. Confirm the Connect database adapter and whether all access remains server-only or a carefully scoped Data API is needed.
3. Create the migration through the installed Supabase CLI using `supabase migration new <name>`; do not hand-invent migration filenames.
4. Add constraints, indexes, least-privilege grants and RLS policies designed for the actual identity model. Never use editable user metadata for role authorization.
5. Add pgTAP tests for allowed and denied access, privilege escalation, reporter confidentiality, manager scope, Superadmin approval, appeals and immutable event history.
6. Run Supabase security advisors and policy tests; verify every intended grant and deny path.
7. Apply only after migration review and explicit approval. Re-check the Connect schema and confirm no Shop `public` or Auth objects changed.
8. Do not enable enforcement or account lifecycle APIs until audit logging, notifications, backups, retention, incident response and independent security tests are ready.

# Delivery Roadmap

This roadmap describes intended work, not a claim that these features are already implemented.

## Phase 0 — Repository foundation
- [x] Establish product vision and architecture principles.
- [x] Create initial Next.js web shell and responsive landing experience.
- [x] Add CI workflow for lint/build validation only.
- [x] Define the initial security baseline and identity adapter contract.
- [x] Specify isolated social data model and migration gate.
- [ ] Run CI and resolve any build or lint findings.
- [ ] Verify Central Account issuer, JWT subject, and callback contract.
- [ ] Confirm the dedicated Connect database/schema boundary.
- [ ] Define environment variable and secret-management policy.

## Phase 1 — Identity and profiles
- [ ] Verify the Barkalmo Central Account integration contract.
- [ ] Implement secure sign-in, sign-out, and session handling.
- [x] Build local Discover and profile editing previews with responsive prototype styling.
- [ ] Connect profile editing, avatar handling, privacy settings, and follow/block controls to verified identity and persistent storage.
- [ ] Add server-side authorization and audit events.

## Phase 2 — Native social core
- [ ] Design and review dedicated Connect database schema.
- [x] Build an interactive local preview for posts, reactions, comments, reposts, and bookmarks.
- [ ] Implement persistent posts, feed pagination, reactions, comments, reposts, and bookmarks behind verified identity.
- [ ] Add content visibility and object-level access policies.
- [ ] Add reporting and moderation workflows.

## Phase 3 — Communities and conversations
- [ ] Groups, membership, roles, and moderation.
- [ ] Direct and group messaging.
- [ ] Notification preferences and delivery.

## Phase 4 — Media and creators
- [ ] Secure media upload pipeline and storage lifecycle.
- [ ] Short video and creator publishing tools.
- [ ] Accessibility, performance, and abuse-prevention reviews.

## Phase 5 — Official external integrations
- [ ] Build provider adapter framework.
- [ ] Evaluate each provider's current official API, scopes, review requirements, quotas, and costs.
- [ ] Enable only integrations with approved access and explicit owner authorization.

## Release gate
No production deployment, Render service creation, or paid infrastructure commitment until the owner explicitly approves it.

# Barkalmo Connect — Architecture

## Initial direction
Keep this project independently versioned in this repository. Integrate shared Barkalmo ecosystem services only through explicit, documented interfaces.

## Proposed layers
- **Clients:** Responsive web application first; stable API contracts for future Flutter mobile clients and Tauri desktop packaging.
- **Application API:** Authenticated server endpoints for profiles, feed, messaging, communities, media metadata, moderation, and notifications.
- **Identity:** Prefer Barkalmo Central Account through a verified OAuth/OIDC-compatible integration. Do not assume credentials or callback configuration exist until checked.
- **Data:** Dedicated Connect schema and migrations, logically isolated from unrelated Barkalmo modules.
- **Media:** S3-compatible storage using server-side signed uploads; validate file type, size, ownership, and malware-scan status.
- **Integrations:** Provider adapters behind a common interface. Each declares scopes, supported read/write operations, rate limits, approval status, and pricing constraints.
- **Operations:** CI and tests only until production deployment is explicitly approved.

## Security requirements
- Enforce authorization on the server, not only in the UI.
- Encrypt provider tokens at rest and never expose them to clients.
- Use CSRF protection, secure sessions, input validation, rate limiting, and audit events.
- Apply object-level authorization to posts, messages, media, and communities.
- Provide reporting, blocking, moderation queues, and abuse response controls.
- Keep secrets out of source control and logs.
- Support account disconnect, export, and deletion workflows.

## Provider adapter checklist
Document the official API reference, OAuth flow and scopes, supported operations, app review and business verification requirements, quota and pricing, token revocation, rate limits, and user-visible limitations. Keep an adapter disabled until authorization and policy requirements are satisfied. No scraping or unofficial account automation.

## Deployment boundary
Build and test configuration may be committed, but must not create a Render service, publish a production release, or trigger a production deployment without explicit owner approval.

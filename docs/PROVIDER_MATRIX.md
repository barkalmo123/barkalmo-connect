# Official provider integration matrix

No third-party provider is connected by this document. Every integration remains disabled until its current official API, scopes, review process, quota, pricing, token lifecycle, and owner authorization have been verified.

| Provider | Initial review scope | Current project status |
|---|---|---|
| Facebook / Instagram | Meta Graph APIs, app review, permissions and publishing eligibility | Not reviewed |
| WhatsApp | WhatsApp Business Platform, templates, messaging policy and business verification | Not reviewed |
| TikTok | Login Kit, Display API, Content Posting API eligibility and audit | Not reviewed |
| X | Current API tiers, read/write access, quotas and pricing | Not reviewed |
| LinkedIn | Sign In, community management and marketing access approvals | Not reviewed |
| YouTube | YouTube Data API scopes, quota and verification | Not reviewed |
| Reddit | OAuth scopes, API terms, rate limits and commercial use | Not reviewed |
| Pinterest | OAuth scopes, content publishing and partner access | Not reviewed |

## Enablement checklist

- Link to the provider's current official documentation and API version.
- Confirm app ownership, redirect URIs, scopes, review and business verification.
- Record supported read/write actions and explicitly unsupported capabilities.
- Confirm pricing, quotas, rate limits and any paid requirement before use.
- Use OAuth authorization code flow with state and PKCE where supported.
- Encrypt tokens server-side; never send provider secrets or refresh tokens to clients.
- Implement revocation, disconnect, token rotation and deletion handling.
- Add consent, audit events, abuse controls and per-user permission visibility.
- Obtain explicit owner approval before enabling a provider or incurring cost.

Never scrape websites, request third-party passwords, bypass platform restrictions, or imply that an integration can perform actions the official API does not permit.

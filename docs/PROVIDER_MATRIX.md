# Independent network policy

Barkalmo Connect is a standalone social network. It does not aggregate, mirror, or depend on third-party social networks.

## Product decision

- Users create and maintain their social identity inside Barkalmo Connect.
- Profiles, follows, feeds, posts, comments, reactions, reposts, bookmarks, communities, messaging, notifications, creator publishing, media and moderation are first-party Connect capabilities.
- Users do not need Facebook, Instagram, WhatsApp, TikTok, X, LinkedIn, YouTube, Reddit or Pinterest accounts to register or use Connect.
- Connect does not require third-party social API credentials, OAuth app reviews, provider quotas or provider publishing permissions.
- Barkalmo Central Account may be used as a first-party identity/sign-in service when its integration is verified. It is not an external social-network dependency.

## Engineering rules

- Build and operate the social graph, content lifecycle, media pipeline, notifications and realtime delivery within Connect.
- Keep Connect data isolated in the dedicated `connect` schema. Do not alter Shop commerce tables, unrelated schemas or shared Supabase Auth configuration.
- Keep local drafts on-device until the user chooses to sync; make online sync status visible.
- Use first-party APIs and storage for Connect-owned content. Apply access controls, rate limits, abuse prevention, audit trails, privacy controls and deletion workflows.
- Do not add third-party social OAuth, account linking, cross-posting, scraping or platform-specific adapters unless the owner explicitly changes this product decision.
- Do not claim features are production-ready until their backend persistence, authorization, media handling and runtime behavior have been tested.

## Deferred, not required

Optional future interoperability may be considered separately, but it must never become a requirement for core registration, posting, messaging, discovery or community features.

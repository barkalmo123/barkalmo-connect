# Ecosystem analytics integration

The endpoint `GET /api/internal/ecosystem-analytics` provides privacy-minimized daily aggregate facts to the Barkalmo Ecosystem Intelligence module.

## Authentication and configuration

Set a high-entropy random bearer token in the Connect service environment as `CONNECT_ECOSYSTEM_ANALYTICS_TOKEN`. Configure the exact same value in the Ecosystem API as `BARKALMO_CONNECT_ANALYTICS_TOKEN`. Do not commit the token, put it in browser code, or send it in chat. The Ecosystem API calls this endpoint server-to-server over HTTPS.

If the token is absent, Connect returns 503. Invalid bearer tokens receive 401. The endpoint is read-only and does not accept browser sessions or central account cookies.

## Data boundary

The endpoint returns aggregate daily counts only: profiles created, posts submitted/approved, comments submitted, approved non-deleted messages, reactions, groups, memberships, clean media uploads, moderation reports and notifications. It never returns profile identifiers, handles, display names, message bodies, post bodies, media objects, object keys, emails, or other personal content.

Date filters are optional ISO timestamps. Invalid ranges and ranges longer than five years are rejected. All observations are bucketed in UTC. The endpoint is non-cacheable.

## Activation

1. Set the same high-entropy token on Connect and the Ecosystem API.
2. Deploy this Connect branch after review.
3. Deploy the Ecosystem analytics branch after review and configure its token.
4. Confirm the Connect source appears as available in Ecosystem Intelligence and verify the metric counts against aggregate database checks.
5. Keep the source unavailable if either service is not configured; never replace an upstream failure with zero activity.

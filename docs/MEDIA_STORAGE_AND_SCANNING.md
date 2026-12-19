# Barkalmo Connect — media storage and malware scanning

## Selected infrastructure

- **Object storage:** Supabase Storage in the already selected **Shop with mose → Barkalmo shop** project (`flmdzwstbjueowvkfhug`, `eu-central-1`), accessed through its S3-compatible protocol.
- **Malware scanning:** the owner's existing **Bouncer** scanner. Connect must call it through a server-side adapter; do not substitute a new scanner or purchase another scanning service.
- **Isolation:** use a dedicated private bucket named `connect-media-private` (proposed name; create only after approval). All Connect objects use server-generated keys under `connect/{ownerId}/media/{mediaId}`. Do not use Shop product-image buckets or write Shop commerce objects.

## Supabase Storage S3 configuration

Enable the S3 protocol in the selected Supabase project's Storage settings, then generate a dedicated S3 access-key pair for Connect. Supabase S3 access keys have broad Storage permissions and bypass Storage RLS; they are server-only. Store them in the API secret manager, never in Git, browser bundles, logs, or client responses.

Expected server configuration (names are proposed application env names, not actual credentials):

- `CONNECT_S3_ENDPOINT` — the project's direct storage endpoint ending in `/storage/v1/s3`.
- `CONNECT_S3_REGION` — `eu-central-1`.
- `CONNECT_S3_BUCKET` — `connect-media-private`.
- `CONNECT_S3_ACCESS_KEY_ID`
- `CONNECT_S3_SECRET_ACCESS_KEY`

Use AWS Signature Version 4 and path-style addressing as required by the Supabase S3 endpoint. Prefer the direct storage hostname for large uploads. The S3 credentials must be dedicated to Connect and must not be shared with Shop services.

## Bouncer integration

Use the already available Bouncer service configuration in the API environment. The concrete adapter must be implemented against the actual Bouncer product/API contract and the credentials already provisioned there; this repository intentionally does not guess endpoint paths, authentication headers, or webhook signature formats.

Proposed server-only configuration names:

- `CONNECT_BOUNCER_API_URL`
- `CONNECT_BOUNCER_API_KEY`
- `CONNECT_BOUNCER_WEBHOOK_SECRET`

Do not copy secret values into this repository. Confirm exact environment-variable names and webhook settings against the existing API service before wiring the runtime adapter.

## Required upload and scan sequence

1. Authenticate the user with the verified Barkalmo Central Account. Derive the owner ID on the server.
2. Validate the media kind, declared type, and size against `media-policy.ts`; generate the media ID and object key server-side.
3. Create a pending media record in the dedicated Connect data layer.
4. Issue a short-lived, single-object S3 presigned upload URL for the private bucket. Never send S3 credentials to the browser.
5. After upload, inspect the stored object (HEAD plus byte/signature inspection), verify actual size and detected content type, and calculate/confirm SHA-256. Do not trust filename or browser MIME.
6. Submit the exact object to Bouncer. Record its scan ID and leave the asset pending. The object remains private and cannot be attached or served while pending.
7. Accept only an authenticated Bouncer callback (or a server-side result fetched from Bouncer) whose scan ID and SHA-256 match the pending media record. A clean verdict moves the asset to clean; malicious, failed, expired, mismatched, or unverifiable results remain unavailable and are rejected/quarantined.
8. Before every post/message attachment or read URL issuance, re-check ownership, clean scan state, and resource visibility. Issue short-lived read URLs only after authorization.
9. Delete rejected/quarantined objects according to a documented retention policy; retain a minimal audit record of the scan result and decision.

## Fail-closed requirements

- Never publish while scanning is pending, unavailable, timed out, or errored.
- Never accept a scan result from a browser or unsigned webhook.
- Bind every scan result to media ID, scan ID, object key and SHA-256.
- Make finalization and webhook handling idempotent; reject replayed or out-of-order state transitions.
- Limit upload ticket creation, object size, pending uploads and stored bytes per account.
- Keep private bucket access private; no public bucket and no permanent public URLs.
- Avoid logging signed URLs, credentials, file contents, or sensitive metadata.
- Keep Shop's existing tables, buckets, customer data, and Auth settings unchanged. Connect metadata belongs in the dedicated `connect` schema after the separate migration approval workflow.

## Current implementation boundary

The repository now defines provider-neutral Supabase S3 and Bouncer adapter contracts. This is not yet a live connection: no bucket was created, no S3 keys were generated, no Bouncer API call/webhook was configured, no secret was copied, and no database or Shop resource was modified. Runtime adapters, API routes, integration tests, and owner-approved configuration remain outstanding.

## Official Supabase references

- [S3 compatibility](https://supabase.com/docs/guides/storage/s3/compatibility)
- [S3 authentication and server-only access keys](https://supabase.com/docs/guides/storage/s3/authentication)

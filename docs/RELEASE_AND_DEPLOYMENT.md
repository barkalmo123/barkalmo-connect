# Barkalmo Connect release and deployment plan

## Current target

- Repository: https://github.com/barkalmo123/barkalmo-connect
- Production hostname intended: https://connect.barkalmo.co.ke
- Existing primary Barkalmo site remains: https://barkalmo.co.ke
- Intended hosting account: Fredrick's Render account
- Intended Render service name: barkalmo-connect

This document does not create a Render service, alter DNS, or deploy code. Those actions require the owner's explicit release approval.

## Continuous integration

The GitHub Actions workflow validates:
1. Dependency installation.
2. ESLint.
3. TypeScript type checking.
4. Next.js production build.

A green run proves the checked commit passes these build gates only. It does not prove Central Account, database, S3, Bouncer, provider OAuth, or production networking works.

## Runtime readiness

The non-cached endpoint `GET /api/v1/status` returns only dependency configuration states:
- Central Account OIDC configuration.
- Dedicated Connect database configuration.
- Supabase S3 storage configuration.
- Existing Bouncer scanner configuration.

It returns HTTP 503 while any dependency is missing and 200 when all required environment values are present. A 200 means configured, not verified reachable; deployment acceptance must run separate connection and security tests. The endpoint never returns secrets, connection strings, issuer URLs or API keys.

## Render release sequence (not executed)

1. Confirm the exact target Render account is Fredrick's account and inspect its current service inventory.
2. Create a single web service named `barkalmo-connect` from the Barkalmo Connect repository and `main`.
3. Select the supported Node runtime and use `npm install` as the build install step, `npm run build` as the build command, and `npm run start` as the start command.
4. Configure only the verified production environment variables in Render's secret environment settings. Never commit real values or use Shop-wide credentials.
5. Verify the health endpoint and `/api/v1/status`; keep the app in pre-release until all required dependencies pass live integration checks.
6. Add `connect.barkalmo.co.ke` as a custom domain in Render and complete only the exact DNS records Render provides. Preserve the existing root-domain website and its records.
7. Verify TLS, redirect/callback URLs, security headers, media upload/scan lifecycle, authorization boundaries, and rollback procedure.
8. Release only after explicit owner approval.

## DNS boundaries

- Do not replace or redirect the apex/root domain `barkalmo.co.ke`.
- Do not change existing mail, SPF, DKIM, DMARC, or other Barkalmo records.
- Add only the subdomain record required by the approved Render service.
- Do not guess a CNAME target or IP address; use the exact value supplied by Render after service creation.

## Release blockers

- The authoritative Central Account OIDC issuer, discovery document, audience and client registration are not verified.
- No dedicated Connect schema migration has been created or applied.
- No production database driver/role is configured.
- Supabase S3 bucket/keys and Bouncer runtime contract are not configured.
- Provider integrations have not completed official API review or authorization.
- No production service or DNS change has been made.

## Release acceptance

- [ ] Latest main commit has green lint, typecheck and build.
- [ ] Central Account login/callback/logout and revoked-session tests pass.
- [ ] Database migration is reviewed, approved and verified isolated to `connect`.
- [ ] RLS, grants, ownership and block/private-profile tests pass.
- [ ] S3 upload, object inspection, Bouncer clean/reject/failure and private-read tests pass.
- [ ] Rate limits, idempotency, abuse reports, moderation and audit controls pass.
- [ ] Accessibility, mobile, performance, backup and rollback checks pass.
- [ ] Owner explicitly approves production deployment and DNS changes.


## First free-tier preview deployment — 2026-12-19
- Render service: `barkalmo-connect`
- Plan: Free, Frankfurt
- Live preview: `https://barkalmo-connect.onrender.com`
- Source: `barkalmo123/barkalmo-connect`, branch `main`
- Health check: `/api/health`
- CI: lint, typecheck and Next.js build passed for `c783f14a0601d8bfe95bc6503fcc0beff461ba96`.

The Connect preview is live. The custom domain `connect.barkalmo.co.ke` has not been configured. Barkalmo Account Centre SSO code, central client registration, migration and secrets are prepared, but sign-in remains deliberately disabled until the existing central Ecosystem API can redeploy; Render reports `pipeline_minutes_exhausted` for that service. The Connect feed and interactions are preview-only until the database runtime adapter and media pipeline are connected.

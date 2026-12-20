# Barkalmo AI integration

Connect uses the official Barkalmo AI service through the Barkalmo Ecosystem API and its existing shared AI Engine. It does not call third-party AI endpoints directly and does not store provider credentials.

## Secure Connect-to-Ecosystem gateway

The Connect server signs a short-lived request using HMAC-SHA256 and a shared high-entropy secret. The Ecosystem API verifies the signature and timestamp, resolves the account's AI capability and plan entitlement, then calls the existing shared Barkalmo AI Engine.

- Connect server endpoint: POST /api/v1/ai/draft (authenticated Barkalmo Connect session).
- Ecosystem API endpoint: POST /api/ai/connect/chat.
- Product context: community-hub.
- AI Engine: existing Ecosystem createSharedAiClient; provider credentials remain on the independent AI Engine.
- Permission: ai:assistant:use.
- Entitlement: ai.chat.message.
- Consent: explicit in the signed request.
- Output: a draft for review. No publishing, scheduling, or external network action is performed.

## Server environment

Set the same random secret (at least 32 characters) on both services, using the hosting secret manager only:

- Connect service: CONNECT_AI_SHARED_SECRET.
- Ecosystem API service: BARKALMO_CONNECT_AI_SHARED_SECRET.

Connect also uses its existing CONNECT_SSO_API_URL value to locate the Ecosystem API. Never commit either secret or expose it in a NEXT_PUBLIC_ variable.

The Ecosystem API must have the existing Barkalmo AI Engine configuration and plan catalogue/usage metering configured. Requests fail closed if the account lacks ai:assistant:use, the AI feature entitlement is unavailable, or the shared engine is not configured.

## Draft workflow

Supported formats: feed post, story sequence, reel script and campaign copy. AI output is shown in an editable review area and can be saved locally to the device. The user/page manager must review and explicitly approve content before any future publish action.

## Provider integrations

External networks remain separate optional connections. Each uses its own official OAuth and provider API review. Do not infer that generating a draft enables cross-posting, story publishing or reel publishing on an external network.

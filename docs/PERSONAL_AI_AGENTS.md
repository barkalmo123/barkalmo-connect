# Barkalmo AI personal agents and privacy

## Product model

Barkalmo Connect users can create personal agents with:
- an owner-controlled name, purpose, behavioural instructions and model profile;
- private-by-default visibility, with explicit invitations by Connect username or a deliberate public setting;
- encrypted knowledge sources, each independently marked owner-only or shared;
- persistent private conversations, scoped to the account that opened each conversation;
- mentions on supported activities, validated against the viewer's access to the mentioned agent.

The model profiles in this milestone select one of the approved Barkalmo AI model modes: barkalmo-balanced, barkalmo-creative, and barkalmo-reasoning. They are configurable model profiles, not user-trained foundation models or fine-tuned weights. Training pipelines, dataset governance, evaluation, model registry and compute budgets are separate future work.

## Knowledge privacy

connect.ai_agent_knowledge.encrypted_payload stores AES-256-GCM ciphertext. The server requires CONNECT_AGENT_DATA_KEY, a base64-encoded 32-byte random key. Generate it in a trusted environment with:

```sh
openssl rand -base64 32
```

Set the value as a secret in the Connect server environment. Never put it in browser variables, source control, logs or a user-facing API response. Back it up securely; losing it makes existing knowledge sources unreadable. Rotating it requires a controlled re-encryption migration.

Owner-only knowledge is supplied only when the owner chats with the agent. Sources explicitly marked shared may be supplied to users who have agent access. Public agent visibility does not automatically change owner-only knowledge into shared knowledge.

This first milestone accepts text knowledge sources only. File extraction, URLs, chunking, embeddings, vector retrieval, deletion workflows and source-level audit history are not yet implemented.

## AI gateway contract

Agent chat uses the existing signed Connect-to-Barkalmo-AI gateway:
- CONNECT_SSO_API_URL must point to the HTTPS Barkalmo Ecosystem API.
- CONNECT_AI_SHARED_SECRET must match the server-side gateway secret and contain at least 32 characters.
- Requests are HMAC signed with timestamp and unique request ID, use HTTPS, disable redirects and cache, and have a bounded timeout.

The gateway must accept the existing /api/ai/connect/chat request contract. Agent context is included in the message text; agentId and conversationId are supplemental metadata. Confirm the gateway's handling of these fields and the model routing behaviour before enabling user traffic.

## Privacy controls

/api/v1/me/settings persists:
- discoverability and mention preferences;
- online/activity status enablement and audience;
- anonymous display mode and the user's chosen anonymous display label.

Presence heartbeats expire after 90 seconds. Disabling status visibility deletes the current presence record. The presence read endpoint applies the viewer's audience relationship and block checks.

Anonymous display is applied to the persistent feed and comment read responses. Direct-message participants and authorized safety staff are not anonymized from each other or from moderation systems. Other public profile, notification, search and analytics surfaces must adopt the same identity-redaction policy before anonymous mode can be considered complete.

## Database and access

The migration adds eight tables to the isolated connect schema and extends connect.profile_settings. RLS remains enabled, and no anon or authenticated schema/table grants or RLS policies are added. All reads/writes are server-mediated through the server database connection.

Do not apply this migration to production until it has passed isolated PostgreSQL integration tests, the migration ledger is reconciled, the encryption key is provisioned, and the AI gateway configuration is verified.

## Current implementation limits

- No user-controlled provider API keys or arbitrary model endpoints.
- No foundation-model fine-tuning or custom weight training.
- No file, URL, voice, image or video knowledge ingestion yet.
- No automatic access to a user's entire Connect profile or private messages. Knowledge must be intentionally supplied by the owner.
- Agent mention suggestions and post mention persistence exist; message/activity composer integration and mention notification delivery remain follow-up work.
- Agent sharing supports explicit per-account chat permission. Fine-grained editor permissions need a dedicated agent-editing workflow before use.

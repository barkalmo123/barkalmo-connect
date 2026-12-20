# Barkalmo AI integration

Barkalmo Connect uses the Barkalmo AI service through a server-side adapter. Browser and mobile clients never receive the AI API key.

## Runtime configuration

Set these environment variables on the Connect server (Render or another approved host):

- `BARKALMO_AI_CHAT_COMPLETIONS_URL`: exact HTTPS chat-completions endpoint exposed by Barkalmo AI.
- `BARKALMO_AI_API_KEY`: server-side API credential.
- `BARKALMO_AI_MODEL`: model identifier accepted by that endpoint.

The current adapter expects an OpenAI-compatible request/response shape: POST with a Bearer credential, a `model`, and `messages`; response content is read from `choices[0].message.content`. If the deployed Barkalmo AI API uses a different contract, update the server adapter to its documented contract rather than exposing credentials or guessing endpoints.

## Endpoint

Authenticated users can request a content draft at `POST /api/v1/ai/draft` with:

```json
{
  "kind": "post",
  "topic": "A community update",
  "tone": "warm and informative",
  "notes": "Include the supplied event details"
}
```

Supported kinds: `post`, `story`, `reel`, `campaign`. The endpoint returns generated draft text for review. It does not publish, schedule, upload media, or invoke third-party social platforms.

## Safety and operational requirements

- Keep API credentials server-side and rotate them through the hosting secret manager.
- Require a valid Barkalmo Central Account session.
- Apply per-account quotas, rate limits, usage metering and abuse controls before production launch.
- Keep a human approval step before any page publication.
- Do not fabricate facts, endorsements, metrics or offers in generated content.
- Configure only the official Barkalmo AI endpoint and model supplied by the service owner.

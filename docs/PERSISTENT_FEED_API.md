# Persistent social feed API

These endpoints use the dedicated server-side Connect database connection and the validated Connect session cookie. They do not expose the `connect` schema to browser roles.

## Feed

`GET /api/v1/feed?limit=20` returns a page of posts visible to the signed-in account. The limit is 1–50. Pass the opaque `nextCursor` value as `cursor` to fetch the next page. The query excludes either-direction blocks, applies profile and post visibility, and shows unapproved posts only to their author. Response items include author handle/display name, media IDs, approved comment count, reaction count, and whether the viewer has reacted.

## Publish a post

`POST /api/v1/feed` requires a valid Connect session, exact same-origin `Origin`, same-site Fetch Metadata when supplied, JSON content type, and a body no larger than 16 KiB.

```json
{
  "body": "Hello from Barkalmo Connect",
  "visibility": "public",
  "mediaIds": []
}
```

Allowed visibility values are `public`, `followers`, and `private`. Text is limited to 5,000 characters. A post must contain text or at least one media ID. Up to 10 media IDs may be attached, but every asset must belong to the author and have a clean scan status. Creation and media attachment are committed in one database transaction.

New posts enter `pending` moderation state. The API returns `publicationState: "pending_review"`; it does not claim the post is publicly published before moderation approval. A post requires an existing provisioned Connect profile.

## Reactions

`POST /api/v1/posts/{postId}/reactions` accepts exactly one JSON field, `kind`, with one of `like`, `celebrate`, `support`, or `insightful`. Reactions are upserted per account and post. `DELETE` on the same endpoint removes the signed-in account's reaction. Visibility and block rules are checked before a reaction is written.

## Comments

`GET /api/v1/posts/{postId}/comments?limit=30` returns visible approved comments plus the caller's own pending comments. `POST` accepts `body` (1–2,000 characters) and optional `parentCommentId` for a reply. New comments enter moderation state `pending` and return `publicationState: "pending_review"`.

## Operational boundary

These routes require `CONNECT_DATABASE_URL` to point to the isolated Connect schema. They are not active until that connection and the reviewed migrations are configured in the target environment. The routes do not apply migrations, change grants, configure storage, or deploy the application. Media upload/scanning infrastructure remains a separate prerequisite.

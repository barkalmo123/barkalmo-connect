import type { CentralIdentityAdapter } from "../identity/contract";
import type { CommentRepository, FeedRepository, MessageRepository, PageRequest, RequestActor } from "./repositories";
import { requireId, requirePage, requireTextBody } from "./validation";
import type { PostVisibility } from "./types";

export interface SocialServiceDependencies {
  identity: CentralIdentityAdapter;
  feed: FeedRepository;
  comments: CommentRepository;
  messages: MessageRepository;
}

export class AuthenticationRequiredError extends Error {
  readonly code = "UNAUTHENTICATED";
  constructor() { super("A valid Barkalmo Central Account session is required"); }
}

async function requireActor(identity: CentralIdentityAdapter): Promise<RequestActor> {
  const session = await identity.getSession();
  if (!session || !session.identity.subject || session.expiresAt <= Date.now()) {
    throw new AuthenticationRequiredError();
  }
  return { subject: session.identity.subject };
}

function pageRequest(input: { limit?: unknown; cursor?: unknown }): PageRequest {
  return {
    limit: requirePage(input.limit),
    cursor: input.cursor === undefined ? undefined : requireTextBody(input.cursor, "cursor", 512)
  };
}

export async function getFeed(
  deps: SocialServiceDependencies,
  input: { limit?: unknown; cursor?: unknown }
) {
  const actor = await requireActor(deps.identity);
  return deps.feed.listVisible(actor, pageRequest(input));
}

export async function publishPost(
  deps: SocialServiceDependencies,
  input: { body?: unknown; visibility?: unknown; mediaIds?: unknown }
) {
  const actor = await requireActor(deps.identity);
  const body = requireTextBody(input.body, "body", 5000);
  if (!Array.isArray(input.mediaIds) || input.mediaIds.length > 8) {
    throw new TypeError("mediaIds must be an array containing at most 8 IDs");
  }
  const mediaIds = input.mediaIds.map((id, index) => requireId(id, "mediaIds[" + index + "]"));
  const visibility = input.visibility;
  if (visibility !== "public" && visibility !== "followers" && visibility !== "private") {
    throw new TypeError("visibility has an unsupported value");
  }
  return deps.feed.create(actor, { body, visibility: visibility as PostVisibility, mediaIds });
}

export async function getPostComments(
  deps: SocialServiceDependencies,
  input: { postId: unknown; limit?: unknown; cursor?: unknown }
) {
  const actor = await requireActor(deps.identity);
  return deps.comments.listForPost(actor, requireId(input.postId, "postId"), pageRequest(input));
}

export async function addPostComment(
  deps: SocialServiceDependencies,
  input: { postId: unknown; parentCommentId?: unknown; body?: unknown }
) {
  const actor = await requireActor(deps.identity);
  const postId = requireId(input.postId, "postId");
  const parentCommentId = input.parentCommentId === undefined
    ? undefined
    : requireId(input.parentCommentId, "parentCommentId");
  const body = requireTextBody(input.body, "body", 2000);
  return deps.comments.create(actor, { postId, parentCommentId, body });
}

export async function sendConversationMessage(
  deps: SocialServiceDependencies,
  input: { conversationId: unknown; body?: unknown; attachmentIds?: unknown; idempotencyKey?: unknown }
) {
  const actor = await requireActor(deps.identity);
  const conversationId = requireId(input.conversationId, "conversationId");
  const body = requireTextBody(input.body, "body", 5000);
  if (!Array.isArray(input.attachmentIds) || input.attachmentIds.length > 5) {
    throw new TypeError("attachmentIds must be an array containing at most 5 IDs");
  }
  const attachmentIds = input.attachmentIds.map((id, index) => requireId(id, "attachmentIds[" + index + "]"));
  const idempotencyKey = requireTextBody(input.idempotencyKey, "idempotencyKey", 128);
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey)) {
    throw new TypeError("idempotencyKey must be a 16 to 128 character token");
  }
  return deps.messages.send(actor, { conversationId, body, attachmentIds, idempotencyKey });
}

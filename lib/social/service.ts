import type { CentralIdentityAdapter } from "../identity/contract";
import type { BookmarkRepository, CommentRepository, CommunityRepository, FeedRepository, FollowRepository, MessageRepository, PageRequest, ProfileRepository, ReactionRepository, RepostRepository, RequestActor } from "./repositories";
import { requireId, requirePage, requireTextBody } from "./validation";
import type { PostVisibility, SocialReaction } from "./types";

export interface SocialServiceDependencies {
  identity: CentralIdentityAdapter;
  feed: FeedRepository;
  comments: CommentRepository;
  messages: MessageRepository;
  profiles: ProfileRepository;
  follows: FollowRepository;
  reactions: ReactionRepository;
  bookmarks: BookmarkRepository;
  reposts: RepostRepository;
  communities: CommunityRepository;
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


export async function getProfile(deps: SocialServiceDependencies, profileId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.profiles.getById(actor, requireId(profileId, "profileId"));
}

export async function getProfileByHandle(deps: SocialServiceDependencies, handle: unknown) {
  const actor = await requireActor(deps.identity);
  const normalized = requireTextBody(handle, "handle", 30).toLowerCase().replace(/^@/, "");
  if (!/^[a-z0-9_][a-z0-9_.]{1,29}$/.test(normalized)) throw new TypeError("handle has an invalid format");
  return deps.profiles.getByHandle(actor, normalized);
}

export async function updateOwnProfile(deps: SocialServiceDependencies, input: {
  displayName?: unknown; bio?: unknown; visibility?: unknown; avatarObjectKey?: unknown;
}) {
  const actor = await requireActor(deps.identity);
  const patch: { displayName?: string; bio?: string; visibility?: "public" | "private"; avatarObjectKey?: string | null } = {};
  if (input.displayName !== undefined) patch.displayName = requireTextBody(input.displayName, "displayName", 80);
  if (input.bio !== undefined) patch.bio = requireTextBody(input.bio, "bio", 300);
  if (input.visibility !== undefined) {
    if (input.visibility !== "public" && input.visibility !== "private") throw new TypeError("visibility is invalid");
    patch.visibility = input.visibility;
  }
  if (input.avatarObjectKey !== undefined) {
    if (input.avatarObjectKey !== null) patch.avatarObjectKey = requireTextBody(input.avatarObjectKey, "avatarObjectKey", 512);
    else patch.avatarObjectKey = null;
  }
  if (Object.keys(patch).length === 0) throw new TypeError("At least one profile field is required");
  return deps.profiles.updateOwn(actor, patch);
}

export async function followProfile(deps: SocialServiceDependencies, targetUserId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.follows.follow(actor, requireId(targetUserId, "targetUserId"));
}

export async function unfollowProfile(deps: SocialServiceDependencies, targetUserId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.follows.unfollow(actor, requireId(targetUserId, "targetUserId"));
}

export async function setPostReaction(deps: SocialServiceDependencies, input: { postId: unknown; kind: unknown }) {
  const actor = await requireActor(deps.identity);
  const kind = input.kind;
  if (kind !== "like" && kind !== "celebrate" && kind !== "support" && kind !== "insightful") {
    throw new TypeError("reaction kind is invalid");
  }
  return deps.reactions.set(actor, { postId: requireId(input.postId, "postId"), kind: kind as SocialReaction["kind"] });
}

export async function removePostReaction(deps: SocialServiceDependencies, postId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.reactions.remove(actor, requireId(postId, "postId"));
}

export async function savePost(deps: SocialServiceDependencies, postId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.bookmarks.add(actor, requireId(postId, "postId"));
}

export async function unsavePost(deps: SocialServiceDependencies, postId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.bookmarks.remove(actor, requireId(postId, "postId"));
}

export async function repostPost(deps: SocialServiceDependencies, postId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.reposts.create(actor, requireId(postId, "postId"));
}

export async function undoRepost(deps: SocialServiceDependencies, postId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.reposts.remove(actor, requireId(postId, "postId"));
}

export async function createCommunity(deps: SocialServiceDependencies, input: {
  name?: unknown; slug?: unknown; description?: unknown; visibility?: unknown;
}) {
  const actor = await requireActor(deps.identity);
  const name = requireTextBody(input.name, "name", 80);
  const slug = requireTextBody(input.slug, "slug", 48).toLowerCase();
  const description = requireTextBody(input.description ?? "", "description", 500);
  const visibility = input.visibility ?? "public";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new TypeError("slug must use lowercase letters, numbers and hyphens");
  if (visibility !== "public" && visibility !== "private") throw new TypeError("visibility is invalid");
  return deps.communities.create(actor, { name, slug, description, visibility });
}

export async function joinCommunity(deps: SocialServiceDependencies, groupId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.communities.join(actor, requireId(groupId, "groupId"));
}

export async function leaveCommunity(deps: SocialServiceDependencies, groupId: unknown) {
  const actor = await requireActor(deps.identity);
  return deps.communities.leave(actor, requireId(groupId, "groupId"));
}

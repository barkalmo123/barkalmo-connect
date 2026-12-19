import type { PostVisibility, ProfileVisibility } from "./types";

export interface VisibilityContext {
  viewerId: string;
  ownerId: string;
  profileVisibility: ProfileVisibility;
  postVisibility?: PostVisibility;
  hasAcceptedFollow?: boolean;
  /** True if either user has blocked the other. */
  blockedEitherDirection?: boolean;
}

/**
 * Centralized policy predicates for server adapters.
 * Call only after resolving relationships from trusted persistence.
 */
export function canDiscoverProfile(context: VisibilityContext): boolean {
  if (context.viewerId === context.ownerId) return true;
  if (context.blockedEitherDirection) return false;
  return context.profileVisibility === "public" || context.hasAcceptedFollow === true;
}

export function canViewPost(context: VisibilityContext): boolean {
  if (context.viewerId === context.ownerId) return true;
  if (context.blockedEitherDirection) return false;
  if (context.postVisibility === "private") return false;
  if (context.postVisibility === "followers") {
    return context.hasAcceptedFollow === true;
  }
  if (context.postVisibility === "public") {
    return context.profileVisibility === "public" || context.hasAcceptedFollow === true;
  }
  return false;
}

export function canDeliverDirectMessage(input: {
  senderId: string;
  recipientId: string;
  blockedEitherDirection: boolean;
  recipientAllowsMessages: boolean;
  conversationMembershipActive: boolean;
}): boolean {
  if (input.senderId === input.recipientId) return false;
  return !input.blockedEitherDirection &&
    input.recipientAllowsMessages &&
    input.conversationMembershipActive;
}

/** Mutes suppress feed/notification delivery only for the muting actor. */
export function shouldSuppressForMute(input: {
  viewerId: string;
  contentAuthorId: string;
  mutedUserIds: ReadonlySet<string>;
}): boolean {
  return input.mutedUserIds.has(input.contentAuthorId) && input.viewerId !== input.contentAuthorId;
}

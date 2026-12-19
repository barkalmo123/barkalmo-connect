/** Domain contracts only. These types do not imply persistence or authorization. */
export type ProfileVisibility = "public" | "private";
export type PostVisibility = "public" | "followers" | "private";
export type MembershipRole = "owner" | "moderator" | "member";
export type MembershipStatus = "active" | "pending" | "banned" | "left";
export type ModerationStatus = "open" | "reviewing" | "actioned" | "dismissed";
export type ReportReason = "spam" | "harassment" | "hate" | "misinformation" | "sexual-content" | "violence" | "impersonation" | "other";
export interface SocialProfile { id: string; handle: string; displayName: string; bio?: string; avatarObjectKey?: string; visibility: ProfileVisibility; createdAt: string; updatedAt: string }
export interface SocialPost { id: string; authorId: string; body: string; visibility: PostVisibility; mediaIds: readonly string[]; createdAt: string; updatedAt: string }
export interface SocialComment { id: string; postId: string; authorId: string; parentCommentId?: string; body: string; createdAt: string }
export interface SocialReaction { postId: string; actorId: string; kind: "like" | "celebrate" | "support" | "insightful"; createdAt: string }
export interface SocialGroup { id: string; slug: string; name: string; description: string; visibility: "public" | "private"; createdAt: string }
export interface GroupMembership { groupId: string; userId: string; role: MembershipRole; status: MembershipStatus; joinedAt?: string }
export interface Conversation { id: string; kind: "direct" | "group"; createdAt: string; updatedAt: string }
export interface ConversationParticipant { conversationId: string; userId: string; role: "owner" | "member"; joinedAt: string; lastReadAt?: string }
export interface DirectMessage { id: string; conversationId: string; senderId: string; body: string; attachmentIds: readonly string[]; createdAt: string; editedAt?: string; deletedAt?: string }
export interface UserNotification { id: string; recipientId: string; actorId?: string; kind: "follow" | "reaction" | "comment" | "mention" | "group-invite" | "system"; resourceType?: string; resourceId?: string; readAt?: string; createdAt: string }
export interface ModerationReport { id: string; reporterId: string; targetType: "profile" | "post" | "comment" | "group" | "message"; targetId: string; reason: ReportReason; explanation?: string; status: ModerationStatus; createdAt: string }
export interface MediaAsset { id: string; ownerId: string; objectKey: string; contentType: string; byteSize: number; scanStatus: "pending" | "clean" | "rejected"; createdAt: string }


/** Directional safety relationships; a block is stronger than a mute. */
export interface UserBlock {
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

export interface UserMute {
  muterId: string;
  mutedId: string;
  createdAt: string;
}

export interface FollowRelationship {
  followerId: string;
  followedId: string;
  status: "pending" | "accepted";
  createdAt: string;
}

export interface ModerationAction {
  id: string;
  reportId: string;
  moderatorId: string;
  action: "no-action" | "content-removed" | "content-limited" | "account-limited" | "account-suspended";
  reasonCode: string;
  createdAt: string;
}

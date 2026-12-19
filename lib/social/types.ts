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
export interface SocialGroup { id: string; slug: string; name: string; description: string; visibility: "public" | "private"; createdAt: string; updatedAt?: string }\nexport interface SocialRepost { postId: string; actorId: string; createdAt: string }\nexport interface SocialBookmark { postId: string; ownerId: string; createdAt: string }
export interface GroupMembership { groupId: string; userId: string; role: MembershipRole; status: MembershipStatus; joinedAt?: string }
export interface Conversation { id: string; kind: "direct" | "group"; createdAt: string; updatedAt: string }
export interface ConversationParticipant { conversationId: string; userId: string; role: "owner" | "member"; joinedAt: string; lastReadAt?: string; lastReadMessageId?: string }
export interface DirectMessage { id: string; conversationId: string; senderId: string; body: string; attachmentIds: readonly string[]; createdAt: string; editedAt?: string; deletedAt?: string }
export type NotificationKind = "follow" | "reaction" | "comment" | "mention" | "group-invite" | "message" | "system";
export interface UserNotification { id: string; recipientId: string; actorId?: string; kind: NotificationKind; resourceType?: string; resourceId?: string; readAt?: string; createdAt: string }
export interface ModerationReport { id: string; reporterId: string; targetType: "profile" | "post" | "comment" | "group" | "message"; targetId: string; reason: ReportReason; explanation?: string; status: ModerationStatus; createdAt: string }
export interface MediaAsset { id: string; ownerId: string; objectKey: string; contentType: string; byteSize: number; scanStatus: "pending" | "clean" | "rejected"; createdAt: string }

/** Directional safety relationships; a block is stronger than a mute. */
export interface UserBlock { blockerId: string; blockedId: string; createdAt: string }
export interface UserMute { muterId: string; mutedId: string; createdAt: string }
export interface FollowRelationship { followerId: string; followedId: string; status: "pending" | "accepted"; createdAt: string }
export interface ModerationAction { id: string; reportId: string; moderatorId: string; action: "no-action" | "content-removed" | "content-limited" | "account-limited" | "account-suspended"; reasonCode: string; createdAt: string }

/** Notification delivery preferences. In-app delivery is always retained. */
export type NotificationChannel = "in-app" | "email" | "push";
export type NotificationCategory = "social" | "messages" | "communities" | "security" | "product";
export type NotificationFrequency = "immediate" | "daily-digest" | "off";
export interface NotificationPreference {
  userId: string;
  channel: NotificationChannel;
  category: NotificationCategory;
  frequency: NotificationFrequency;
  updatedAt: string;
}
export type NotificationDeliveryStatus = "queued" | "processing" | "sent" | "delivered" | "failed" | "cancelled";
export interface NotificationDelivery {
  id: string;
  notificationId: string;
  recipientId: string;
  channel: NotificationChannel;
  status: NotificationDeliveryStatus;
  attempts: number;
  nextAttemptAt?: string;
  providerMessageId?: string;
  lastErrorCode?: string;
  createdAt: string;
  updatedAt: string;
}

/** Versioned server events; payloads must be visibility-filtered before dispatch. */
export type RealtimeEventType =
  | "notification.created"
  | "notification.read"
  | "message.created"
  | "message.updated"
  | "message.deleted"
  | "message.read"
  | "conversation.updated"
  | "presence.changed";
export interface RealtimeEvent<TPayload = unknown> {
  id: string;
  version: 1;
  type: RealtimeEventType;
  occurredAt: string;
  subjectId: string;
  conversationId?: string;
  payload: TPayload;
}
export interface RealtimeCursor { occurredAt: string; eventId: string }
export interface MessageReadCursor { conversationId: string; userId: string; lastReadMessageId: string; readAt: string }
export interface MessageSendRequest {
  conversationId: string;
  body: string;
  attachmentIds: readonly string[];
  idempotencyKey: string;
}

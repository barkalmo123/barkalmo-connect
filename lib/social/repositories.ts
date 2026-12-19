import type {
  DirectMessage,
  MessageReadCursor,
  ModerationReport,
  NotificationCategory,
  NotificationChannel,
  NotificationDelivery,
  NotificationFrequency,
  NotificationPreference,
  RealtimeCursor,
  RealtimeEvent,
  SocialBookmark,
  SocialComment,
  FollowRelationship,
  GroupMembership,
  SocialGroup,
  SocialPost,
  SocialReaction,
  SocialRepost,
  SocialProfile,
  UserNotification
} from "./types";

/**
 * Persistence ports. Implementations must enforce ownership and visibility
 * in the data layer; callers must never trust client-supplied actor IDs.
 */
export interface PageRequest { limit: number; cursor?: string }
export interface Page<T> { items: readonly T[]; nextCursor?: string }
export interface RequestActor { /** Derived only from a validated Central Account session. */ subject: string }

export interface ProfileRepository {
  getById(actor: RequestActor, profileId: string): Promise<SocialProfile | null>;
  getByHandle(actor: RequestActor, handle: string): Promise<SocialProfile | null>;
  updateOwn(actor: RequestActor, patch: { displayName?: string; bio?: string; visibility?: SocialProfile["visibility"]; avatarObjectKey?: string | null }): Promise<SocialProfile>;
}
export interface FeedRepository {
  listVisible(actor: RequestActor, page: PageRequest): Promise<Page<SocialPost>>;
  create(actor: RequestActor, input: { body: string; visibility: SocialPost["visibility"]; mediaIds: readonly string[] }): Promise<SocialPost>;
  deleteOwn(actor: RequestActor, postId: string): Promise<void>;
}
export interface CommentRepository {
  listForPost(actor: RequestActor, postId: string, page: PageRequest): Promise<Page<SocialComment>>;
  create(actor: RequestActor, input: { postId: string; parentCommentId?: string; body: string }): Promise<SocialComment>;
  deleteOwn(actor: RequestActor, commentId: string): Promise<void>;
}
export interface FollowRepository {
  follow(actor: RequestActor, targetUserId: string): Promise<FollowRelationship>;
  unfollow(actor: RequestActor, targetUserId: string): Promise<void>;
  listFollowers(actor: RequestActor, profileId: string, page: PageRequest): Promise<Page<FollowRelationship>>;
  listFollowing(actor: RequestActor, profileId: string, page: PageRequest): Promise<Page<FollowRelationship>>;
}
export interface ReactionRepository {
  set(actor: RequestActor, input: { postId: string; kind: SocialReaction["kind"] }): Promise<SocialReaction>;
  remove(actor: RequestActor, postId: string): Promise<void>;
}
export interface BookmarkRepository {
  listOwn(actor: RequestActor, page: PageRequest): Promise<Page<SocialBookmark>>;
  add(actor: RequestActor, postId: string): Promise<SocialBookmark>;
  remove(actor: RequestActor, postId: string): Promise<void>;
}
export interface RepostRepository {
  listOwn(actor: RequestActor, page: PageRequest): Promise<Page<SocialRepost>>;
  create(actor: RequestActor, postId: string): Promise<SocialRepost>;
  remove(actor: RequestActor, postId: string): Promise<void>;
}
export interface CommunityRepository {
  listDiscoverable(actor: RequestActor, page: PageRequest): Promise<Page<SocialGroup>>;
  getVisible(actor: RequestActor, groupId: string): Promise<SocialGroup | null>;
  create(actor: RequestActor, input: { name: string; slug: string; description: string; visibility: SocialGroup["visibility"] }): Promise<SocialGroup>;
  join(actor: RequestActor, groupId: string): Promise<GroupMembership>;
  leave(actor: RequestActor, groupId: string): Promise<void>;
  listMembers(actor: RequestActor, groupId: string, page: PageRequest): Promise<Page<GroupMembership>>;
}
export interface MessageRepository {
  listConversationMessages(actor: RequestActor, conversationId: string, page: PageRequest): Promise<Page<DirectMessage>>;
  send(actor: RequestActor, input: { conversationId: string; body: string; attachmentIds: readonly string[]; idempotencyKey: string }): Promise<DirectMessage>;
  editOwn(actor: RequestActor, input: { messageId: string; body: string }): Promise<DirectMessage>;
  deleteOwn(actor: RequestActor, messageId: string): Promise<void>;
  markRead(actor: RequestActor, input: { conversationId: string; lastReadMessageId: string }): Promise<MessageReadCursor>;
}
export interface NotificationRepository {
  listOwn(actor: RequestActor, page: PageRequest): Promise<Page<UserNotification>>;
  unreadCount(actor: RequestActor): Promise<number>;
  markRead(actor: RequestActor, notificationId: string): Promise<void>;
  markAllRead(actor: RequestActor): Promise<void>;
}
export interface NotificationPreferenceRepository {
  listOwn(actor: RequestActor): Promise<readonly NotificationPreference[]>;
  setOwn(actor: RequestActor, input: { channel: NotificationChannel; category: NotificationCategory; frequency: NotificationFrequency }): Promise<NotificationPreference>;
}
export interface NotificationDeliveryRepository {
  enqueue(notificationId: string, recipientId: string, channel: NotificationChannel): Promise<NotificationDelivery>;
  claimDue(limit: number): Promise<readonly NotificationDelivery[]>;
  markSent(deliveryId: string, providerMessageId?: string): Promise<void>;
  markFailed(deliveryId: string, errorCode: string, retryAt?: string): Promise<void>;
}
export interface RealtimeEventRepository {
  append(event: RealtimeEvent): Promise<void>;
  listForActor(actor: RequestActor, after?: RealtimeCursor, limit?: number): Promise<readonly RealtimeEvent[]>;
}
export interface ModerationRepository {
  submitReport(actor: RequestActor, input: { targetType: ModerationReport["targetType"]; targetId: string; reason: ModerationReport["reason"]; explanation?: string }): Promise<ModerationReport>;
}
export interface SocialRepositories {
  profiles: ProfileRepository; feed: FeedRepository; comments: CommentRepository;
  follows: FollowRepository; reactions: ReactionRepository; bookmarks: BookmarkRepository; reposts: RepostRepository;
  communities: CommunityRepository; messages: MessageRepository; notifications: NotificationRepository;
  notificationPreferences: NotificationPreferenceRepository;
  notificationDeliveries: NotificationDeliveryRepository;
  realtimeEvents: RealtimeEventRepository;
  moderation: ModerationRepository;
}
export interface SafetyRelationshipRepository {
  block(actor: RequestActor, targetUserId: string): Promise<void>;
  unblock(actor: RequestActor, targetUserId: string): Promise<void>;
  mute(actor: RequestActor, targetUserId: string): Promise<void>;
  unmute(actor: RequestActor, targetUserId: string): Promise<void>;
  isBlockedEitherDirection(actor: RequestActor, otherUserId: string): Promise<boolean>;
  listMutedUserIds(actor: RequestActor): Promise<ReadonlySet<string>>;
}
export interface ModerationReviewRepository {
  reviewReport(actor: RequestActor, input: { reportId: string; action: import("./types").ModerationAction["action"]; reasonCode: string }): Promise<void>;
  listReportsForModerator(actor: RequestActor, page: PageRequest): Promise<Page<ModerationReport>>;
}
export interface MediaUploadTicket { mediaId: string; objectKey: string; uploadUrl: string; expiresAt: string; requiredHeaders: Readonly<Record<string, string>> }
export interface MediaInspection { detectedContentType: string; detectedByteSize: number; checksumSha256: string }
export interface MediaRepository {
  createPending(actor: RequestActor, input: { mediaId: string; objectKey: string; contentType: string; byteSize: number }): Promise<import("./types").MediaAsset>;
  getOwned(actor: RequestActor, mediaId: string): Promise<import("./types").MediaAsset | null>;
  setScanStatus(mediaId: string, status: import("./media-policy").MediaScanStatus): Promise<void>;
  listOwned(actor: RequestActor, mediaIds: readonly string[]): Promise<readonly import("./types").MediaAsset[]>;
}
export interface MediaStorageAdapter {
  createUploadTicket(input: { objectKey: string; contentType: string; maximumBytes: number; expiresInSeconds: number }): Promise<MediaUploadTicket>;
  inspectObject(objectKey: string): Promise<MediaInspection>;
  scanObject(objectKey: string): Promise<{ clean: boolean; scannerVersion: string }>;
  deleteObject(objectKey: string): Promise<void>;
}
export interface MediaServiceDependencies { repository: MediaRepository; storage: MediaStorageAdapter }
export interface MediaUploadService {
  requestUpload(actor: RequestActor, input: import("./media-policy").UploadIntent): Promise<MediaUploadTicket>;
  verifyAndScan(actor: RequestActor, mediaId: string): Promise<import("./types").MediaAsset>;
  assertAttachable(actor: RequestActor, mediaIds: readonly string[]): Promise<void>;
}

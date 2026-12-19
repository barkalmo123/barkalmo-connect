import type {
  DirectMessage,
  ModerationReport,
  SocialComment,
  SocialGroup,
  SocialPost,
  SocialProfile,
  UserNotification
} from "./types";

/**
 * Persistence ports. Implementations must enforce ownership and visibility
 * in the data layer; callers must never trust client-supplied actor IDs.
 */
export interface PageRequest {
  limit: number;
  cursor?: string;
}

export interface Page<T> {
  items: readonly T[];
  nextCursor?: string;
}

export interface RequestActor {
  /** Derived only from a validated Central Account session. */
  subject: string;
}

export interface ProfileRepository {
  getById(actor: RequestActor, profileId: string): Promise<SocialProfile | null>;
  getByHandle(actor: RequestActor, handle: string): Promise<SocialProfile | null>;
  updateOwn(actor: RequestActor, patch: {
    displayName?: string;
    bio?: string;
    visibility?: SocialProfile["visibility"];
    avatarObjectKey?: string | null;
  }): Promise<SocialProfile>;
}

export interface FeedRepository {
  listVisible(actor: RequestActor, page: PageRequest): Promise<Page<SocialPost>>;
  create(actor: RequestActor, input: {
    body: string;
    visibility: SocialPost["visibility"];
    mediaIds: readonly string[];
  }): Promise<SocialPost>;
  deleteOwn(actor: RequestActor, postId: string): Promise<void>;
}

export interface CommentRepository {
  listForPost(actor: RequestActor, postId: string, page: PageRequest): Promise<Page<SocialComment>>;
  create(actor: RequestActor, input: {
    postId: string;
    parentCommentId?: string;
    body: string;
  }): Promise<SocialComment>;
  deleteOwn(actor: RequestActor, commentId: string): Promise<void>;
}

export interface CommunityRepository {
  listDiscoverable(actor: RequestActor, page: PageRequest): Promise<Page<SocialGroup>>;
  join(actor: RequestActor, groupId: string): Promise<void>;
  leave(actor: RequestActor, groupId: string): Promise<void>;
}

export interface MessageRepository {
  listConversationMessages(actor: RequestActor, conversationId: string, page: PageRequest): Promise<Page<DirectMessage>>;
  send(actor: RequestActor, input: {
    conversationId: string;
    body: string;
    attachmentIds: readonly string[];
  }): Promise<DirectMessage>;
}

export interface NotificationRepository {
  listOwn(actor: RequestActor, page: PageRequest): Promise<Page<UserNotification>>;
  markRead(actor: RequestActor, notificationId: string): Promise<void>;
}

export interface ModerationRepository {
  submitReport(actor: RequestActor, input: {
    targetType: ModerationReport["targetType"];
    targetId: string;
    reason: ModerationReport["reason"];
    explanation?: string;
  }): Promise<ModerationReport>;
}

/** Composition root receives concrete adapters; no database is assumed here. */
export interface SocialRepositories {
  profiles: ProfileRepository;
  feed: FeedRepository;
  comments: CommentRepository;
  communities: CommunityRepository;
  messages: MessageRepository;
  notifications: NotificationRepository;
  moderation: ModerationRepository;
}

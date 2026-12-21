import type { ConnectDatabase } from "./contracts";
import type {
  BookmarkRepository, CommunityRepository, Page, PageRequest, RepostRepository, RequestActor
} from "../social/repositories";
import type { GroupMembership, SocialBookmark, SocialGroup, SocialRepost } from "../social/types";

interface BookmarkRow extends Record<string, unknown> {
  post_id: string; actor_subject: string; created_at: string | Date;
}
interface RepostRow extends Record<string, unknown> {
  post_id: string; actor_subject: string; created_at: string | Date;
}
interface GroupRow extends Record<string, unknown> {
  id: string; slug: string; name: string; description: string; visibility: "public" | "private";
  created_at: string | Date; updated_at: string | Date;
}
interface MembershipRow extends Record<string, unknown> {
  group_id: string; member_subject: string;
  member_role: "owner" | "admin" | "moderator" | "member";
  membership_state: "pending" | "active" | "suspended" | "left";
  created_at: string | Date | null;
}
function iso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function parseCursor(cursor?: string): { at: string; id: string } | undefined {
  if (!cursor) return undefined;
  const split = cursor.indexOf("~");
  if (split < 1) throw new TypeError("cursor is invalid");
  const at = cursor.slice(0, split), id = cursor.slice(split + 1);
  if (!Number.isFinite(Date.parse(at)) || !id || id.length > 128) throw new TypeError("cursor is invalid");
  return { at: new Date(at).toISOString(), id };
}
function checkPage(page: PageRequest): void {
  if (!Number.isInteger(page.limit) || page.limit < 1 || page.limit > 100) {
    throw new TypeError("page limit must be between 1 and 100");
  }
}
function mapBookmark(row: BookmarkRow): SocialBookmark {
  return { postId: row.post_id, ownerId: row.actor_subject, createdAt: iso(row.created_at) };
}
function mapRepost(row: RepostRow): SocialRepost {
  return { postId: row.post_id, actorId: row.actor_subject, createdAt: iso(row.created_at) };
}
function mapGroup(row: GroupRow): SocialGroup {
  return {
    id: row.id, slug: row.slug, name: row.name, description: row.description,
    visibility: row.visibility, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at)
  };
}
function mapMembership(row: MembershipRow): GroupMembership {
  return {
    groupId: row.group_id,
    userId: row.member_subject,
    role: row.member_role === "admin" ? "moderator" : row.member_role,
    status: row.membership_state === "suspended" ? "banned" : row.membership_state,
    ...(row.created_at ? { joinedAt: iso(row.created_at) } : {})
  };
}
function page<T>(rows: readonly T[], limit: number, cursor: (row: T) => string): Page<T> {
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return { items, ...(hasMore && items.length ? { nextCursor: cursor(items[items.length - 1]) } : {}) };
}

const VISIBLE_POST = `(
  p.author_subject = $ACTOR
  or (
    p.visibility <> 'private'
    and (author.visibility = 'public' or exists (
      select 1 from connect.follows f
      where f.follower_subject = $ACTOR and f.followed_subject = p.author_subject and f.state = 'accepted'
    ))
    and (p.visibility = 'public' or exists (
      select 1 from connect.follows f
      where f.follower_subject = $ACTOR and f.followed_subject = p.author_subject and f.state = 'accepted'
    ))
  )
)`;
const NOT_BLOCKED = `not exists (
  select 1 from connect.blocks b
  where (b.blocker_subject = $ACTOR and b.blocked_subject = p.author_subject)
     or (b.blocker_subject = p.author_subject and b.blocked_subject = $ACTOR)
)`;

// The remaining repository implementation is preserved below.

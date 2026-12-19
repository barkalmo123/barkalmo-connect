import type { ConnectDatabase } from "./contracts";
import type {
  BookmarkRepository, CommunityRepository, Page, PageRequest, RepostRepository, RequestActor
} from "../social/repositories";
import type { GroupMembership, SocialBookmark, SocialGroup, SocialRepost } from "../social/types";

interface BookmarkRow extends Record<string, unknown> {
  post_id: string; owner_subject: string; created_at: string | Date;
}
interface RepostRow extends Record<string, unknown> {
  post_id: string; actor_subject: string; created_at: string | Date;
}
interface GroupRow extends Record<string, unknown> {
  id: string; slug: string; name: string; description: string; visibility: "public" | "private";
  created_at: string | Date; updated_at: string | Date;
}
interface MembershipRow extends Record<string, unknown> {
  group_id: string; user_subject: string; role: GroupMembership["role"];
  status: GroupMembership["status"]; joined_at: string | Date | null;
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
  return { postId: row.post_id, ownerId: row.owner_subject, createdAt: iso(row.created_at) };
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
    groupId: row.group_id, userId: row.user_subject, role: row.role, status: row.status,
    ...(row.joined_at ? { joinedAt: iso(row.joined_at) } : {})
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
      where f.follower_subject = $ACTOR and f.followed_subject = p.author_subject and f.status = 'accepted'
    ))
    and (p.visibility = 'public' or exists (
      select 1 from connect.follows f
      where f.follower_subject = $ACTOR and f.followed_subject = p.author_subject and f.status = 'accepted'
    ))
  )
)`;
const NOT_BLOCKED = `not exists (
  select 1 from connect.blocks b
  where (b.blocker_subject = $ACTOR and b.blocked_subject = p.author_subject)
     or (b.blocker_subject = p.author_subject and b.blocked_subject = $ACTOR)
)`;

/** Bookmarks are private to their owner and never expose inaccessible source posts. */
export class SqlBookmarkRepository implements BookmarkRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async listOwn(actor: RequestActor, request: PageRequest): Promise<Page<SocialBookmark>> {
    checkPage(request);
    const cursor = parseCursor(request.cursor);
    const values: unknown[] = [actor.subject, request.limit + 1];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (b.created_at, b.post_id) < ($3::timestamptz, $4::uuid)";
    }
    const result = await this.db.query<BookmarkRow>({
      text: `select b.post_id, b.owner_subject, b.created_at
            from connect.bookmarks b
            join connect.posts p on p.id = b.post_id
            join connect.profiles author on author.central_subject = p.author_subject
            where b.owner_subject = $1
              and ${VISIBLE_POST.replaceAll("$ACTOR", "$1")}
              and ${NOT_BLOCKED.replaceAll("$ACTOR", "$1")}
              ${cursorSql}
            order by b.created_at desc, b.post_id desc limit $2`,
      values
    });
    return page(result.rows.map(mapBookmark), request.limit, row => iso(row.created_at) + "~" + row.post_id);
  }

  async add(actor: RequestActor, postId: string): Promise<SocialBookmark> {
    const result = await this.db.query<BookmarkRow>({
      text: `insert into connect.bookmarks (post_id, owner_subject)
            select p.id, $2
            from connect.posts p
            join connect.profiles author on author.central_subject = p.author_subject
            where p.id = $1::uuid
              and ${VISIBLE_POST.replaceAll("$ACTOR", "$2")}
              and ${NOT_BLOCKED.replaceAll("$ACTOR", "$2")}
            on conflict (post_id, owner_subject) do nothing
            returning post_id, owner_subject, created_at`,
      values: [postId, actor.subject]
    });
    if (result.rows[0]) return mapBookmark(result.rows[0]);
    const existing = await this.db.query<BookmarkRow>({
      text: "select post_id, owner_subject, created_at from connect.bookmarks where post_id = $1::uuid and owner_subject = $2",
      values: [postId, actor.subject]
    });
    if (existing.rows[0]) return mapBookmark(existing.rows[0]);
    throw new Error("Post is unavailable");
  }

  async remove(actor: RequestActor, postId: string): Promise<void> {
    await this.db.query({
      text: "delete from connect.bookmarks where post_id = $1::uuid and owner_subject = $2",
      values: [postId, actor.subject]
    });
  }
}

/** Reposts are idempotent and only allowed for public, discoverable source posts. */
export class SqlRepostRepository implements RepostRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async listOwn(actor: RequestActor, request: PageRequest): Promise<Page<SocialRepost>> {
    checkPage(request);
    const cursor = parseCursor(request.cursor);
    const values: unknown[] = [actor.subject, request.limit + 1];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (r.created_at, r.post_id) < ($3::timestamptz, $4::uuid)";
    }
    const result = await this.db.query<RepostRow>({
      text: `select r.post_id, r.actor_subject, r.created_at
            from connect.reposts r
            join connect.posts p on p.id = r.post_id
            join connect.profiles author on author.central_subject = p.author_subject
            where r.actor_subject = $1 and p.visibility = 'public'
              and (author.visibility = 'public' or exists (
                select 1 from connect.follows f where f.follower_subject = $1
                  and f.followed_subject = p.author_subject and f.status = 'accepted'
              ))
              and ${NOT_BLOCKED.replaceAll("$ACTOR", "$1")}
              ${cursorSql}
            order by r.created_at desc, r.post_id desc limit $2`,
      values
    });
    return page(result.rows.map(mapRepost), request.limit, row => iso(row.created_at) + "~" + row.post_id);
  }

  async create(actor: RequestActor, postId: string): Promise<SocialRepost> {
    const result = await this.db.query<RepostRow>({
      text: `insert into connect.reposts (post_id, actor_subject)
            select p.id, $2 from connect.posts p
            join connect.profiles author on author.central_subject = p.author_subject
            where p.id = $1::uuid and p.visibility = 'public'
              and (author.visibility = 'public' or exists (
                select 1 from connect.follows f where f.follower_subject = $2
                  and f.followed_subject = p.author_subject and f.status = 'accepted'
              ))
              and ${NOT_BLOCKED.replaceAll("$ACTOR", "$2")}
            on conflict (post_id, actor_subject) do nothing
            returning post_id, actor_subject, created_at`,
      values: [postId, actor.subject]
    });
    if (result.rows[0]) return mapRepost(result.rows[0]);
    const existing = await this.db.query<RepostRow>({
      text: "select post_id, actor_subject, created_at from connect.reposts where post_id = $1::uuid and actor_subject = $2",
      values: [postId, actor.subject]
    });
    if (existing.rows[0]) return mapRepost(existing.rows[0]);
    throw new Error("Post is unavailable for reposting");
  }

  async remove(actor: RequestActor, postId: string): Promise<void> {
    await this.db.query({
      text: "delete from connect.reposts where post_id = $1::uuid and actor_subject = $2",
      values: [postId, actor.subject]
    });
  }
}

export class SqlCommunityRepository implements CommunityRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async listDiscoverable(actor: RequestActor, request: PageRequest): Promise<Page<SocialGroup>> {
    checkPage(request);
    const cursor = parseCursor(request.cursor);
    const values: unknown[] = [actor.subject, request.limit + 1];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (g.created_at, g.id) < ($3::timestamptz, $4::uuid)";
    }
    const result = await this.db.query<GroupRow>({
      text: `select g.id, g.slug, g.name, g.description, g.visibility, g.created_at, g.updated_at
            from connect.communities g
            where (g.visibility = 'public' or exists (
              select 1 from connect.community_members m
              where m.group_id = g.id and m.user_subject = $1
                and m.status in ('active','pending')
            ))
            ${cursorSql}
            order by g.created_at desc, g.id desc limit $2`,
      values
    });
    return page(result.rows.map(mapGroup), request.limit, row => iso(row.created_at) + "~" + row.id);
  }

  async getVisible(actor: RequestActor, groupId: string): Promise<SocialGroup | null> {
    const result = await this.db.query<GroupRow>({
      text: `select g.id, g.slug, g.name, g.description, g.visibility, g.created_at, g.updated_at
            from connect.communities g
            where g.id = $1::uuid and (g.visibility = 'public' or exists (
              select 1 from connect.community_members m
              where m.group_id = g.id and m.user_subject = $2 and m.status = 'active'
            )) limit 1`,
      values: [groupId, actor.subject]
    });
    return result.rows[0] ? mapGroup(result.rows[0]) : null;
  }

  async create(actor: RequestActor, input: {
    name: string; slug: string; description: string; visibility: SocialGroup["visibility"];
  }): Promise<SocialGroup> {
    const name = input.name.trim(), slug = input.slug.trim().toLowerCase(), description = input.description.trim();
    if (name.length < 2 || name.length > 80) throw new TypeError("community name must be 2 to 80 characters");
    if (!/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/.test(slug)) throw new TypeError("community slug is invalid");
    if (description.length > 1000) throw new TypeError("community description is too long");
    return this.db.transaction(async tx => {
      const inserted = await tx.query<GroupRow>({
        text: `insert into connect.communities (slug, name, description, visibility, created_by_subject)
              values ($1, $2, $3, $4, $5)
              returning id, slug, name, description, visibility, created_at, updated_at`,
        values: [slug, name, description, input.visibility, actor.subject]
      });
      if (!inserted.rows[0]) throw new Error("Community creation failed");
      const group = inserted.rows[0];
      await tx.query({
        text: `insert into connect.community_members (group_id, user_subject, role, status, joined_at)
              values ($1::uuid, $2, 'owner', 'active', now())`,
        values: [group.id, actor.subject]
      });
      return mapGroup(group);
    });
  }

  async join(actor: RequestActor, groupId: string): Promise<GroupMembership> {
    const result = await this.db.query<MembershipRow>({
      text: `insert into connect.community_members as existing_member
              (group_id, user_subject, role, status, joined_at)
            select g.id, $2, 'member',
              case when g.visibility = 'public' then 'active' else 'pending' end,
              case when g.visibility = 'public' then now() else null end
            from connect.communities g where g.id = $1::uuid
            on conflict (group_id, user_subject)
            do update set status = case
              when existing_member.status = 'left'
                then case when (select visibility from connect.communities where id = existing_member.group_id) = 'public' then 'active' else 'pending' end
              else existing_member.status end
            returning group_id, user_subject, role, status, joined_at`,
      values: [groupId, actor.subject]
    });
    if (!result.rows[0]) throw new Error("Community was not found");
    return mapMembership(result.rows[0]);
  }

  async leave(actor: RequestActor, groupId: string): Promise<void> {
    const result = await this.db.query({
      text: `update connect.community_members
            set status = 'left', joined_at = null
            where group_id = $1::uuid and user_subject = $2 and role <> 'owner'`,
      values: [groupId, actor.subject]
    });
    if (!result.rowCount) throw new Error("Membership was not found or owner cannot leave without transferring ownership");
  }

  async listMembers(actor: RequestActor, groupId: string, request: PageRequest): Promise<Page<GroupMembership>> {
    checkPage(request);
    const cursor = parseCursor(request.cursor);
    const values: unknown[] = [groupId, actor.subject, request.limit + 1];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (m.joined_at, m.user_subject) > ($4::timestamptz, $5)";
    }
    const result = await this.db.query<MembershipRow>({
      text: `select m.group_id, m.user_subject, m.role, m.status, m.joined_at
            from connect.community_members m
            join connect.communities g on g.id = m.group_id
            where m.group_id = $1::uuid and m.status = 'active'
              and (g.visibility = 'public' or exists (
                select 1 from connect.community_members viewer
                where viewer.group_id = g.id and viewer.user_subject = $2 and viewer.status = 'active'
              ))
              ${cursorSql}
            order by m.joined_at asc nulls last, m.user_subject asc limit $3`,
      values
    });
    return page(result.rows.map(mapMembership), request.limit, row => (row.joined_at ? iso(row.joined_at) : "") + "~" + row.user_subject);
  }
}

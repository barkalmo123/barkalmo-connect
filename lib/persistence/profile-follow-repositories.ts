import type { ConnectDatabase } from "./contracts";
import type { FollowRepository, Page, PageRequest, ProfileRepository, RequestActor } from "../social/repositories";
import type { FollowRelationship, SocialProfile } from "../social/types";

interface ProfileRow extends Record<string, unknown> {
  central_subject: string;
  handle: string;
  display_name: string;
  bio: string | null;
  avatar_object_key: string | null;
  visibility: "public" | "private";
  created_at: string | Date;
  updated_at: string | Date;
}
interface FollowRow extends Record<string, unknown> {
  follower_subject: string;
  followed_subject: string;
  state: "pending" | "accepted";
  created_at: string | Date;
}

function iso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function mapProfile(row: ProfileRow): SocialProfile {
  return {
    id: row.central_subject,
    handle: row.handle,
    displayName: row.display_name,
    ...(row.bio === null ? {} : { bio: row.bio }),
    ...(row.avatar_object_key === null ? {} : { avatarObjectKey: row.avatar_object_key }),
    visibility: row.visibility,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at)
  };
}
function mapFollow(row: FollowRow): FollowRelationship {
  return {
    followerId: row.follower_subject,
    followedId: row.followed_subject,
    status: row.state,
    createdAt: iso(row.created_at)
  };
}
function parseCursor(cursor?: string): { at: string; subject: string } | undefined {
  if (!cursor) return undefined;
  const split = cursor.indexOf("~");
  if (split < 1) throw new TypeError("cursor is invalid");
  const at = cursor.slice(0, split);
  const subject = cursor.slice(split + 1);
  if (!Number.isFinite(Date.parse(at)) || !subject || subject.length > 512) {
    throw new TypeError("cursor is invalid");
  }
  return { at: new Date(at).toISOString(), subject };
}
function pageFromRows<T extends { createdAt: string; followerId?: string; followedId?: string }>(
  rows: readonly T[], limit: number, subjectField: "followerId" | "followedId"
): Page<T> {
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    ...(hasMore && last ? { nextCursor: last.createdAt + "~" + last[subjectField] } : {})
  };
}

/**
 * SQL adapter for the first two Connect repositories.
 * It is intentionally inert until supplied a server-only ConnectDatabase
 * implementation connected exclusively to the reviewed connect schema.
 */
export class SqlProfileRepository implements ProfileRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async getById(actor: RequestActor, profileId: string): Promise<SocialProfile | null> {
    const result = await this.db.query<ProfileRow>({
      text: `select p.central_subject, p.handle, p.display_name, p.bio, avatar.object_key as avatar_object_key,
                   p.visibility, p.created_at, p.updated_at
            from connect.profiles p
            left join connect.media_assets avatar on avatar.id = p.avatar_media_id
            where p.central_subject = $1
              and (p.visibility = 'public' or p.central_subject = $2
                   or exists (
                     select 1 from connect.follows f
                     where f.follower_subject = $2
                       and f.followed_subject = p.central_subject
                       and f.state = 'accepted'
                   ))
              and not exists (
                select 1 from connect.blocks b
                where (b.blocker_subject = $2 and b.blocked_subject = p.central_subject)
                   or (b.blocker_subject = p.central_subject and b.blocked_subject = $2)
              )
            limit 1`,
      values: [profileId, actor.subject]
    });
    return result.rows[0] ? mapProfile(result.rows[0]) : null;
  }

  async getByHandle(actor: RequestActor, handle: string): Promise<SocialProfile | null> {
    const result = await this.db.query<ProfileRow>({
      text: `select p.central_subject, p.handle, p.display_name, p.bio, avatar.object_key as avatar_object_key,
                   p.visibility, p.created_at, p.updated_at
            from connect.profiles p
            left join connect.media_assets avatar on avatar.id = p.avatar_media_id
            where p.handle = $1
              and (p.visibility = 'public' or p.central_subject = $2
                   or exists (
                     select 1 from connect.follows f
                     where f.follower_subject = $2
                       and f.followed_subject = p.central_subject
                       and f.state = 'accepted'
                   ))
              and not exists (
                select 1 from connect.blocks b
                where (b.blocker_subject = $2 and b.blocked_subject = p.central_subject)
                   or (b.blocker_subject = p.central_subject and b.blocked_subject = $2)
              )
            limit 1`,
      values: [handle, actor.subject]
    });
    return result.rows[0] ? mapProfile(result.rows[0]) : null;
  }

  async updateOwn(actor: RequestActor, patch: {
    displayName?: string; bio?: string; visibility?: SocialProfile["visibility"]; avatarObjectKey?: string | null;
  }): Promise<SocialProfile> {
    const columns: string[] = [];
    const values: unknown[] = [];
    const add = (column: string, value: unknown) => {
      values.push(value);
      columns.push(column + (column === "avatar_media_id" ? "" : " = $" + values.length));
    };
    if (patch.displayName !== undefined) add("display_name", patch.displayName);
    if (patch.bio !== undefined) add("bio", patch.bio);
    if (patch.visibility !== undefined) add("visibility", patch.visibility);
    if (patch.avatarObjectKey !== undefined) {
      values.push(patch.avatarObjectKey, actor.subject);
      columns.push("avatar_media_id = (select id from connect.media_assets where object_key = $" + (values.length - 1) + " and owner_subject = $" + values.length + " and scan_status = 'clean')");
    }
    if (columns.length === 0) throw new TypeError("At least one profile field is required");
    values.push(actor.subject);
    const result = await this.db.query<ProfileRow>({
      text: `update connect.profiles set ${columns.join(", ")}, updated_at = now()
            where central_subject = $${values.length}
            returning central_subject, handle, display_name, bio,
                      (select object_key from connect.media_assets where id = avatar_media_id) as avatar_object_key,
                      visibility, created_at, updated_at`,
      values
    });
    if (!result.rows[0]) throw new Error("Connect profile was not found");
    return mapProfile(result.rows[0]);
  }
}

export class SqlFollowRepository implements FollowRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async follow(actor: RequestActor, targetUserId: string): Promise<FollowRelationship> {
    if (actor.subject === targetUserId) throw new TypeError("A user cannot follow themselves");
    const result = await this.db.query<FollowRow>({
      text: `insert into connect.follows as existing_follow (follower_subject, followed_subject, state)
            select $1, p.central_subject,
                   case when p.visibility = 'public' then 'accepted' else 'pending' end
            from connect.profiles p
            where p.central_subject = $2
              and not exists (
                select 1 from connect.blocks b
                where (b.blocker_subject = $1 and b.blocked_subject = p.central_subject)
                   or (b.blocker_subject = p.central_subject and b.blocked_subject = $1)
              )
            on conflict (follower_subject, followed_subject)
            do update set state = existing_follow.state
            returning follower_subject, followed_subject, state, created_at`,
      values: [actor.subject, targetUserId]
    });
    if (!result.rows[0]) throw new Error("Target Connect profile was not found");
    return mapFollow(result.rows[0]);
  }

  async unfollow(actor: RequestActor, targetUserId: string): Promise<void> {
    await this.db.query({
      text: "delete from connect.follows where follower_subject = $1 and followed_subject = $2",
      values: [actor.subject, targetUserId]
    });
  }

  async listFollowers(actor: RequestActor, profileId: string, page: PageRequest): Promise<Page<FollowRelationship>> {
    return this.list(actor, profileId, page, "followers");
  }

  async listFollowing(actor: RequestActor, profileId: string, page: PageRequest): Promise<Page<FollowRelationship>> {
    return this.list(actor, profileId, page, "following");
  }

  private async list(
    actor: RequestActor, profileId: string, page: PageRequest, direction: "followers" | "following"
  ): Promise<Page<FollowRelationship>> {
    if (!Number.isInteger(page.limit) || page.limit < 1 || page.limit > 100) {
      throw new TypeError("page limit must be between 1 and 100");
    }
    const cursor = parseCursor(page.cursor);
    const isFollowers = direction === "followers";
    const ownerColumn = isFollowers ? "followed_subject" : "follower_subject";
    const peerColumn = isFollowers ? "follower_subject" : "followed_subject";
    const values: unknown[] = [profileId, actor.subject, page.limit + 1];
    let cursorClause = "";
    if (cursor) {
      values.push(cursor.at, cursor.subject);
      cursorClause = `and (f.created_at, f.${peerColumn}) < ($4::timestamptz, $5::text)`;
    }
    const result = await this.db.query<FollowRow>({
      text: `select f.follower_subject, f.followed_subject, f.state, f.created_at
            from connect.follows f
            join connect.profiles owner on owner.central_subject = f.${ownerColumn}
            where f.${ownerColumn} = $1
              and (owner.visibility = 'public' or $2 = owner.central_subject
                   or exists (
                     select 1 from connect.follows viewer_follow
                     where viewer_follow.follower_subject = $2
                       and viewer_follow.followed_subject = owner.central_subject
                       and viewer_follow.state = 'accepted'
                   ))
              and not exists (
                select 1 from connect.blocks b
                where (b.blocker_subject = $2 and b.blocked_subject = owner.central_subject)
                   or (b.blocker_subject = owner.central_subject and b.blocked_subject = $2)
              )
              ${cursorClause}
            order by f.created_at desc, f.${peerColumn} desc
            limit $3`,
      values
    });
    return pageFromRows(result.rows.map(mapFollow), page.limit, isFollowers ? "followerId" : "followedId");
  }
}

import type { ConnectDatabase } from "./contracts";
import type {
  CommentRepository, FeedRepository, Page, PageRequest, ReactionRepository, RequestActor
} from "../social/repositories";
import type { SocialComment, SocialPost, SocialReaction } from "../social/types";

interface PostRow extends Record<string, unknown> {
  id: string; author_subject: string; body: string;
  visibility: "public" | "followers" | "private";
  media_ids: string[] | null; created_at: string | Date; updated_at: string | Date;
}
interface CommentRow extends Record<string, unknown> {
  id: string; post_id: string; author_subject: string; parent_comment_id: string | null;
  body: string; created_at: string | Date;
}
interface ReactionRow extends Record<string, unknown> {
  post_id: string; actor_subject: string;
  kind: SocialReaction["kind"]; created_at: string | Date;
}
function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function mapPost(row: PostRow): SocialPost {
  return {
    id: row.id, authorId: row.author_subject, body: row.body,
    visibility: row.visibility, mediaIds: row.media_ids ?? [],
    createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at)
  };
}
function mapComment(row: CommentRow): SocialComment {
  return {
    id: row.id, postId: row.post_id, authorId: row.author_subject,
    ...(row.parent_comment_id ? { parentCommentId: row.parent_comment_id } : {}),
    body: row.body, createdAt: toIso(row.created_at)
  };
}
function mapReaction(row: ReactionRow): SocialReaction {
  return {
    postId: row.post_id, actorId: row.actor_subject,
    kind: row.kind, createdAt: toIso(row.created_at)
  };
}
function cursorParts(cursor?: string): { at: string; id: string } | undefined {
  if (!cursor) return undefined;
  const index = cursor.indexOf("~");
  if (index <= 0) throw new TypeError("cursor is invalid");
  const at = cursor.slice(0, index), id = cursor.slice(index + 1);
  if (!Number.isFinite(Date.parse(at)) || !id || id.length > 128) throw new TypeError("cursor is invalid");
  return { at: new Date(at).toISOString(), id };
}
function makePage<T>(rows: readonly T[], limit: number, cursorOf: (row: T) => string): Page<T> {
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return {
    items,
    ...(hasMore && items.length ? { nextCursor: cursorOf(items[items.length - 1]) } : {})
  };
}
function assertPage(page: PageRequest): void {
  if (!Number.isInteger(page.limit) || page.limit < 1 || page.limit > 100) {
    throw new TypeError("page limit must be between 1 and 100");
  }
}

/** SQL adapters. Requires the reviewed connect schema and server-only DB driver. */
export class SqlFeedRepository implements FeedRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async listVisible(actor: RequestActor, page: PageRequest): Promise<Page<SocialPost>> {
    assertPage(page);
    const cursor = cursorParts(page.cursor);
    const values: unknown[] = [actor.subject, page.limit + 1];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (p.created_at, p.id) < ($3::timestamptz, $4::uuid)";
    }
    const result = await this.db.query<PostRow>({
      text: `select p.id, p.author_subject, p.body, p.visibility,
                   coalesce(array_agg(pm.media_id order by pm.position) filter (where pm.media_id is not null), '{}') as media_ids,
                   p.created_at, p.updated_at
            from connect.posts p
            left join connect.post_media pm on pm.post_id = p.id
            join connect.profiles author on author.central_subject = p.author_subject
            where (p.moderation_state = 'approved' or p.author_subject = $1) and (
              p.author_subject = $1
              or (
                p.visibility <> 'private'
                and (author.visibility = 'public' or exists (
                  select 1 from connect.follows vf
                  where vf.follower_subject = $1 and vf.followed_subject = p.author_subject
                    and vf.state = 'accepted'
                ))
                and (p.visibility = 'public' or exists (
                  select 1 from connect.follows pf
                  where pf.follower_subject = $1 and pf.followed_subject = p.author_subject
                    and pf.state = 'accepted'
                ))
              )
            )
            and not exists (
              select 1 from connect.blocks b
              where (b.blocker_subject = $1 and b.blocked_subject = p.author_subject)
                 or (b.blocker_subject = p.author_subject and b.blocked_subject = $1)
            )
            ${cursorSql}
            group by p.id, p.author_subject, p.body, p.visibility, p.created_at, p.updated_at
            order by p.created_at desc, p.id desc
            limit $2`,
      values
    });
    return makePage(result.rows.map(mapPost), page.limit, row => row.createdAt + "~" + row.id);
  }

  async create(actor: RequestActor, input: {
    body: string; visibility: SocialPost["visibility"]; mediaIds: readonly string[];
  }): Promise<SocialPost> {
    if (!input.body.trim() || input.body.length > 5000) throw new TypeError("post body must contain 1 to 5000 characters");
    if (input.mediaIds.length > 10 || new Set(input.mediaIds).size !== input.mediaIds.length) {
      throw new TypeError("post media list is invalid");
    }
    return this.db.transaction(async tx => {
      if (input.mediaIds.length) {
        const media = await tx.query<{ id: string } & Record<string, unknown>>({
          text: `select id from connect.media_assets
                where owner_subject = $1 and id = any($2::uuid[])
                  and scan_status = 'clean'`,
          values: [actor.subject, input.mediaIds]
        });
        if (media.rowCount !== input.mediaIds.length) throw new Error("One or more media assets are unavailable");
      }
      const inserted = await tx.query<PostRow>({
        text: `insert into connect.posts (author_subject, body, visibility, moderation_state)
              values ($1, $2, $3, 'pending')
              returning id, author_subject, body, visibility, created_at, updated_at,
                '[]'::uuid[] as media_ids`,
        values: [actor.subject, input.body.trim(), input.visibility]
      });
      if (!inserted.rows[0]) throw new Error("Post creation failed");
      if (input.mediaIds.length) {
        await tx.query({
          text: `insert into connect.post_media (post_id, media_id, position)
                select $1::uuid, media_id, ordinality - 1
                from unnest($2::uuid[]) with ordinality as media(media_id, ordinality)`,
          values: [inserted.rows[0].id, input.mediaIds]
        });
      }
      return { ...mapPost(inserted.rows[0]), mediaIds: input.mediaIds };
    });
  }

  async deleteOwn(actor: RequestActor, postId: string): Promise<void> {
    const result = await this.db.query({
      text: "delete from connect.posts where id = $1::uuid and author_subject = $2",
      values: [postId, actor.subject]
    });
    if (!result.rowCount) throw new Error("Post was not found");
  }
}

export class SqlCommentRepository implements CommentRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async listForPost(actor: RequestActor, postId: string, page: PageRequest): Promise<Page<SocialComment>> {
    assertPage(page);
    const cursor = cursorParts(page.cursor);
    const values: unknown[] = [postId, actor.subject, page.limit + 1];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (c.created_at, c.id) > ($4::timestamptz, $5::uuid)";
    }
    const result = await this.db.query<CommentRow>({
      text: `select c.id, c.post_id, c.author_subject, c.parent_comment_id, c.body, c.created_at
            from connect.comments c
            join connect.posts p on p.id = c.post_id
            join connect.profiles author on author.central_subject = p.author_subject
            where c.post_id = $1::uuid
              and (p.moderation_state = 'approved' or p.author_subject = $2)
              and (
                p.author_subject = $2
                or (
                  p.visibility <> 'private'
                  and (author.visibility = 'public' or exists (
                    select 1 from connect.follows f
                    where f.follower_subject = $2 and f.followed_subject = p.author_subject
                      and f.state = 'accepted'
                  ))
                  and (p.visibility = 'public' or exists (
                    select 1 from connect.follows f
                    where f.follower_subject = $2 and f.followed_subject = p.author_subject
                      and f.state = 'accepted'
                  ))
                )
              )
              and not exists (
                select 1 from connect.blocks b
                where (b.blocker_subject = $2 and b.blocked_subject = p.author_subject)
                   or (b.blocker_subject = p.author_subject and b.blocked_subject = $2)
              )
              and (c.moderation_state = 'approved' or c.author_subject = $2)
              ${cursorSql}
            order by c.created_at asc, c.id asc
            limit $3`,
      values
    });
    return makePage(result.rows.map(mapComment), page.limit, row => row.createdAt + "~" + row.id);
  }

  async create(actor: RequestActor, input: { postId: string; parentCommentId?: string; body: string }): Promise<SocialComment> {
    if (!input.body.trim() || input.body.length > 2000) throw new TypeError("comment body must contain 1 to 2000 characters");
    const result = await this.db.query<CommentRow>({
      text: `insert into connect.comments (post_id, author_subject, parent_comment_id, body)
            select p.id, $2, parent.id, $4
            from connect.posts p
            join connect.profiles author on author.central_subject = p.author_subject
            left join connect.comments parent
              on parent.id = $3::uuid and parent.post_id = p.id
            where p.id = $1::uuid
              and (p.moderation_state = 'approved' or p.author_subject = $2)
              and ($3::uuid is null or parent.id is not null)
              and (parent.id is null or parent.moderation_state = 'approved' or parent.author_subject = $2)
              and (
                p.author_subject = $2
                or (
                  p.visibility <> 'private'
                  and (author.visibility = 'public' or exists (
                    select 1 from connect.follows f
                    where f.follower_subject = $2 and f.followed_subject = p.author_subject
                      and f.state = 'accepted'
                  ))
                  and (p.visibility = 'public' or exists (
                    select 1 from connect.follows f
                    where f.follower_subject = $2 and f.followed_subject = p.author_subject
                      and f.state = 'accepted'
                  ))
                )
              )
              and not exists (
                select 1 from connect.blocks b
                where (b.blocker_subject = $2 and b.blocked_subject = p.author_subject)
                   or (b.blocker_subject = p.author_subject and b.blocked_subject = $2)
              )
            returning id, post_id, author_subject, parent_comment_id, body, created_at`,
      values: [input.postId, actor.subject, input.parentCommentId ?? null, input.body.trim()]
    });
    if (!result.rows[0]) throw new Error("Post is unavailable or parent comment is invalid");
    return mapComment(result.rows[0]);
  }

  async deleteOwn(actor: RequestActor, commentId: string): Promise<void> {
    const result = await this.db.query({
      text: "delete from connect.comments where id = $1::uuid and author_subject = $2",
      values: [commentId, actor.subject]
    });
    if (!result.rowCount) throw new Error("Comment was not found");
  }
}

export class SqlReactionRepository implements ReactionRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async set(actor: RequestActor, input: { postId: string; kind: SocialReaction["kind"] }): Promise<SocialReaction> {
    const result = await this.db.query<ReactionRow>({
      text: `insert into connect.reactions as existing_reaction (post_id, actor_subject, reaction_kind)
            select p.id, $2, $3
            from connect.posts p
            join connect.profiles author on author.central_subject = p.author_subject
            where p.id = $1::uuid
              and (p.moderation_state = 'approved' or p.author_subject = $2)
              and (
                p.author_subject = $2
                or (
                  p.visibility <> 'private'
                  and (author.visibility = 'public' or exists (
                    select 1 from connect.follows f
                    where f.follower_subject = $2 and f.followed_subject = p.author_subject
                      and f.state = 'accepted'
                  ))
                  and (p.visibility = 'public' or exists (
                    select 1 from connect.follows f
                    where f.follower_subject = $2 and f.followed_subject = p.author_subject
                      and f.state = 'accepted'
                  ))
                )
              )
              and not exists (
                select 1 from connect.blocks b
                where (b.blocker_subject = $2 and b.blocked_subject = p.author_subject)
                   or (b.blocker_subject = p.author_subject and b.blocked_subject = $2)
              )
            on conflict (post_id, actor_subject)
            do update set reaction_kind = excluded.reaction_kind
            returning post_id, actor_subject, reaction_kind as kind, created_at`,
      values: [input.postId, actor.subject, input.kind]
    });
    if (!result.rows[0]) throw new Error("Post is unavailable");
    return mapReaction(result.rows[0]);
  }

  async remove(actor: RequestActor, postId: string): Promise<void> {
    await this.db.query({
      text: "delete from connect.reactions where post_id = $1::uuid and actor_subject = $2",
      values: [postId, actor.subject]
    });
  }
}

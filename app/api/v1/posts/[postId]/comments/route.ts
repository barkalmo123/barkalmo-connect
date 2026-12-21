import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function fail(message: string, status: number, code?: string) {
  return NextResponse.json({ error: message, ...(code ? { code } : {}) }, {
    status, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" }
  });
}
function session(request: NextRequest) {
  return openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
}
function sameOrigin(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return false;
  const site = request.headers.get("sec-fetch-site");
  return !site || site === "same-origin" || site === "none";
}
type Context = { params: Promise<{ postId: string }> };

export async function GET(request: NextRequest, context: Context) {
  const identity = session(request);
  if (!identity) return fail("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");
  const { postId } = await context.params;
  if (!UUID.test(postId)) return fail("Post identifier is invalid.", 400);
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "30");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return fail("Limit must be between 1 and 50.", 400);
  try {
    const result = await getConnectPool().query(
      `select c.id, c.post_id as "postId", case when coalesce(aps.anonymous_mode,false) and c.author_subject <> $2 then null else c.author_subject end as "authorSubject",
              case when coalesce(aps.anonymous_mode,false) and c.author_subject <> $2 then 'anonymous' else a.handle end as "authorHandle",
              case when coalesce(aps.anonymous_mode,false) and c.author_subject <> $2 then aps.anonymous_display_name else a.display_name end as "authorDisplayName",
              c.parent_comment_id as "parentCommentId", c.body,
              c.created_at as "createdAt"
       from connect.comments c
       join connect.posts p on p.id = c.post_id
       join connect.profiles post_author on post_author.central_subject = p.author_subject
       join connect.profiles a on a.central_subject = c.author_subject
       left join connect.profile_settings aps on aps.central_subject = c.author_subject
       where c.post_id = $1::uuid
         and (p.moderation_state = 'approved' or p.author_subject = $2)
         and (
           p.author_subject = $2
           or (
             p.visibility <> 'private'
             and (post_author.visibility = 'public' or exists (
               select 1 from connect.follows f where f.follower_subject = $2
                 and f.followed_subject = p.author_subject and f.state = 'accepted'
             ))
             and (p.visibility = 'public' or exists (
               select 1 from connect.follows f where f.follower_subject = $2
                 and f.followed_subject = p.author_subject and f.state = 'accepted'
             ))
           )
         )
         and not exists (
           select 1 from connect.blocks b
           where (b.blocker_subject = $2 and b.blocked_subject = p.author_subject)
              or (b.blocker_subject = p.author_subject and b.blocked_subject = $2)
         )
         and (c.moderation_state = 'approved' or c.author_subject = $2)
       order by c.created_at asc, c.id asc limit $3`,
      [postId, identity.centralSubject, limit]
    );
    return NextResponse.json({ items: result.rows }, {
      headers: { "Cache-Control": "no-store", Vary: "Cookie" }
    });
  } catch {
    return fail("Comment storage is unavailable.", 503, "COMMENT_STORAGE_UNAVAILABLE");
  }
}

export async function POST(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return fail("Comment creation must come from this Connect site.", 403, "CROSS_ORIGIN_BLOCKED");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Content-Type must be application/json.", 415);
  const identity = session(request);
  if (!identity) return fail("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");
  const { postId } = await context.params;
  if (!UUID.test(postId)) return fail("Post identifier is invalid.", 400);
  let raw: string;
  try { raw = await request.text(); } catch { return fail("Invalid request body.", 400); }
  if (new TextEncoder().encode(raw).byteLength > 4096) return fail("Comment request is too large.", 413);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return fail("A valid JSON object is required.", 400); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail("A JSON object is required.", 400);
  const body = parsed as Record<string, unknown>;
  if (Object.keys(body).some(key => !["body", "parentCommentId"].includes(key))) return fail("Unsupported comment fields were supplied.", 400);
  if (typeof body.body !== "string" || !body.body.trim() || body.body.trim().length > 2000) return fail("Comment text must contain 1 to 2,000 characters.", 400);
  const parentId = body.parentCommentId ?? null;
  if (parentId !== null && (typeof parentId !== "string" || !UUID.test(parentId))) return fail("Parent comment identifier is invalid.", 400);

  try {
    const result = await getConnectPool().query(
      `insert into connect.comments (post_id, author_subject, parent_comment_id, body, moderation_state)
       select p.id, $2, parent.id, $4, 'pending'
       from connect.posts p
       join connect.profiles post_author on post_author.central_subject = p.author_subject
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
             and (post_author.visibility = 'public' or exists (
               select 1 from connect.follows f where f.follower_subject = $2
                 and f.followed_subject = p.author_subject and f.state = 'accepted'
             ))
             and (p.visibility = 'public' or exists (
               select 1 from connect.follows f where f.follower_subject = $2
                 and f.followed_subject = p.author_subject and f.state = 'accepted'
             ))
           )
         )
         and not exists (
           select 1 from connect.blocks b
           where (b.blocker_subject = $2 and b.blocked_subject = p.author_subject)
              or (b.blocker_subject = p.author_subject and b.blocked_subject = $2)
         )
       returning id, post_id as "postId", author_subject as "authorSubject",
                 parent_comment_id as "parentCommentId", body,
                 moderation_state as "moderationState", created_at as "createdAt"`,
      [postId, identity.centralSubject, parentId, body.body.trim()]
    );
    if (!result.rows[0]) return fail("Post is unavailable or parent comment is invalid.", 404, "POST_NOT_VISIBLE");
    return NextResponse.json({ comment: result.rows[0], publicationState: "pending_review" }, {
      status: 201, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" }
    });
  } catch {
    return fail("Comment creation failed.", 503, "COMMENT_CREATE_FAILED");
  }
}

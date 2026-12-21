import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KINDS = new Set(["like", "celebrate", "support", "insightful"]);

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

export async function POST(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return fail("Reaction changes must come from this Connect site.", 403, "CROSS_ORIGIN_BLOCKED");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Content-Type must be application/json.", 415);
  const identity = session(request);
  if (!identity) return fail("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");
  const { postId } = await context.params;
  if (!UUID.test(postId)) return fail("Post identifier is invalid.", 400);

  let raw: string;
  try { raw = await request.text(); } catch { return fail("Invalid request body.", 400); }
  if (new TextEncoder().encode(raw).byteLength > 1024) return fail("Reaction request is too large.", 413);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return fail("A valid JSON object is required.", 400); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail("A JSON object is required.", 400);
  const body = parsed as Record<string, unknown>;
  if (Object.keys(body).length !== 1 || typeof body.kind !== "string" || !KINDS.has(body.kind)) {
    return fail("Choose like, celebrate, support, or insightful.", 400);
  }

  try {
    const result = await getConnectPool().query(
      `insert into connect.reactions (post_id, actor_subject, reaction_kind)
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
               where f.follower_subject = $2 and f.followed_subject = p.author_subject and f.state = 'accepted'
             ))
             and (p.visibility = 'public' or exists (
               select 1 from connect.follows f
               where f.follower_subject = $2 and f.followed_subject = p.author_subject and f.state = 'accepted'
             ))
           )
         )
         and not exists (
           select 1 from connect.blocks b
           where (b.blocker_subject = $2 and b.blocked_subject = p.author_subject)
              or (b.blocker_subject = p.author_subject and b.blocked_subject = $2)
         )
       on conflict (post_id, actor_subject) do update set reaction_kind = excluded.reaction_kind
       returning post_id as "postId", actor_subject as "actorSubject",
                 reaction_kind as kind, created_at as "createdAt"`,
      [postId, identity.centralSubject, body.kind]
    );
    if (!result.rows[0]) return fail("Post is unavailable or not visible to this account.", 404, "POST_NOT_VISIBLE");
    return NextResponse.json({ reaction: result.rows[0] }, {
      headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" }
    });
  } catch {
    return fail("Reaction storage is unavailable.", 503, "REACTION_STORAGE_UNAVAILABLE");
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return fail("Reaction changes must come from this Connect site.", 403, "CROSS_ORIGIN_BLOCKED");
  const identity = session(request);
  if (!identity) return fail("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");
  const { postId } = await context.params;
  if (!UUID.test(postId)) return fail("Post identifier is invalid.", 400);
  try {
    await getConnectPool().query(
      "delete from connect.reactions where post_id = $1::uuid and actor_subject = $2",
      [postId, identity.centralSubject]
    );
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" } });
  } catch {
    return fail("Reaction storage is unavailable.", 503, "REACTION_STORAGE_UNAVAILABLE");
  }
}

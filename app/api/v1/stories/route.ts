import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (message: string, status: number, code?: string) => NextResponse.json(
  { error: message, ...(code ? { code } : {}) },
  { status, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" } }
);
const actor = (request: NextRequest) => openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
const sameOrigin = (request: NextRequest) => request.headers.get("origin") === request.nextUrl.origin
  && (!request.headers.get("sec-fetch-site") || ["same-origin", "none"].includes(request.headers.get("sec-fetch-site")!));

export async function GET(request: NextRequest) {
  const session = actor(request);
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "30");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return fail("Limit must be between 1 and 50.", 400);
  try {
    const result = await getConnectPool().query(
      `select s.id, s.owner_subject as "ownerSubject", p.handle, p.display_name as "displayName",
              s.media_id as "mediaId", s.caption, s.visibility, s.created_at as "createdAt",
              s.expires_at as "expiresAt",
              (select count(*)::int from connect.story_views v where v.story_id=s.id) as "viewCount"
       from connect.stories s
       join connect.profiles p on p.central_subject=s.owner_subject
       join connect.media_assets m on m.id=s.media_id and m.scan_status='clean'
       where s.expires_at>now()
         and (s.moderation_state='approved' or s.owner_subject=$1)
         and (s.owner_subject=$1
           or (s.visibility='public' and p.visibility='public')
           or (s.visibility='followers' and exists(
             select 1 from connect.follows f where f.follower_subject=$1
               and f.followed_subject=s.owner_subject and f.state='accepted'
           )))
         and not exists(select 1 from connect.blocks b where
           (b.blocker_subject=$1 and b.blocked_subject=s.owner_subject)
           or (b.blocker_subject=s.owner_subject and b.blocked_subject=$1))
       order by s.created_at desc limit $2`,
      [session?.centralSubject ?? null, limit]
    );
    return NextResponse.json({ stories: result.rows }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
  } catch {
    return fail("Stories are unavailable until Connect storage is configured.", 503, "STORIES_UNAVAILABLE");
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Stories must be created from Connect.", 403, "CROSS_ORIGIN_BLOCKED");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Content-Type must be application/json.", 415);
  const session = actor(request);
  if (!session) return fail("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");
  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw) > 4000) return fail("Story request is too large.", 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return fail("A valid JSON object is required.", 400); }
  if (Object.keys(body).some(key => !["mediaId", "caption", "visibility"].includes(key))) return fail("Unsupported story fields.", 400);
  const mediaId = typeof body.mediaId === "string" ? body.mediaId : "";
  const caption = typeof body.caption === "string" ? body.caption.trim() : "";
  const visibility = typeof body.visibility === "string" ? body.visibility : "followers";
  if (!UUID.test(mediaId) || caption.length > 1000 || !["public", "followers", "close_friends"].includes(visibility)) {
    return fail("Story media, caption or audience is invalid.", 400);
  }
  try {
    const result = await getConnectPool().query(
      `insert into connect.stories(owner_subject,media_id,caption,visibility,moderation_state)
       select $1,m.id,$3,$4,'pending'
       from connect.media_assets m
       where m.id=$2::uuid and m.owner_subject=$1 and m.scan_status='clean'
       returning id,media_id as "mediaId",caption,visibility,moderation_state as "moderationState",
                 created_at as "createdAt",expires_at as "expiresAt"`,
      [session.centralSubject, mediaId, caption, visibility]
    );
    if (!result.rowCount) return fail("Only media owned by your account and cleared by the scanner can be used in a story.", 409);
    return NextResponse.json({ story: result.rows[0], notice: "Story submitted for moderation. It will be visible after approval." }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Story could not be saved.", 503, "STORY_CREATE_FAILED");
  }
}

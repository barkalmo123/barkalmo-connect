import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const fail = (message: string, status: number, code?: string) => NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" } });
const actor = (r: NextRequest) => openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
const sameOrigin = (r: NextRequest) => r.headers.get("origin") === r.nextUrl.origin && (!r.headers.get("sec-fetch-site") || ["same-origin", "none"].includes(r.headers.get("sec-fetch-site")!));

export async function GET(request: NextRequest) {
  const session = actor(request);
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "30");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return fail("Limit must be between 1 and 50.", 400);
  try {
    const result = await getConnectPool().query(
      `select e.id,e.owner_subject as "ownerSubject",p.handle as "ownerHandle",p.display_name as "ownerDisplayName",
              e.title,e.description,e.event_type as "eventType",e.event_mode as "eventMode",
              e.location_label as "locationLabel",e.starts_at as "startsAt",e.ends_at as "endsAt",
              e.visibility,e.moderation_state as "moderationState",
              (select count(*)::int from connect.event_attendees a where a.event_id=e.id and a.response='going') as "goingCount",
              (select a.response from connect.event_attendees a where a.event_id=e.id and a.attendee_subject=$1) as "myResponse"
       from connect.events e join connect.profiles p on p.central_subject=e.owner_subject
       where (e.moderation_state='approved' and (e.visibility='public'
          or (e.visibility='followers' and exists(select 1 from connect.follows f
            where f.follower_subject=$1 and f.followed_subject=e.owner_subject and f.state='accepted')))
          or e.owner_subject=$1)
         and e.ends_at>now()
         and not exists(select 1 from connect.blocks b where
           (b.blocker_subject=$1 and b.blocked_subject=e.owner_subject)
           or (b.blocker_subject=e.owner_subject and b.blocked_subject=$1))
       order by e.starts_at asc limit $2`,
      [session?.centralSubject ?? null, limit]
    );
    return NextResponse.json({ events: result.rows }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
  } catch { return fail("Calendar is unavailable until Connect storage is configured.", 503, "CALENDAR_UNAVAILABLE"); }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Events must be created from Connect.", 403, "CROSS_ORIGIN_BLOCKED");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Content-Type must be application/json.", 415);
  const session = actor(request);
  if (!session) return fail("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");
  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw) > 12000) return fail("Event request is too large.", 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return fail("A valid JSON object is required.", 400); }
  const allowed = ["title","description","eventType","eventMode","locationLabel","startsAt","endsAt","visibility"];
  if (Object.keys(body).some(key => !allowed.includes(key))) return fail("Unsupported event fields.", 400);
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const eventType = typeof body.eventType === "string" ? body.eventType : "community";
  const eventMode = typeof body.eventMode === "string" ? body.eventMode : "online";
  const locationLabel = typeof body.locationLabel === "string" ? body.locationLabel.trim() : null;
  const visibility = typeof body.visibility === "string" ? body.visibility : "public";
  const startsAt = typeof body.startsAt === "string" ? Date.parse(body.startsAt) : NaN;
  const endsAt = typeof body.endsAt === "string" ? Date.parse(body.endsAt) : NaN;
  if (title.length < 3 || title.length > 140 || description.length > 8000
      || !["community","professional","creator","business","personal"].includes(eventType)
      || !["online","in_person","hybrid"].includes(eventMode)
      || !["public","followers","private"].includes(visibility)
      || !Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt
      || (eventMode !== "online" && (!locationLabel || locationLabel.length > 160))
      || (eventMode === "online" && locationLabel)) return fail("Event details, time range, location or audience are invalid.", 400);
  try {
    const result = await getConnectPool().query(
      `insert into connect.events(owner_subject,title,description,event_type,event_mode,location_label,starts_at,ends_at,visibility,moderation_state)
       values($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9,'pending')
       returning id,title,description,event_type as "eventType",event_mode as "eventMode",
         location_label as "locationLabel",starts_at as "startsAt",ends_at as "endsAt",visibility,
         moderation_state as "moderationState"`,
      [session.centralSubject,title,description,eventType,eventMode,locationLabel,new Date(startsAt).toISOString(),new Date(endsAt).toISOString(),visibility]
    );
    return NextResponse.json({ event: result.rows[0], notice: "Event submitted for moderation. It will appear in discovery after approval." }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch { return fail("Event could not be saved.", 503, "EVENT_CREATE_FAILED"); }
}

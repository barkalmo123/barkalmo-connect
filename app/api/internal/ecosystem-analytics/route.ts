import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sameSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function parseDate(value: string | null): Date | null {
  if (value === null || value === "") return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export async function GET(request: NextRequest) {
  const expected = process.env.CONNECT_ECOSYSTEM_ANALYTICS_TOKEN?.trim();
  if (!expected) {
    return NextResponse.json(
      { error: "CONNECT_ANALYTICS_NOT_CONFIGURED" },
      { status: 503, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
    );
  }

  const authorization = request.headers.get("authorization") || "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!sameSecret(provided, expected)) {
    return NextResponse.json(
      { error: "AUTHENTICATION_REQUIRED" },
      { status: 401, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
    );
  }

  const fromText = request.nextUrl.searchParams.get("from");
  const toText = request.nextUrl.searchParams.get("to");
  const from = parseDate(fromText);
  const to = parseDate(toText);
  if ((fromText && !from) || (toText && !to) || (from && to && from > to)) {
    return NextResponse.json(
      { error: "INVALID_DATE_RANGE" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (from && to && to.getTime() - from.getTime() > 5 * 366 * 24 * 60 * 60 * 1000) {
    return NextResponse.json(
      { error: "DATE_RANGE_TOO_LARGE" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const result = await getConnectPool().query(
      `select metric_key, observed_at, value
       from (
         select 'profiles.created'::text metric_key,
                date_trunc('day', created_at, 'UTC') observed_at,
                count(*)::numeric value
           from connect.profiles
          where created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'posts.submitted', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.posts
          where created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'posts.approved', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.posts
          where moderation_state = 'approved'
            and created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'comments.submitted', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.comments
          where created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'messages.approved', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.messages
          where moderation_state = 'approved' and deleted_at is null
            and created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'reactions.created', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.reactions
          where created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'groups.created', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.groups
          where created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'memberships.created', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.group_memberships
          where created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'media.clean_uploaded', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.media_assets
          where scan_status = 'clean'
            and created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'moderation.reports_created', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.moderation_reports
          where created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
         union all
         select 'notifications.created', date_trunc('day', created_at, 'UTC'), count(*)::numeric
           from connect.notifications
          where created_at >= coalesce($1::timestamptz, '-infinity'::timestamptz)
            and created_at <= coalesce($2::timestamptz, 'infinity'::timestamptz)
          group by 2
       ) facts
       order by observed_at, metric_key
       limit 20001`,
      [from?.toISOString() ?? null, to?.toISOString() ?? null]
    );

    if (result.rows.length > 20000) {
      return NextResponse.json({ error: "DATE_RANGE_TOO_LARGE" }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    const facts = result.rows.map((row: { metric_key: string; observed_at: Date | string; value: string | number }) => ({
      moduleId: "barkalmo-connect",
      sourceId: "connect-operational",
      metricKey: row.metric_key,
      value: Number(row.value),
      currency: null,
      observedAt: new Date(row.observed_at).toISOString(),
      quality: "verified",
      aggregation: "sum"
    })).filter((fact: { value: number; observedAt: string }) =>
      Number.isFinite(fact.value) && Number.isFinite(Date.parse(fact.observedAt))
    );

    return NextResponse.json(
      { generatedAt: new Date().toISOString(), facts },
      { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
    );
  } catch {
    return NextResponse.json(
      { error: "CONNECT_ANALYTICS_SOURCE_UNAVAILABLE" },
      { status: 503, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
    );
  }
}

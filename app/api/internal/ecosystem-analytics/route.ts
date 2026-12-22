import { timingSafeEqual } from "node:crypto";
import { Pool } from "pg";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AnalyticsRow = { metric_key: string; observed_at: Date | string; value: string | number };

let pool: Pool | undefined;

function databasePool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.CONNECT_DATABASE_URL?.trim();
  if (!connectionString) throw new Error("Connect database is not configured.");
  const ca = process.env.CONNECT_DATABASE_SSL_CA?.replace(/\\n/g, "\n").trim();
  pool = new Pool({
    connectionString,
    max: 2,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    ...(ca ? { ssl: { ca, rejectUnauthorized: true } } : {}),
    application_name: "barkalmo-connect-ecosystem-analytics",
  });
  return pool;
}

function authorized(request: NextRequest): boolean {
  const expected = process.env.CONNECT_ANALYTICS_SHARED_TOKEN?.trim() ?? "";
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (expected.length < 64 || supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

function parseDate(value: string | null, fallback: Date, endOfDay = false): Date | null {
  if (!value) return fallback;
  const dateOnly = /^\\d{4}-\\d{2}-\\d{2}$/.test(value);
  const parsed = new Date(dateOnly && endOfDay ? value + "T23:59:59.999Z" : value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const aggregateSql = `
  select metric_key, observed_at, value from (
    select 'profiles.registered'::text as metric_key,
      date_trunc('day', created_at at time zone 'UTC') at time zone 'UTC' as observed_at,
      count(*)::numeric as value
    from connect.profiles where created_at >= $1 and created_at <= $2
    group by 2 having count(*) >= 5
    union all
    select 'posts.approved', date_trunc('day', created_at at time zone 'UTC') at time zone 'UTC', count(*)::numeric
    from connect.posts where moderation_state = 'approved' and created_at >= $1 and created_at <= $2
    group by 2 having count(*) >= 5
    union all
    select 'comments.approved', date_trunc('day', created_at at time zone 'UTC') at time zone 'UTC', count(*)::numeric
    from connect.comments where moderation_state = 'approved' and created_at >= $1 and created_at <= $2
    group by 2 having count(*) >= 5
    union all
    select 'reactions.created', date_trunc('day', created_at at time zone 'UTC') at time zone 'UTC', count(*)::numeric
    from connect.reactions where created_at >= $1 and created_at <= $2
    group by 2 having count(*) >= 5
    union all
    select 'follows.accepted', date_trunc('day', created_at at time zone 'UTC') at time zone 'UTC', count(*)::numeric
    from connect.follows where state = 'accepted' and created_at >= $1 and created_at <= $2
    group by 2 having count(*) >= 5
    union all
    select 'groups.approved', date_trunc('day', created_at at time zone 'UTC') at time zone 'UTC', count(*)::numeric
    from connect.groups where moderation_state = 'approved' and created_at >= $1 and created_at <= $2
    group by 2 having count(*) >= 5
    union all
    select 'messages.approved', date_trunc('day', created_at at time zone 'UTC') at time zone 'UTC', count(*)::numeric
    from connect.messages where moderation_state = 'approved' and deleted_at is null and created_at >= $1 and created_at <= $2
    group by 2 having count(*) >= 5
    union all
    select 'media.clean', date_trunc('day', created_at at time zone 'UTC') at time zone 'UTC', count(*)::numeric
    from connect.media_assets where scan_status = 'clean' and created_at >= $1 and created_at <= $2
    group by 2 having count(*) >= 5
  ) daily_metrics
  order by observed_at asc, metric_key asc
`;

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, {
      status: 401,
      headers: { "Cache-Control": "no-store", "WWW-Authenticate": "Bearer" },
    });
  }

  const now = new Date();
  const params = new URL(request.url).searchParams;
  const from = parseDate(params.get("from"), new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000));
  const to = parseDate(params.get("to"), now, true);
  if (!from || !to || from > to || to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
    return NextResponse.json({ error: "Invalid analytics date range." }, {
      status: 400,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const result = await databasePool().query<AnalyticsRow>(aggregateSql, [from.toISOString(), to.toISOString()]);
    const facts = result.rows.map((row) => ({
      moduleId: "barkalmo-connect",
      metricKey: row.metric_key,
      value: Number(row.value),
      observedAt: row.observed_at instanceof Date ? row.observed_at.toISOString() : new Date(row.observed_at).toISOString(),
    }));
    return NextResponse.json({ facts }, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "Content-Type": "application/json; charset=utf-8",
      },
    });
  } catch {
    return NextResponse.json({ error: "Connect analytics source unavailable." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}

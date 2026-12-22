import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VISIBILITIES = new Set(["public", "followers", "private"]);
const MAX_BODY_BYTES = 16_384;

function error(message: string, status: number, code?: string) {
  return NextResponse.json({ error: message, ...(code ? { code } : {}) }, {
    status, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" }
  });
}
function actor(request: NextRequest) {
  return openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
}
function sameOrigin(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return false;
  const site = request.headers.get("sec-fetch-site");
  return !site || site === "same-origin" || site === "none";
}
function validCursor(value: string | null): { at: string; id: string } | null | false {
  if (!value) return null;
  const split = value.indexOf("~");
  if (split < 1) return false;
  const at = value.slice(0, split);
  const id = value.slice(split + 1);
  if (!Number.isFinite(Date.parse(at)) || !UUID.test(id)) return false;
  return { at, id };
}

export async function GET(request: NextRequest) {
  const session = actor(request);
  if (!session) return error("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");
  const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? "20");
  if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) return error("Limit must be between 1 and 50.", 400);
  const cursor = validCursor(request.nextUrl.searchParams.get("cursor"));
  const mode = request.nextUrl.searchParams.get("mode") ?? "for_you";
  const topicSlug = (request.nextUrl.searchParams.get("topic") ?? "").trim().toLowerCase();
  if (!["for_you","following","latest"].includes(mode)) return error("Feed mode is invalid.", 400);
  if (topicSlug && !/^[a-z0-9-]{2,64}$/.test(topicSlug)) return error("Topic filter is invalid.", 400);
  if (cursor === false) return error("Feed cursor is invalid.", 400);

  try {
    const values: unknown[] = [session.centralSubject, rawLimit + 1];
    let modeSql = "";
    if (mode === "following") modeSql = "and (p.author_subject=$1 or exists(select 1 from connect.follows fm where fm.follower_subject=$1 and fm.followed_subject=p.author_subject and fm.state='accepted'))";
    if (topicSlug) {
      values.push(topicSlug);
      modeSql += " and exists(select 1 from connect.post_topics pt join connect.topics t on t.id=pt.topic_id where pt.post_id=p.id and t.slug=$" + values.length + " and t.status='active')";
    }
    let cursorSql = "";
    if (cursor) {
      const cursorAtIndex = values.length + 1;
      values.push(cursor.at, cursor.id);
      cursorSql = "and (p.created_at, p.id) < ($" + cursorAtIndex + "::timestamptz, $" + (cursorAtIndex + 1) + "::uuid)";
    }
    const result = await getConnectPool().query(
      `select p.id, case when coalesce(aps.anonymous_mode,false) and p.author_subject <> $1 then 'anonymous' else a.handle end as "authorHandle",
              case when coalesce(aps.anonymous_mode,false) and p.author_subject <> $1 then aps.anonymous_display_name else a.display_name end as "authorDisplayName",
              case when coalesce(aps.anonymous_mode,false) and p.author_subject <> $1 then null else p.author_subject end as "authorSubject",
              (coalesce(aps.anonymous_mode,false) and p.author_subject <> $1) as "authorAnonymous",
              case when p.author_subject=$1 then true
                   when coalesce(aps.show_activity_status,true)
                    and (coalesce(aps.presence_visibility,'everyone')='everyone'
                      or (coalesce(aps.presence_visibility,'everyone')='following' and exists(
                        select 1 from connect.follows online_follow
                        where online_follow.follower_subject=$1 and online_follow.followed_subject=p.author_subject and online_follow.state='accepted'
                      )))
                   then coalesce(ap.expires_at>now(),false) else false end as "authorOnline",
              p.body, p.visibility,
              p.moderation_state as "moderationState", p.created_at as "createdAt",
              p.updated_at as "updatedAt", p.location_label as "locationLabel",
              round((coalesce((rank_cfg.config_value->>'freshness')::numeric,0.30) * greatest(0,1-extract(epoch from (now()-p.created_at))/604800) +
                coalesce((rank_cfg.config_value->>'affinity')::numeric,0.24) * (exists(select 1 from connect.follows rf where rf.follower_subject=$1 and rf.followed_subject=p.author_subject and rf.state='accepted'))::int +
                coalesce((rank_cfg.config_value->>'engagement')::numeric,0.20) * least(1,((select count(*) from connect.reactions rr where rr.post_id=p.id)+(select count(*) from connect.comments rc where rc.post_id=p.id and rc.moderation_state='approved')*1.5)/30) +
                coalesce((rank_cfg.config_value->>'topic')::numeric,0.16) * coalesce((select max(pi.preference_weight) from connect.post_topics rpt join connect.profile_interests pi on pi.topic_id=rpt.topic_id and pi.profile_subject=$1 where rpt.post_id=p.id),0) +
                coalesce((rank_cfg.config_value->>'quality')::numeric,0.10)) * 100,4) as "recommendationScore",
              p.activity_label as "activityLabel", p.feeling_label as "feelingLabel",
              coalesce((select jsonb_agg(pm.media_id order by pm.position)
                        from connect.post_media pm where pm.post_id = p.id), '[]'::jsonb) as "mediaIds",
              (select count(*)::int from connect.comments c
                where c.post_id = p.id and c.moderation_state = 'approved') as "commentCount",
              (select count(*)::int from connect.reactions r where r.post_id = p.id) as "reactionCount",
              exists(select 1 from connect.reactions mine
                where mine.post_id = p.id and mine.actor_subject = $1) as "viewerReacted",
              (select mine.reaction_kind from connect.reactions mine
                where mine.post_id = p.id and mine.actor_subject = $1 limit 1) as "viewerReaction"
       from connect.posts p
       join connect.profiles a on a.central_subject = p.author_subject
       left join connect.profile_settings aps on aps.central_subject = p.author_subject
       left join connect.agent_presence ap on ap.agent_subject = p.author_subject
       left join lateral (select config_value from connect.recommendation_rank_config where config_key='connect-rank-v1') rank_cfg on true
       where (p.moderation_state = 'approved' or p.author_subject = $1)
         and (
           p.author_subject = $1
           or (
             p.visibility <> 'private'
             and (a.visibility = 'public' or exists (
               select 1 from connect.follows vf
               where vf.follower_subject = $1 and vf.followed_subject = p.author_subject and vf.state = 'accepted'
             ))
             and (p.visibility = 'public' or exists (
               select 1 from connect.follows pf
               where pf.follower_subject = $1 and pf.followed_subject = p.author_subject and pf.state = 'accepted'
             ))
           )
         )
         ${modeSql}
         and (${mode !== "for_you" ? "true" : "not exists(select 1 from connect.recommendation_feedback rf where rf.profile_subject=$1 and rf.target_type='post' and rf.target_id=p.id::text and rf.feedback in ('hide','not_interested','report'))"})
         and (${mode !== "for_you" ? "true" : "(select count(*) from connect.posts diversity where diversity.author_subject=p.author_subject and diversity.moderation_state='approved' and diversity.visibility='public' and diversity.created_at>p.created_at) < coalesce((select (config_value->>'diversity_author_cap')::int from connect.recommendation_rank_config where config_key='connect-rank-v1'),3)"})
         and not exists (
           select 1 from connect.blocks b
           where (b.blocker_subject = $1 and b.blocked_subject = p.author_subject)
              or (b.blocker_subject = p.author_subject and b.blocked_subject = $1)
         )
         ${cursorSql}
       order by ${mode === "for_you" ? '"recommendationScore" desc, p.created_at desc, p.id desc' : "p.created_at desc, p.id desc"} limit $2`,
      values
    );
    const rows = result.rows as Array<Record<string, unknown>>;
    if (mode === "for_you" && rows.length) {
      await getConnectPool().query(`insert into connect.recommendation_impressions(profile_subject,target_type,target_id,surface,rank_position,score,model_version)
        select $1,'post',item_id::text,'for_you',ordinality,score,'connect-rank-v1'
        from unnest($2::uuid[],$3::numeric[]) with ordinality as x(item_id,score,ordinality)`,
        [session.centralSubject,rows.slice(0,rawLimit).map(row=>row.id),rows.slice(0,rawLimit).map(row=>row.recommendationScore)]);
    }
    const hasMore = rows.length > rawLimit;
    const items = rows.slice(0, rawLimit);
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? String(last.createdAt) + "~" + String(last.id) : null;
    return NextResponse.json({ items, nextCursor }, {
      headers: { "Cache-Control": "no-store", Vary: "Cookie" }
    });
  } catch {
    return error("Connect feed storage is unavailable.", 503, "FEED_STORAGE_UNAVAILABLE");
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return error("Post creation must come from this Connect site.", 403, "CROSS_ORIGIN_BLOCKED");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return error("Content-Type must be application/json.", 415);
  const session = actor(request);
  if (!session) return error("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return error("Post request is too large.", 413);
  let raw: string;
  try { raw = await request.text(); } catch { return error("Invalid request body.", 400); }
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return error("Post request is too large.", 413);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return error("A valid JSON object is required.", 400); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return error("A JSON object is required.", 400);

  const body = parsed as Record<string, unknown>;
  if (Object.keys(body).some(key => !["body", "visibility", "mediaIds", "agentMentions", "locationLabel", "activityLabel", "feelingLabel"].includes(key))) return error("Unsupported post fields were supplied.", 400);
  if (typeof body.body !== "string" || body.body.length > 5000) return error("Post text must be at most 5,000 characters.", 400);
  const text = body.body.trim();
  const visibility = body.visibility ?? "public";
  if (typeof visibility !== "string" || !VISIBILITIES.has(visibility)) return error("Post visibility is invalid.", 400);
  const locationLabel = typeof body.locationLabel === "string" ? body.locationLabel.trim() : "";
  const activityLabel = typeof body.activityLabel === "string" ? body.activityLabel.trim() : "";
  const feelingLabel = typeof body.feelingLabel === "string" ? body.feelingLabel.trim() : "";
  if (locationLabel.length > 160 || activityLabel.length > 80 || feelingLabel.length > 80 ||
      (body.locationLabel !== undefined && typeof body.locationLabel !== "string") ||
      (body.activityLabel !== undefined && typeof body.activityLabel !== "string") ||
      (body.feelingLabel !== undefined && typeof body.feelingLabel !== "string")) {
    return error("Location, activity or feeling details are invalid.", 400);
  }
  const mediaIds = body.mediaIds ?? [];
  if (!Array.isArray(mediaIds) || mediaIds.length > 10 || mediaIds.some(id => typeof id !== "string" || !UUID.test(id)) ||
      new Set(mediaIds).size !== mediaIds.length) return error("Post media references are invalid.", 400);
  if (!text && mediaIds.length === 0) return error("A post needs text or an attached media asset.", 400);
  const agentMentions = body.agentMentions ?? [];
  if (!Array.isArray(agentMentions) || agentMentions.length > 5 ||
      agentMentions.some(id => typeof id !== "string" || !UUID.test(id)) ||
      new Set(agentMentions).size !== agentMentions.length) return error("Agent mentions must contain at most five unique agent IDs.", 400);

  let client;
  try { client = await getConnectPool().connect(); }
  catch { return error("Connect post storage is unavailable. Nothing was published.", 503, "POST_STORAGE_UNAVAILABLE"); }
  try {
    await client.query("BEGIN");
    const profile = await client.query(
      "select central_subject from connect.profiles where central_subject = $1 for share",
      [session.centralSubject]
    );
    if (!profile.rowCount) {
      await client.query("ROLLBACK");
      return error("Your Connect profile has not been provisioned yet.", 404, "PROFILE_NOT_PROVISIONED");
    }
    if (mediaIds.length) {
      const media = await client.query(
        `select id from connect.media_assets
         where owner_subject = $1 and id = any($2::uuid[]) and scan_status = 'clean'`,
        [session.centralSubject, mediaIds]
      );
      if (media.rowCount !== mediaIds.length) {
        await client.query("ROLLBACK");
        return error("One or more media assets are not ready to publish.", 409, "MEDIA_NOT_READY");
      }
    }
    const inserted = await client.query(
      `insert into connect.posts (author_subject, body, visibility, moderation_state, location_label, activity_label, feeling_label)
       values ($1, $2, $3, 'pending', $4, $5, $6)
       returning id, author_subject as "authorSubject", body, visibility, location_label as "locationLabel",
                 activity_label as "activityLabel", feeling_label as "feelingLabel",
                 moderation_state as "moderationState", created_at as "createdAt", updated_at as "updatedAt"`,
      [session.centralSubject, text, visibility, locationLabel, activityLabel, feelingLabel]    );
    const post = inserted.rows[0];
    if (mediaIds.length) {
      await client.query(
        `insert into connect.post_media (post_id, media_id, position)
         select $1::uuid, media_id, ordinality - 1
         from unnest($2::uuid[]) with ordinality as media(media_id, ordinality)`,
        [post.id, mediaIds]
      );
    }
    if (agentMentions.length) {
      const allowedAgents = await client.query(
        `select a.id from connect.ai_agents a
         left join connect.ai_agent_shares s on s.agent_id=a.id and s.recipient_subject=$1
         where a.id = any($2::uuid[]) and a.status='active'
           and (a.owner_subject=$1 or s.recipient_subject=$1 or a.visibility='public')`,
        [session.centralSubject, agentMentions]
      );
      if (allowedAgents.rowCount !== agentMentions.length) {
        await client.query("ROLLBACK");
        return error("One or more mentioned agents are private or unavailable.", 403, "AGENT_MENTION_NOT_ALLOWED");
      }
      await client.query(
        `insert into connect.ai_agent_mentions(post_id,agent_id,mentioned_by_subject)
         select $1::uuid, unnest($2::uuid[]), $3`,
        [post.id, agentMentions, session.centralSubject]
      );
    }
    await client.query("COMMIT");
    return NextResponse.json({ post: { ...post, mediaIds, agentMentions }, publicationState: "pending_review" }, {
      status: 201, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" }
    });
  } catch {
    try { await client.query("ROLLBACK"); } catch {}
    return error("Post creation failed. No partial post was saved.", 503, "POST_CREATE_FAILED");
  } finally {
    client.release();
  }
}

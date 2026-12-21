import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account to manage this page." }, { status: 401 });
  let input: { kind?: unknown; body?: unknown; publishNow?: unknown; mediaObjectKeys?: unknown };
  try { input = await request.json(); } catch { return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 }); }
  const kind = input.kind;
  const body = typeof input.body === "string" ? input.body.trim() : "";
  const publishNow = input.publishNow === true;
  if (kind !== "post" && kind !== "story" && kind !== "reel") return NextResponse.json({ error: "Choose post, story or reel." }, { status: 400 });
  if (!body || body.length > 5000) return NextResponse.json({ error: "Content must contain 1–5000 characters." }, { status: 400 });
  const media = Array.isArray(input.mediaObjectKeys) ? input.mediaObjectKeys : [];
  if (media.length > 8 || media.some(value => typeof value !== "string" || value.length > 512)) return NextResponse.json({ error: "Media references are invalid." }, { status: 400 });
  if (media.length) return NextResponse.json({ error: "The secure media upload and scanning pipeline is not enabled yet. Keep this creation as a local draft.", code: "MEDIA_PIPELINE_NOT_READY" }, { status: 409 });
  if (publishNow && kind !== "post") return NextResponse.json({ error: "Stories and reels require approved media uploads before publication.", code: "MEDIA_REQUIRED" }, { status: 409 });

  let client;
  try { client = await getConnectPool().connect(); }
  catch { return NextResponse.json({ error: "Connect page database is not configured yet." }, { status: 503 }); }
  try {
    await client.query("BEGIN");
    const page = await client.query("SELECT id, owner_subject, settings FROM connect.pages WHERE slug = $1 FOR UPDATE", ["barkalmo-ecosystem"]);
    if (!page.rowCount) { await client.query("ROLLBACK"); return NextResponse.json({ error: "Official page is not registered." }, { status: 404 }); }
    const pageId = page.rows[0].id;
    const access = await client.query(
      `SELECT (
        owner_subject = $2 OR EXISTS (
          SELECT 1 FROM connect.resource_admin_grants g
          WHERE g.resource_type='page' AND g.resource_id=connect.pages.id
            AND g.central_subject=$2 AND g.revoked_at IS NULL
            AND (g.expires_at IS NULL OR g.expires_at>now())
            AND coalesce((g.permissions->>'publish_content')::boolean,false)
        )
      ) AS allowed FROM connect.pages WHERE id=$1`,
      [pageId, session.centralSubject]
    );
    if (!session.isSuperAdmin && !access.rows[0]?.allowed) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "The Page owner has not granted you publishing permission." }, { status: 403 });
    }
    const id = randomUUID();
    const pageSettings = (page.rows[0].settings || {}) as Record<string, unknown>;
    const requiresApproval = publishNow && pageSettings.postApproval === true;
    const status = publishNow ? (requiresApproval ? "pending_review" : "published") : "draft";
    const saved = await client.query(
      "INSERT INTO connect.page_content (id,page_id,author_subject,content_kind,body,media_object_keys,status,published_at) VALUES ($1,$2,$3,$4,$5,'{}',$6,CASE WHEN $6='published' THEN now() ELSE NULL END) RETURNING id,content_kind,body,status,published_at",
      [id, pageId, session.centralSubject, kind, body, status]
    );
    await client.query(
      "INSERT INTO connect.page_audit_events (id,page_id,actor_subject,action,target_id,details) VALUES ($1,$2,$3,$4,$5,$6::jsonb)",
      [randomUUID(), pageId, session.centralSubject, publishNow ? "page.content.published" : "page.content.draft_created", id, JSON.stringify({ kind, delegated: !session.isSuperAdmin && page.rows[0].owner_subject !== session.centralSubject })]
    );
    await client.query("COMMIT");
    return NextResponse.json({ content: saved.rows[0], publicationState: status === "pending_review" ? "pending_review" : status }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    try { await client.query("ROLLBACK"); } catch {}
    return NextResponse.json({ error: "Page content could not be saved." }, { status: 503 });
  } finally { client.release(); }
}

import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  try {
    const pool = getConnectPool();
    const pageResult = await pool.query(
      "SELECT id, slug, display_name, page_type, verified_at FROM connect.pages WHERE slug = $1 LIMIT 1",
      ["barkalmo-ecosystem"]
    );
    const page = pageResult.rows[0];
    if (!page) return NextResponse.json({ error: "The official Barkalmo page is not registered yet." }, { status: 404 });
    if (session?.isSuperAdmin) {
      await pool.query(
        "INSERT INTO connect.page_roles (page_id, central_subject, role, granted_by) VALUES ($1,$2,'owner',$2) ON CONFLICT (page_id, central_subject) DO UPDATE SET role='owner', revoked_at=NULL",
        [page.id, session.centralSubject]
      );
    }
    const [content, followers, following, manager] = await Promise.all([
      pool.query(
        "SELECT id, content_kind, body, media_object_keys, published_at, expires_at FROM connect.page_content WHERE page_id = $1 AND status = 'published' AND (expires_at IS NULL OR expires_at > now()) ORDER BY published_at DESC LIMIT 50",
        [page.id]
      ),
      pool.query("SELECT count(*)::int AS count FROM connect.page_follows WHERE page_id = $1", [page.id]),
      session
        ? pool.query("SELECT 1 FROM connect.page_follows WHERE page_id = $1 AND central_subject = $2 LIMIT 1", [page.id, session.centralSubject])
        : Promise.resolve({ rows: [] }),
      session
        ? pool.query("SELECT role FROM connect.page_roles WHERE page_id = $1 AND central_subject = $2 AND revoked_at IS NULL LIMIT 1", [page.id, session.centralSubject])
        : Promise.resolve({ rows: [] })
    ]);
    const managerDrafts = manager.rows.length
      ? await pool.query(
          "SELECT id, content_kind, body, updated_at FROM connect.page_content WHERE page_id=$1 AND status='draft' ORDER BY updated_at DESC LIMIT 50",
          [page.id]
        )
      : { rows: [] };
    return NextResponse.json({
      page,
      followerCount: followers.rows[0]?.count ?? 0,
      isFollowing: following.rows.length > 0,
      managerRole: manager.rows[0]?.role ?? null,
      content: content.rows,
      managerDrafts: managerDrafts.rows
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const databaseError = error as { code?: unknown; name?: unknown };
    console.error("[connect-page] database request failed", {
      code: typeof databaseError?.code === "string" ? databaseError.code : "unknown",
      name: typeof databaseError?.name === "string" ? databaseError.name : "Error"
    });
    return NextResponse.json({ error: "The official page service is temporarily unavailable." }, { status: 503 });
  }
}

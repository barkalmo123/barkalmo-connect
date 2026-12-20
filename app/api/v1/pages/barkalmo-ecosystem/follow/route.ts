import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function changeFollow(request: NextRequest, follow: boolean) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account to follow this page." }, { status: 401 });
  try {
    const pool = getConnectPool();
    const result = follow
      ? await pool.query(
          "INSERT INTO connect.page_follows (page_id, central_subject) SELECT id, $2 FROM connect.pages WHERE slug = $1 ON CONFLICT DO NOTHING RETURNING page_id",
          ["barkalmo-ecosystem", session.centralSubject]
        )
      : await pool.query(
          "DELETE FROM connect.page_follows f USING connect.pages p WHERE f.page_id = p.id AND p.slug = $1 AND f.central_subject = $2 RETURNING f.page_id",
          ["barkalmo-ecosystem", session.centralSubject]
        );
    if (follow && result.rowCount === 0) {
      const exists = await pool.query("SELECT 1 FROM connect.pages WHERE slug = $1", ["barkalmo-ecosystem"]);
      if (!exists.rowCount) return NextResponse.json({ error: "The official page is not registered." }, { status: 404 });
    }
    return NextResponse.json({ following: follow }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Following is unavailable until the Connect page database is configured." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) { return changeFollow(request, true); }
export async function DELETE(request: NextRequest) { return changeFollow(request, false); }

import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const allowedRoles = new Set(["admin", "editor_publisher", "analyst", "read_only"]);

export async function GET(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account." }, { status: 401 });
  try {
    const pool = getConnectPool();
    const page = await pool.query("SELECT id FROM connect.pages WHERE slug=$1", ["barkalmo-ecosystem"]);
    if (!page.rowCount) return NextResponse.json({ error: "Official page is not registered." }, { status: 404 });
    if (session.isSuperAdmin) {
      await pool.query(
        "INSERT INTO connect.page_roles (page_id,central_subject,role,granted_by) VALUES ($1,$2,'owner',$2) ON CONFLICT (page_id,central_subject) DO UPDATE SET role='owner',revoked_at=NULL",
        [page.rows[0].id, session.centralSubject]
      );
    }
    const actor = session.isSuperAdmin ? "owner" : (await pool.query(
      "SELECT role FROM connect.page_roles WHERE page_id=$1 AND central_subject=$2 AND revoked_at IS NULL",
      [page.rows[0].id, session.centralSubject]
    )).rows[0]?.role;
    if (!["owner", "admin"].includes(actor || "")) return NextResponse.json({ error: "Only page owners and admins can view the manager list." }, { status: 403 });
    const managers = await pool.query(
      "SELECT central_subject, role, granted_at FROM connect.page_roles WHERE page_id=$1 AND revoked_at IS NULL ORDER BY granted_at",
      [page.rows[0].id]
    );
    return NextResponse.json({ managers: managers.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Page manager records are unavailable." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account." }, { status: 401 });
  let input: { centralSubject?: unknown; role?: unknown };
  try { input = await request.json(); } catch { return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 }); }
  const target = typeof input.centralSubject === "string" ? input.centralSubject.trim() : "";
  const role = input.role;
  if (!target || target.length > 200 || !allowedRoles.has(String(role))) return NextResponse.json({ error: "A valid target account and manager role are required." }, { status: 400 });

  let client;
  try { client = await getConnectPool().connect(); }
  catch { return NextResponse.json({ error: "Connect page database is not configured yet." }, { status: 503 }); }
  try {
    await client.query("BEGIN");
    const page = await client.query("SELECT id FROM connect.pages WHERE slug=$1 FOR UPDATE", ["barkalmo-ecosystem"]);
    if (!page.rowCount) { await client.query("ROLLBACK"); return NextResponse.json({ error: "Official page is not registered." }, { status: 404 }); }
    const pageId = page.rows[0].id;
    let actorRole = session.isSuperAdmin ? "owner" : null;
    if (session.isSuperAdmin) {
      await client.query(
        "INSERT INTO connect.page_roles (page_id,central_subject,role,granted_by) VALUES ($1,$2,'owner',$2) ON CONFLICT (page_id,central_subject) DO UPDATE SET role='owner',revoked_at=NULL",
        [pageId, session.centralSubject]
      );
    } else {
      const access = await client.query("SELECT role FROM connect.page_roles WHERE page_id=$1 AND central_subject=$2 AND revoked_at IS NULL FOR UPDATE", [pageId, session.centralSubject]);
      actorRole = access.rows[0]?.role ?? null;
    }
    if (!["owner", "admin"].includes(actorRole || "")) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Only page owners and admins can assign managers." }, { status: 403 });
    }
    const assignedRole = String(role);
    if (assignedRole === "admin" && actorRole !== "owner") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Only the page owner can assign another page admin." }, { status: 403 });
    }
    await client.query(
      "INSERT INTO connect.page_roles (page_id,central_subject,role,granted_by,revoked_at) VALUES ($1,$2,$3,$4,NULL) ON CONFLICT (page_id,central_subject) DO UPDATE SET role=EXCLUDED.role,granted_by=EXCLUDED.granted_by,granted_at=now(),revoked_at=NULL",
      [pageId, target, assignedRole, session.centralSubject]
    );
    await client.query(
      "INSERT INTO connect.page_audit_events (id,page_id,actor_subject,action,details) VALUES ($1,$2,$3,'page.manager.granted',$4::jsonb)",
      [randomUUID(), pageId, session.centralSubject, JSON.stringify({ target, role: assignedRole })]
    );
    await client.query("COMMIT");
    return NextResponse.json({ granted: true, role: assignedRole }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    try { await client.query("ROLLBACK"); } catch {}
    return NextResponse.json({ error: "Page manager permissions could not be updated." }, { status: 503 });
  } finally { client.release(); }
}

export async function DELETE(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account." }, { status: 401 });
  let input: { centralSubject?: unknown };
  try { input = await request.json(); } catch { return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 }); }
  const target = typeof input.centralSubject === "string" ? input.centralSubject.trim() : "";
  if (!target || target.length > 200 || target === session.centralSubject) return NextResponse.json({ error: "Choose another valid manager account." }, { status: 400 });
  let client;
  try { client = await getConnectPool().connect(); }
  catch { return NextResponse.json({ error: "Connect page database is not configured yet." }, { status: 503 }); }
  try {
    await client.query("BEGIN");
    const page = await client.query("SELECT id FROM connect.pages WHERE slug=$1 FOR UPDATE", ["barkalmo-ecosystem"]);
    if (!page.rowCount) { await client.query("ROLLBACK"); return NextResponse.json({ error: "Official page is not registered." }, { status: 404 }); }
    const pageId = page.rows[0].id;
    const actor = session.isSuperAdmin ? "owner" : (await client.query(
      "SELECT role FROM connect.page_roles WHERE page_id=$1 AND central_subject=$2 AND revoked_at IS NULL FOR UPDATE",
      [pageId, session.centralSubject]
    )).rows[0]?.role;
    if (!["owner", "admin"].includes(actor || "")) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Only page owners and admins can revoke managers." }, { status: 403 });
    }
    const targetRole = await client.query("SELECT role FROM connect.page_roles WHERE page_id=$1 AND central_subject=$2 AND revoked_at IS NULL FOR UPDATE", [pageId, target]);
    if (targetRole.rows[0]?.role === "owner" && actor !== "owner") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Only the page owner can revoke an owner." }, { status: 403 });
    }
    await client.query("UPDATE connect.page_roles SET revoked_at=now() WHERE page_id=$1 AND central_subject=$2 AND revoked_at IS NULL", [pageId, target]);
    await client.query(
      "INSERT INTO connect.page_audit_events (id,page_id,actor_subject,action,details) VALUES ($1,$2,$3,'page.manager.revoked',$4::jsonb)",
      [randomUUID(), pageId, session.centralSubject, JSON.stringify({ target })]
    );
    await client.query("COMMIT");
    return NextResponse.json({ revoked: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    try { await client.query("ROLLBACK"); } catch {}
    return NextResponse.json({ error: "Page manager permissions could not be updated." }, { status: 503 });
  } finally { client.release(); }
}

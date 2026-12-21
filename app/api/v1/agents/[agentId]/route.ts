import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ agentId: string }> };
function account(request: NextRequest) { return openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value); }
function sameOrigin(request: NextRequest) { return request.headers.get("origin") === request.nextUrl.origin && (!request.headers.get("sec-fetch-site") || ["same-origin","none"].includes(request.headers.get("sec-fetch-site")!)); }
function fail(message: string, status: number) { return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } }); }

export async function PATCH(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return fail("Cross-origin agent updates are blocked.", 403);
  const user = account(request);
  if (!user) return fail("Sign in first.", 401);
  const { agentId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(agentId)) return fail("Invalid agent ID.", 400);
  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw) > 10000) return fail("Agent update is too large.", 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return fail("A valid JSON object is required.", 400); }
  const allowed = ["name","description","instructions","visibility","status"];
  if (!Object.keys(body).length || Object.keys(body).some(k => !allowed.includes(k))) return fail("Only agent name, description, instructions, visibility and status can be changed here.", 400);
  const current = await getConnectPool().query("select id from connect.ai_agents where id=$1 and owner_subject=$2", [agentId,user.centralSubject]);
  if (!current.rowCount) return fail("Agent not found or you do not own it.", 404);
  const values: unknown[] = [];
  const set: string[] = [];
  for (const [key, column, max] of [["name","name",60],["description","description",500],["instructions","instructions",6000]] as const) {
    if (key in body) {
      if (typeof body[key] !== "string" || (body[key] as string).trim().length > max || (key === "name" && (body[key] as string).trim().length < 2)) return fail("Invalid " + key + ".", 400);
      values.push((body[key] as string).trim()); set.push(column + "=$" + values.length);
    }
  }
  if ("visibility" in body) {
    if (!["private","shared","public"].includes(String(body.visibility))) return fail("Invalid visibility.", 400);
    values.push(body.visibility); set.push("visibility=$" + values.length);
  }
  if ("status" in body) {
    if (!["active","paused","archived"].includes(String(body.status))) return fail("Invalid status.", 400);
    values.push(body.status); set.push("status=$" + values.length);
  }
  values.push(agentId,user.centralSubject);
  try {
    const result = await getConnectPool().query(
      `update connect.ai_agents set ${set.join(",")},updated_at=now() where id=$${values.length-1} and owner_subject=$${values.length}
       returning id,name,description,instructions,visibility,status,updated_at`, values
    );
    return NextResponse.json({ agent: result.rows[0] }, { headers: { "Cache-Control": "no-store" } });
  } catch { return fail("Agent update failed. Existing settings were preserved.", 503); }
}

export async function DELETE(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return fail("Cross-origin agent deletion is blocked.", 403);
  const user = account(request);
  if (!user) return fail("Sign in first.", 401);
  const { agentId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(agentId)) return fail("Invalid agent ID.", 400);
  try {
    const pool = getConnectPool();
    const client = await pool.connect();
    try {
      await client.query("begin");
      const result = await client.query("delete from connect.ai_agents where id=$1 and owner_subject=$2 returning model_id", [agentId,user.centralSubject]);
      if (!result.rowCount) { await client.query("rollback"); return fail("Agent not found or you do not own it.", 404); }
      await client.query("delete from connect.ai_models m where m.id=$1 and m.owner_subject=$2 and not exists(select 1 from connect.ai_agents a where a.model_id=m.id)", [result.rows[0].model_id,user.centralSubject]);
      await client.query("commit");
      return NextResponse.json({ deleted: true }, { headers: { "Cache-Control": "no-store" } });
    } catch { await client.query("rollback").catch(()=>undefined); return fail("Agent deletion failed.",503); }
    finally { client.release(); }
  } catch { return fail("Agent could not be deleted.", 503); }
}

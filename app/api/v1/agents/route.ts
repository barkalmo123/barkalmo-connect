import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function session(request: NextRequest) {
  return openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
}
function sameOrigin(request: NextRequest) {
  return request.headers.get("origin") === request.nextUrl.origin &&
    (!request.headers.get("sec-fetch-site") || ["same-origin","none"].includes(request.headers.get("sec-fetch-site")!));
}
function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  const account = session(request);
  if (!account) return error("Sign in with Barkalmo Account first.", 401);
  try {
    const result = await getConnectPool().query(
      `select a.id, a.name, a.description, a.visibility, a.status, a.created_at, a.updated_at,
              m.id as model_id, m.name as model_name, m.model_key,
              (a.owner_subject = $1) as is_owner,
              coalesce(s.permission, 'chat') as permission
       from connect.ai_agents a
       join connect.ai_models m on m.id = a.model_id
       left join connect.ai_agent_shares s on s.agent_id = a.id and s.recipient_subject = $1
       where a.owner_subject = $1 or s.recipient_subject = $1
       order by a.updated_at desc limit 100`,
      [account.centralSubject]
    );
    return NextResponse.json({ agents: result.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return error("Personal AI storage is unavailable. No agent data was changed.", 503);
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return error("Cross-origin agent creation is blocked.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return error("Content-Type must be application/json.", 415);
  const account = session(request);
  if (!account) return error("Sign in with Barkalmo Account first.", 401);
  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw) > 12000) return error("Agent configuration is too large.", 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return error("A valid JSON object is required.", 400); }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const instructions = typeof body.instructions === "string" ? body.instructions.trim() : "";
  const modelName = typeof body.modelName === "string" ? body.modelName.trim() : "Barkalmo Balanced";
  const modelKey = typeof body.modelKey === "string" ? body.modelKey : "barkalmo-balanced";
  const visibility = typeof body.visibility === "string" ? body.visibility : "private";
  const temperature = typeof body.temperature === "number" ? body.temperature : 0.7;
  if (name.length < 2 || name.length > 60 || description.length > 500 || instructions.length > 6000 ||
      modelName.length < 2 || modelName.length > 80 ||
      !["barkalmo-balanced","barkalmo-creative","barkalmo-reasoning"].includes(modelKey) ||
      !["private","shared","public"].includes(visibility) || !Number.isFinite(temperature) || temperature < 0 || temperature > 1) {
    return error("Check the agent name, description, instructions, visibility and supported model settings.", 400);
  }
  const pool = getConnectPool();
  const client = await pool.connect();
  try {
    await client.query("begin");
    const model = await client.query<{id:string}>(
      `insert into connect.ai_models(owner_subject,name,model_key,system_instructions,temperature)
       values($1,$2,$3,$4,$5) returning id`,
      [account.centralSubject, modelName, modelKey, instructions, temperature]
    );
    const agent = await client.query(
      `insert into connect.ai_agents(owner_subject,model_id,name,description,instructions,visibility)
       values($1,$2,$3,$4,$5,$6)
       returning id,name,description,visibility,status,created_at,updated_at`,
      [account.centralSubject, model.rows[0].id, name, description, instructions, visibility]
    );
    await client.query("commit");
    return NextResponse.json({ agent: { ...agent.rows[0], modelId: model.rows[0].id, modelName, modelKey } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    await client.query("rollback").catch(() => undefined);
    return error("The agent could not be saved. Your configuration was not partially created.", 503);
  } finally { client.release(); }
}

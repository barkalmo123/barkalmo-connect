import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";
import { encryptAgentKnowledge } from "@/lib/agents/knowledge-crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ agentId: string }> };
function fail(message: string, status: number) { return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } }); }
function user(request: NextRequest) { return openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value); }
function sameOrigin(request: NextRequest) { return request.headers.get("origin") === request.nextUrl.origin && (!request.headers.get("sec-fetch-site") || ["same-origin","none"].includes(request.headers.get("sec-fetch-site")!)); }

export async function GET(request: NextRequest, context: Context) {
  const account = user(request);
  if (!account) return fail("Sign in first.", 401);
  const { agentId } = await context.params;
  try {
    const owner = await getConnectPool().query("select id from connect.ai_agents where id=$1 and owner_subject=$2", [agentId,account.centralSubject]);
    if (!owner.rowCount) return fail("Only the agent owner can view its knowledge sources.", 404);
    const result = await getConnectPool().query(
      "select id,title,source_type,visibility,created_at,updated_at from connect.ai_agent_knowledge where agent_id=$1 and owner_subject=$2 order by created_at desc",
      [agentId,account.centralSubject]
    );
    return NextResponse.json({ knowledge: result.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch { return fail("Agent knowledge storage is unavailable.", 503); }
}

export async function POST(request: NextRequest, context: Context) {
  if (!sameOrigin(request)) return fail("Cross-origin knowledge updates are blocked.", 403);
  const account = user(request);
  if (!account) return fail("Sign in first.", 401);
  const { agentId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(agentId)) return fail("Invalid agent ID.", 400);
  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw) > 18000) return fail("Knowledge text is limited to 18 KB per source.", 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return fail("A valid JSON object is required.", 400); }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const visibility = body.visibility === "shared" ? "shared" : "owner_only";
  if (title.length < 1 || title.length > 120 || content.length < 1 || content.length > 16000) return fail("Provide a title and knowledge text (maximum 16,000 characters).", 400);
  try {
    const owner = await getConnectPool().query("select id from connect.ai_agents where id=$1 and owner_subject=$2", [agentId,account.centralSubject]);
    if (!owner.rowCount) return fail("Only the agent owner can add knowledge.", 404);
    const encrypted = encryptAgentKnowledge(content);
    const result = await getConnectPool().query(
      "insert into connect.ai_agent_knowledge(agent_id,owner_subject,title,source_type,encrypted_payload,visibility) values($1,$2,$3,'text',$4,$5) returning id,title,source_type,visibility,created_at",
      [agentId,account.centralSubject,title,encrypted,visibility]
    );
    return NextResponse.json({ knowledge: result.rows[0] }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch { return fail("Knowledge could not be encrypted or saved. Check the server-side agent encryption key.", 503); }
}

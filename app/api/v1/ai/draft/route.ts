import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomUUID } from "node:crypto";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const allowedKinds = new Set(["post", "story", "reel", "campaign"]);

export async function POST(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account to use Barkalmo AI." }, { status: 401 });

  const apiBase = process.env.CONNECT_SSO_API_URL;
  const sharedSecret = process.env.CONNECT_AI_SHARED_SECRET;
  if (!apiBase || !sharedSecret || sharedSecret.length < 32) {
    return NextResponse.json({ error: "The secure Barkalmo AI connection is not configured on the Connect server yet." }, { status: 503 });
  }

  let input: { kind?: unknown; topic?: unknown; tone?: unknown; notes?: unknown };
  try { input = await request.json(); }
  catch { return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 }); }

  const kind = typeof input.kind === "string" ? input.kind : "post";
  const topic = typeof input.topic === "string" ? input.topic.trim().slice(0, 300) : "";
  const tone = typeof input.tone === "string" ? input.tone.trim().slice(0, 80) : "clear and engaging";
  const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 2000) : "";
  if (!allowedKinds.has(kind) || !topic) return NextResponse.json({ error: "Choose a valid content type and provide a topic." }, { status: 400 });

  try {
    const message = `Create a ${kind} draft for the official Barkalmo Ecosystem page. Topic: ${topic}. Tone: ${tone}. Additional guidance: ${notes}. For a reel, provide a short hook, scene outline and caption. For a story, provide a concise sequence of frames and captions. For a post or campaign, provide copy and a suggested call to action. Do not invent factual claims. Return a draft for human review only; do not publish or schedule it.`;
    const body = JSON.stringify({ accountId: session.centralSubject, message, consent: true });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const requestId = randomUUID();
    const signature = createHmac("sha256", sharedSecret).update(timestamp + "." + requestId + ".").update(body).digest("hex");
    const endpoint = new URL("/api/ai/connect/chat", apiBase);
    if (endpoint.protocol !== "https:") return NextResponse.json({ error: "The Barkalmo AI gateway must use HTTPS." }, { status: 503 });
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Barkalmo-Connect-Timestamp": timestamp,
        "X-Barkalmo-Connect-Signature": signature,
        "X-Request-Id": requestId
      },
      body,
      signal: AbortSignal.timeout(100000),
      cache: "no-store",
      redirect: "error"
    });
    const result = await response.json().catch(() => null) as { data?: { text?: string; provider?: string; model?: string }; error?: { message?: string; code?: string } } | null;
    if (!response.ok) {
      const message = response.status === 403
        ? "This Barkalmo Account does not currently have permission or AI plan access."
        : "Barkalmo AI could not complete this draft. Please try again later.";
      return NextResponse.json({ error: message, code: result?.error?.code }, { status: response.status === 403 ? 403 : 502 });
    }
    const draft = result?.data?.text?.trim();
    if (!draft) return NextResponse.json({ error: "Barkalmo AI returned an empty draft." }, { status: 502 });
    return NextResponse.json({ draft, requiresReview: true, provider: "Barkalmo AI", model: result?.data?.model }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Barkalmo AI is temporarily unreachable. Your local draft has not been changed." }, { status: 502 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { chatWithBarkalmoAI } from "@/lib/ai/barkalmo-ai-client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const allowedKinds = new Set(["post", "story", "reel", "campaign"]);

export async function POST(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account to use Barkalmo AI." }, { status: 401 });
  if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "Cross-origin AI requests are blocked." }, { status: 403 });
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415 });
  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw) > 4096) return NextResponse.json({ error: "AI draft request is too large." }, { status: 413 });
  let input: { kind?: unknown; topic?: unknown; tone?: unknown; notes?: unknown };
  try { input = JSON.parse(raw); } catch { return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 }); }
  const kind = typeof input.kind === "string" ? input.kind : "post";
  const topic = typeof input.topic === "string" ? input.topic.trim().slice(0, 300) : "";
  const tone = typeof input.tone === "string" ? input.tone.trim().slice(0, 80) : "clear and engaging";
  const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 2000) : "";
  if (!allowedKinds.has(kind) || !topic) return NextResponse.json({ error: "Choose a valid content type and provide a topic." }, { status: 400 });
  const prompt = [
    "You are Barkalmo AI, the official creative assistant for Barkalmo Connect.",
    "Create a " + kind + " draft. Topic: " + topic + ". Tone: " + tone + ".",
    "Additional guidance: " + notes + ".",
    "For a reel, provide a short hook, scene outline and caption. For a story, provide a concise sequence of frames and captions. For a post or campaign, provide copy and a suggested call to action.",
    "Do not invent factual claims. Return a draft for human review only; do not publish or schedule it."
  ].join("\n\n");
  try {
    const result = await chatWithBarkalmoAI({ userId: session.centralSubject, messages: [{ role: "user", content: prompt }], modelProfile: "barkalmo-creative", maxTokens: 1200, temperature: 0.65 });
    return NextResponse.json({ draft: result.text, requiresReview: true, provider: result.provider, model: result.model, fallbackUsed: result.fallbackUsed, requestId: result.requestId }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Barkalmo AI is temporarily unavailable. Your draft has not been changed." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

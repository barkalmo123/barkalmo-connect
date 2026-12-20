import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const allowedKinds = new Set(["post", "story", "reel", "campaign"]);

export async function POST(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account to use Barkalmo AI." }, { status: 401 });

  const endpoint = process.env.BARKALMO_AI_CHAT_COMPLETIONS_URL;
  const apiKey = process.env.BARKALMO_AI_API_KEY;
  const model = process.env.BARKALMO_AI_MODEL;
  if (!endpoint || !apiKey || !model) {
    return NextResponse.json({ error: "Barkalmo AI is not configured on the Connect server yet." }, { status: 503 });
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
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.7,
        messages: [
          { role: "system", content: "You are Barkalmo AI, the official creative assistant for Barkalmo Connect. Produce original, accurate social content. Never claim an event, statistic, endorsement, or offer is real unless the user supplied it. Return only the requested draft. Never publish content or take external actions." },
          { role: "user", content: `Create a ${kind} draft. Topic: ${topic}. Tone: ${tone}. Additional guidance: ${notes}. For a reel, provide a short hook, scene outline and caption. For a story, provide a concise sequence of frames and captions. For a post or campaign, provide copy and a suggested call to action.` }
        ]
      }),
      signal: AbortSignal.timeout(30000),
      cache: "no-store"
    });
    if (!response.ok) {
      return NextResponse.json({ error: "Barkalmo AI could not complete this draft. Please try again later." }, { status: 502 });
    }
    const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const draft = result.choices?.[0]?.message?.content?.trim();
    if (!draft) return NextResponse.json({ error: "Barkalmo AI returned an empty draft." }, { status: 502 });
    return NextResponse.json({ draft, requiresReview: true, provider: "Barkalmo AI" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Barkalmo AI is temporarily unreachable. Your local draft has not been changed." }, { status: 502 });
  }
}

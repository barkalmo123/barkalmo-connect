import { createHmac } from "node:crypto";

type BarkalmoMessage = { role: "user" | "assistant"; content: string };
type ChatOptions = {
  userId: string;
  messages: BarkalmoMessage[];
  modelProfile?: "barkalmo-balanced" | "barkalmo-creative" | "barkalmo-reasoning";
  maxTokens?: number;
  temperature?: number;
};

export async function chatWithBarkalmoAI(options: ChatOptions) {
  const base = (process.env.BARKALMO_AI_ENGINE_URL || "https://barkalmo-ai-engine-k9tz.onrender.com").replace(/\/+$/, "");
  const appId = process.env.BARKALMO_AI_APP_ID || "community";
  const appKey = process.env.BARKALMO_AI_APP_KEY;
  const contextSecret = process.env.BARKALMO_AI_CONTEXT_SECRET;
  if (!appKey || appKey.length < 24 || !contextSecret || contextSecret.length < 32) {
    throw new Error("Barkalmo AI community credentials are not configured on Connect.");
  }
  const endpoint = new URL("/v1/chat", base);
  if (endpoint.protocol !== "https:") throw new Error("Barkalmo AI Engine must use HTTPS.");
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    aud: appId,
    sub: String(options.userId),
    iat: now,
    exp: now + 300
  })).toString("base64url");
  const signature = createHmac("sha256", contextSecret).update(payload).digest("base64url");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Barkalmo-App": appId,
      Authorization: "Bearer " + appKey,
      "X-Barkalmo-Context": payload + "." + signature
    },
    body: JSON.stringify({
      messages: options.messages,
      ...(options.modelProfile ? { model_profile: options.modelProfile } : {}),
      max_tokens: Math.min(Math.max(options.maxTokens ?? 1200, 128), 4096),
      temperature: Math.min(Math.max(options.temperature ?? 0.2, 0), 1)
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(90000)
  });
  const result = await response.json().catch(() => null) as {
    text?: string; provider?: string; model?: string; fallback_used?: boolean;
    error?: string; request_id?: string;
  } | null;
  if (!response.ok) {
    const reason = response.status === 503
      ? "Barkalmo AI Engine is unavailable or its community application credentials are not configured."
      : "Barkalmo AI request failed (" + response.status + ").";
    throw new Error(reason);
  }
  if (!result || typeof result.text !== "string" || !result.text.trim()) {
    throw new Error("Barkalmo AI returned an empty response.");
  }
  return {
    text: result.text.trim(),
    provider: result.provider ?? "Barkalmo AI",
    model: result.model ?? "configured",
    fallbackUsed: result.fallback_used === true,
    requestId: result.request_id ?? null
  };
}

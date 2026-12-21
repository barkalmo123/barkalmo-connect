import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const kinds = new Set(["post", "story", "reel", "comment", "profile-update"]);

function jsonError(message: string, status: number, code?: string) {
  return NextResponse.json({ error: message, ...(code ? { code } : {}) }, {
    status,
    headers: { "Cache-Control": "no-store", "Vary": "Origin" }
  });
}

export async function POST(request: NextRequest) {
  // This endpoint authenticates with a browser cookie. Require an exact same-origin
  // request so a third-party site cannot cause a signed-in browser to sync drafts.
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) {
    return jsonError("Cross-origin sync requests are not allowed.", 403, "CROSS_ORIGIN_BLOCKED");
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return jsonError("Cross-site sync requests are not allowed.", 403, "CROSS_SITE_BLOCKED");
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return jsonError("Content-Type must be application/json.", 415);
  }

  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return jsonError("Sign in with Barkalmo Account to synchronize drafts.", 401);

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 1_000_000) {
    return jsonError("Sync batch is too large.", 413);
  }

  let raw: string;
  try { raw = await request.text(); }
  catch { return jsonError("Invalid request body.", 400); }
  if (new TextEncoder().encode(raw).byteLength > 1_000_000) {
    return jsonError("Sync batch is too large.", 413);
  }

  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { return jsonError("A valid JSON request is required.", 400); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return jsonError("A JSON object is required.", 400);
  }
  const input = parsed as { items?: unknown };
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 25) {
    return jsonError("Submit between 1 and 25 draft items per sync batch.", 400);
  }

  const validated: Array<{ id: string; kind: string; payload: Record<string, unknown>; createdAt: Date; updatedAt: Date }> = [];
  const seenIds = new Set<string>();
  for (const value of input.items) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return jsonError("A sync item is invalid.", 400);
    const item = value as Record<string, unknown>;
    if (typeof item.id !== "string" || !UUID.test(item.id) || seenIds.has(item.id) ||
        typeof item.kind !== "string" || !kinds.has(item.kind)) {
      return jsonError("A sync item identifier or type is invalid or duplicated.", 400);
    }
    seenIds.add(item.id);
    const payloadJson = JSON.stringify(item.payload);
    if (!item.payload || typeof item.payload !== "object" || Array.isArray(item.payload) || !payloadJson || payloadJson.length > 30_000) {
      return jsonError("A sync item payload is invalid or too large.", 400);
    }
    if (item.media !== undefined && (!Array.isArray(item.media) || item.media.length > 0)) {
      return jsonError("Media uploads are not enabled in this sync endpoint. Keep media attached locally and retry text drafts only.", 409, "MEDIA_SYNC_NOT_READY");
    }
    const createdAt = new Date(String(item.createdAt || ""));
    const updatedAt = new Date(String(item.updatedAt || ""));
    if (!Number.isFinite(createdAt.getTime()) || !Number.isFinite(updatedAt.getTime()) || updatedAt < createdAt) {
      return jsonError("Sync timestamps are invalid.", 400);
    }
    validated.push({ id: item.id, kind: item.kind, payload: item.payload as Record<string, unknown>, createdAt, updatedAt });
  }

  let client;
  try { client = await getConnectPool().connect(); }
  catch { return jsonError("Connect sync storage is not configured. Your drafts remain on this device.", 503, "SYNC_STORAGE_UNAVAILABLE"); }

  try {
    await client.query("BEGIN");
    const results = [];
    for (const item of validated) {
      const result = await client.query(
        `INSERT INTO connect.device_drafts
          (central_subject, client_item_id, content_kind, payload, client_created_at, client_updated_at, server_updated_at, deleted_at)
         VALUES ($1,$2,$3,$4::jsonb,$5,$6,now(),NULL)
         ON CONFLICT (central_subject, client_item_id) DO UPDATE SET
          content_kind=EXCLUDED.content_kind, payload=EXCLUDED.payload,
          client_updated_at=EXCLUDED.client_updated_at, server_updated_at=now(), deleted_at=NULL
         WHERE connect.device_drafts.client_updated_at <= EXCLUDED.client_updated_at
         RETURNING client_item_id`,
        [session.centralSubject, item.id, item.kind, JSON.stringify(item.payload), item.createdAt, item.updatedAt]
      );
      results.push({ id: item.id, status: result.rowCount === 1 ? "synced" : "stale" });
    }
    await client.query("COMMIT");
    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store", "Vary": "Origin" } });
  } catch {
    try { await client.query("ROLLBACK"); } catch {}
    return jsonError("Draft synchronization failed. The local copies have been preserved.", 503);
  } finally {
    client.release();
  }
}

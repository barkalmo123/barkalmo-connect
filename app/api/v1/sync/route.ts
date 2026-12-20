import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const kinds = new Set(["post", "story", "reel", "comment", "profile-update"]);

export async function POST(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Sign in with Barkalmo Account to synchronize drafts." }, { status: 401 });

  let raw: string;
  try { raw = await request.text(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (raw.length > 1_000_000) return NextResponse.json({ error: "Sync batch is too large." }, { status: 413 });

  let input: { items?: unknown };
  try { input = JSON.parse(raw); } catch { return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 }); }
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 25) {
    return NextResponse.json({ error: "Submit between 1 and 25 draft items per sync batch." }, { status: 400 });
  }

  const validated: Array<{ id: string; kind: string; payload: Record<string, unknown>; createdAt: Date; updatedAt: Date }> = [];
  for (const value of input.items) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return NextResponse.json({ error: "A sync item is invalid." }, { status: 400 });
    const item = value as Record<string, unknown>;
    if (typeof item.id !== "string" || !UUID.test(item.id) || typeof item.kind !== "string" || !kinds.has(item.kind)) {
      return NextResponse.json({ error: "A sync item identifier or type is invalid." }, { status: 400 });
    }
    const payloadJson = JSON.stringify(item.payload);
    if (!item.payload || typeof item.payload !== "object" || Array.isArray(item.payload) || !payloadJson || payloadJson.length > 30_000) {
      return NextResponse.json({ error: "A sync item payload is invalid or too large." }, { status: 400 });
    }
    if (Array.isArray(item.media) && item.media.length > 0) {
      return NextResponse.json({ error: "Media uploads are not enabled in this sync endpoint. Keep media attached locally and retry text drafts only.", code: "MEDIA_SYNC_NOT_READY" }, { status: 409 });
    }
    const createdAt = new Date(String(item.createdAt || ""));
    const updatedAt = new Date(String(item.updatedAt || ""));
    if (!Number.isFinite(createdAt.getTime()) || !Number.isFinite(updatedAt.getTime())) {
      return NextResponse.json({ error: "Sync timestamps are invalid." }, { status: 400 });
    }
    validated.push({ id: item.id, kind: item.kind, payload: item.payload as Record<string, unknown>, createdAt, updatedAt });
  }

  let client;
  try { client = await getConnectPool().connect(); }
  catch { return NextResponse.json({ error: "Connect sync storage is not configured. Your drafts remain on this device.", code: "SYNC_STORAGE_UNAVAILABLE" }, { status: 503 }); }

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
    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    try { await client.query("ROLLBACK"); } catch {}
    return NextResponse.json({ error: "Draft synchronization failed. The local copies have been preserved." }, { status: 503 });
  } finally {
    client.release();
  }
}

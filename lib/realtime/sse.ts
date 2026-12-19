import type { RealtimeEventRepository, RequestActor } from "../social/repositories";
import type { RealtimeCursor, RealtimeEvent } from "../social/types";

export interface RealtimeSseOptions {
  pollIntervalMs?: number;
  heartbeatIntervalMs?: number;
  batchSize?: number;
}

const encoder = new TextEncoder();
const DEFAULTS = { pollIntervalMs: 2_000, heartbeatIntervalMs: 20_000, batchSize: 100 } as const;

function encodeCursor(cursor: RealtimeCursor): string {
  const bytes = encoder.encode(JSON.stringify(cursor));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeCursor(value: string | null): RealtimeCursor | undefined {
  if (!value) return undefined;
  if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new TypeError("Last-Event-ID is invalid");
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (!parsed || typeof parsed !== "object") throw new TypeError("Last-Event-ID is invalid");
  const cursor = parsed as Partial<RealtimeCursor>;
  if (typeof cursor.occurredAt !== "string" ||
      !Number.isFinite(Date.parse(cursor.occurredAt)) ||
      typeof cursor.eventId !== "string" ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(cursor.eventId)) {
    throw new TypeError("Last-Event-ID is invalid");
  }
  return { occurredAt: new Date(cursor.occurredAt).toISOString(), eventId: cursor.eventId };
}

function eventFrame(event: RealtimeEvent): Uint8Array {
  const cursor = encodeCursor({ occurredAt: event.occurredAt, eventId: event.id });
  const data = JSON.stringify({
    id: event.id,
    version: event.version,
    type: event.type,
    occurredAt: event.occurredAt,
    ...(event.conversationId ? { conversationId: event.conversationId } : {}),
    payload: event.payload
  });
  return encoder.encode(`id: ${cursor}\nevent: ${event.type}\ndata: ${data}\n\n`);
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}

/**
 * Creates a recipient-scoped SSE response from an already-authenticated actor.
 * The caller MUST derive actor from a validated Central Account server session;
 * never construct it from query parameters, headers, or browser-supplied JSON.
 */
export function createRealtimeSseResponse(
  actor: RequestActor,
  repository: RealtimeEventRepository,
  request: Request,
  options: RealtimeSseOptions = {}
): Response {
  if (!actor || typeof actor.subject !== "string" || actor.subject.length < 1 || actor.subject.length > 256) {
    return new Response("Unauthorized", { status: 401 });
  }

  let after: RealtimeCursor | undefined;
  try {
    after = decodeCursor(request.headers.get("last-event-id"));
  } catch {
    return new Response("Invalid Last-Event-ID", { status: 400 });
  }

  const pollIntervalMs = options.pollIntervalMs ?? DEFAULTS.pollIntervalMs;
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? DEFAULTS.heartbeatIntervalMs;
  const batchSize = options.batchSize ?? DEFAULTS.batchSize;
  if (!Number.isInteger(pollIntervalMs) || pollIntervalMs < 500 ||
      !Number.isInteger(heartbeatIntervalMs) || heartbeatIntervalMs < 1_000 ||
      !Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
    return new Response("Invalid realtime stream configuration", { status: 500 });
  }

  let stopStream = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const signal = request.signal;
      let closed = false;
      let lastHeartbeat = Date.now();
      const close = () => {
        if (closed) return;
        closed = true;
        try { controller.close(); } catch { /* stream already closed */ }
      };
      stopStream = close;
      signal.addEventListener("abort", close, { once: true });

      void (async () => {
        try {
          while (!closed && !signal.aborted) {
            const events = await repository.listForActor(actor, after, batchSize);
            if (closed || signal.aborted) break;

            for (const event of events) {
              if (event.subjectId !== actor.subject) continue;
              if (controller.desiredSize !== null && controller.desiredSize <= 0) {
                await wait(pollIntervalMs, signal);
                break;
              }
              controller.enqueue(eventFrame(event));
              after = { occurredAt: event.occurredAt, eventId: event.id };
            }

            if (Date.now() - lastHeartbeat >= heartbeatIntervalMs &&
                controller.desiredSize !== null && controller.desiredSize > 0) {
              controller.enqueue(encoder.encode(": heartbeat\n\n"));
              lastHeartbeat = Date.now();
            }

            if (events.length < batchSize) await wait(pollIntervalMs, signal);
          }
        } catch {
          // Do not expose repository errors or private event data to the stream.
        } finally {
          signal.removeEventListener("abort", close);
          close();
        }
      })();
    },
    cancel() {
      stopStream();
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "Vary": "Authorization, Cookie"
    }
  });
}

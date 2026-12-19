import type { ConnectDatabase } from "./contracts";
import type { RealtimeEventRepository, RequestActor } from "../social/repositories";
import type { RealtimeCursor, RealtimeEvent, RealtimeEventType } from "../social/types";

interface EventRow extends Record<string, unknown> {
  id: string; recipient_subject: string; version: number; event_type: RealtimeEventType;
  occurred_at: string | Date; conversation_id: string | null; payload: unknown;
}
const EVENT_TYPES: readonly RealtimeEventType[] = [
  "notification.created", "notification.read", "message.created", "message.updated",
  "message.deleted", "message.read", "conversation.updated", "presence.changed"
];
const MAX_PAYLOAD_BYTES = 16 * 1024;

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function parseCursor(cursor?: RealtimeCursor): { at: string; id: string } | undefined {
  if (!cursor) return undefined;
  if (!Number.isFinite(Date.parse(cursor.occurredAt)) ||
      typeof cursor.eventId !== "string" ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(cursor.eventId)) {
    throw new TypeError("Realtime cursor is invalid");
  }
  return { at: new Date(cursor.occurredAt).toISOString(), id: cursor.eventId };
}
function validateEvent(event: RealtimeEvent): string {
  if (!event || event.version !== 1 || !EVENT_TYPES.includes(event.type)) {
    throw new TypeError("Realtime event type or version is unsupported");
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(event.id) ||
      !event.subjectId || event.subjectId.length > 256) {
    throw new TypeError("Realtime event identity is invalid");
  }
  if (!Number.isFinite(Date.parse(event.occurredAt))) throw new TypeError("Realtime event timestamp is invalid");
  if (event.conversationId !== undefined &&
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(event.conversationId)) {
    throw new TypeError("Realtime conversation ID is invalid");
  }
  let serialized: string | undefined;
  try { serialized = JSON.stringify(event.payload); } catch { throw new TypeError("Realtime payload is not serializable"); }
  if (serialized === undefined || new TextEncoder().encode(serialized).byteLength > MAX_PAYLOAD_BYTES) {
    throw new TypeError("Realtime payload exceeds the 16 KiB limit");
  }
  return serialized;
}
function mapEvent(row: EventRow): RealtimeEvent {
  if (row.version !== 1 || !EVENT_TYPES.includes(row.event_type)) {
    throw new Error("Stored realtime event has an unsupported version or type");
  }
  return {
    id: row.id, version: 1, type: row.event_type, occurredAt: toIso(row.occurred_at),
    subjectId: row.recipient_subject,
    ...(row.conversation_id ? { conversationId: row.conversation_id } : {}),
    payload: row.payload
  };
}

/**
 * Durable, recipient-scoped event log. subjectId is the authorized recipient
 * subject for this storage contract, not a client-supplied actor identity.
 * Producers must resolve and authorize recipients before append.
 */
export class SqlRealtimeEventRepository implements RealtimeEventRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async append(event: RealtimeEvent): Promise<void> {
    const payload = validateEvent(event);
    const result = await this.db.query({
      text: `insert into connect.realtime_events
                (id, recipient_subject, version, event_type, occurred_at, conversation_id, payload)
            values ($1, $2, 1, $3, $4::timestamptz, $5, $6::jsonb)
            on conflict (id) do nothing`,
      values: [
        event.id, event.subjectId, event.type, new Date(event.occurredAt).toISOString(),
        event.conversationId ?? null, payload
      ]
    });
    // A conflict is an idempotent replay. The ID must be globally unique in this table.
    if (result.rowCount > 1) throw new Error("Realtime event append returned an invalid row count");
  }

  async listForActor(actor: RequestActor, after?: RealtimeCursor, limit = 50): Promise<readonly RealtimeEvent[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new TypeError("Realtime event limit must be between 1 and 100");
    }
    const cursor = parseCursor(after);
    const values: unknown[] = [actor.subject, limit];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (e.occurred_at, e.id) > ($3::timestamptz, $4)";
    }
    const result = await this.db.query<EventRow>({
      text: `select e.id, e.recipient_subject, e.version, e.event_type,
                   e.occurred_at, e.conversation_id, e.payload
            from connect.realtime_events e
            where e.recipient_subject = $1
              ${cursorSql}
            order by e.occurred_at asc, e.id asc
            limit $2`,
      values
    });
    return result.rows.map(mapEvent);
  }
}

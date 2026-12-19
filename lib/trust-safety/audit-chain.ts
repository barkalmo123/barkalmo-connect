import { createHash, timingSafeEqual } from "node:crypto";

export interface AuditHashInput {
  id: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  actorSubject: string | null;
  actorRole: string;
  occurredAt: string;
  reason: string;
  previousEventHash: string | null;
  metadata: Readonly<Record<string, unknown>>;
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Audit metadata contains a non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return "[" + value.map(canonicalize).join(",") + "]";
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return "{" + keys.map((key) => JSON.stringify(key) + ":" + canonicalize(record[key])).join(",") + "}";
  }
  throw new TypeError("Audit metadata must contain only JSON values");
}

export function canonicalAuditPayload(input: AuditHashInput): string {
  if (!input.id || !input.aggregateType || !input.aggregateId || !input.eventType ||
      !input.actorRole || !input.reason || !Number.isFinite(Date.parse(input.occurredAt))) {
    throw new TypeError("Audit event is missing required fields");
  }
  if (input.previousEventHash !== null && !/^[a-f0-9]{64}$/.test(input.previousEventHash)) {
    throw new TypeError("Previous audit hash is invalid");
  }
  return canonicalize({
    id: input.id,
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    eventType: input.eventType,
    actorSubject: input.actorSubject,
    actorRole: input.actorRole,
    occurredAt: new Date(input.occurredAt).toISOString(),
    reason: input.reason,
    previousEventHash: input.previousEventHash,
    metadata: input.metadata
  });
}

export function hashAuditEvent(input: AuditHashInput): string {
  return createHash("sha256").update(canonicalAuditPayload(input), "utf8").digest("hex");
}

export function verifyAuditEvent(input: AuditHashInput, expectedHash: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(expectedHash)) return false;
  try {
    const actual = Buffer.from(hashAuditEvent(input), "hex");
    const expected = Buffer.from(expectedHash, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function verifyAuditChain(events: readonly (AuditHashInput & { eventHash: string })[]): {
  valid: boolean;
  checked: number;
  failedAt?: string;
} {
  let previous: string | null = null;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    if (event.previousEventHash !== previous || !verifyAuditEvent(event, event.eventHash)) {
      return { valid: false, checked: index, failedAt: event.id };
    }
    previous = event.eventHash;
  }
  return { valid: true, checked: events.length };
}

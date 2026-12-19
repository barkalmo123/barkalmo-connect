/**
 * Contracts for distributed request throttling and idempotent mutations.
 *
 * These interfaces intentionally have no in-memory or database implementation.
 * Production adapters must be atomic across all app instances and fail closed
 * for sensitive mutations when the protection store is unavailable.
 */
export type RateLimitScope =
  | "authenticated-user"
  | "anonymous-session"
  | "ip-prefix"
  | "provider-account";

export interface RateLimitPolicy {
  /** Stable policy identifier, e.g. "message-send". */
  name: string;
  scope: RateLimitScope;
  /** Maximum accepted operations in the rolling window. */
  maximum: number;
  windowSeconds: number;
  /** Optional short burst allowance, bounded by the adapter. */
  burst?: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds?: number;
}

export interface RateLimitStore {
  /**
   * Atomically consume one operation. Implementations must use a server-derived
   * scope key, never a client-supplied user ID or arbitrary request header.
   */
  consume(input: {
    policy: RateLimitPolicy;
    scopeKey: string;
    now: string;
  }): Promise<RateLimitDecision>;
}

export type IdempotencyState = "in-progress" | "completed" | "failed-retryable";

export interface IdempotencyRecord<T = unknown> {
  key: string;
  actorSubject: string;
  operation: string;
  requestFingerprint: string;
  state: IdempotencyState;
  createdAt: string;
  expiresAt: string;
  response?: T;
}

export type IdempotencyBeginResult<T = unknown> =
  | { kind: "started"; record: IdempotencyRecord<T> }
  | { kind: "replay"; response: T }
  | { kind: "conflict" }
  | { kind: "in-progress" };

export interface IdempotencyStore {
  /**
   * Atomically reserve (actor, operation, key). A key reused with a different
   * request fingerprint must return conflict, never replay another response.
   */
  begin<T>(input: {
    actorSubject: string;
    operation: string;
    key: string;
    requestFingerprint: string;
    now: string;
    expiresAt: string;
  }): Promise<IdempotencyBeginResult<T>>;

  complete<T>(input: {
    actorSubject: string;
    operation: string;
    key: string;
    requestFingerprint: string;
    response: T;
    completedAt: string;
  }): Promise<void>;

  markRetryable(input: {
    actorSubject: string;
    operation: string;
    key: string;
    requestFingerprint: string;
    failedAt: string;
  }): Promise<void>;
}

/** Recommended conservative defaults; tune only from measured abuse data. */
export const RATE_LIMIT_POLICIES: Readonly<Record<string, RateLimitPolicy>> = {
  "post-create": { name: "post-create", scope: "authenticated-user", maximum: 10, windowSeconds: 60 },
  "comment-create": { name: "comment-create", scope: "authenticated-user", maximum: 30, windowSeconds: 60 },
  "message-send": { name: "message-send", scope: "authenticated-user", maximum: 20, windowSeconds: 60 },
  "follow-change": { name: "follow-change", scope: "authenticated-user", maximum: 30, windowSeconds: 60 },
  "media-upload-ticket": { name: "media-upload-ticket", scope: "authenticated-user", maximum: 10, windowSeconds: 300 },
  "login-attempt": { name: "login-attempt", scope: "ip-prefix", maximum: 10, windowSeconds: 300 }
};

export function assertValidIdempotencyKey(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(value)) {
    throw new TypeError("idempotencyKey must be a 16 to 128 character token");
  }
  return value;
}

import type { ConnectDatabase } from "./contracts";
import type {
  NotificationDeliveryRepository,
  NotificationPreferenceRepository,
  NotificationRepository,
  Page,
  PageRequest,
  RequestActor
} from "../social/repositories";
import type {
  NotificationCategory,
  NotificationChannel,
  NotificationDelivery,
  NotificationDeliveryStatus,
  NotificationFrequency,
  NotificationPreference,
  UserNotification
} from "../social/types";

interface NotificationRow extends Record<string, unknown> {
  id: string; recipient_subject: string; actor_subject: string | null;
  category: string; target_type: string | null; target_id: string | null; safe_preview: string;
  read_at: string | Date | null; created_at: string | Date;
}
interface PreferenceRow extends Record<string, unknown> {
  central_subject: string; channel: string; category: NotificationCategory;
  frequency: string; updated_at: string | Date;
}
interface DeliveryRow extends Record<string, unknown> {
  id: string; notification_id: string; recipient_subject: string;
  channel: NotificationChannel; delivery_state: NotificationDeliveryStatus; attempt_count: number;
  next_attempt_at: string | Date | null; provider_message_id: string | null;
  last_error_code: string | null; created_at: string | Date; updated_at: string | Date;
}
function iso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function mapNotification(row: NotificationRow): UserNotification {
  return {
    id: row.id, recipientId: row.recipient_subject,
    ...(row.actor_subject ? { actorId: row.actor_subject } : {}),
    kind: row.category as UserNotification["kind"],
    ...(row.target_type ? { resourceType: row.target_type } : {}),
    ...(row.target_id ? { resourceId: row.target_id } : {}),
    ...(row.read_at ? { readAt: iso(row.read_at) } : {}),
    createdAt: iso(row.created_at)
  };
}
function mapPreference(row: PreferenceRow): NotificationPreference {
  return {
    userId: row.central_subject, channel: (row.channel === "in_app" ? "in-app" : row.channel) as NotificationChannel, category: row.category,
    frequency: (row.frequency === "daily_digest" ? "daily-digest" : row.frequency) as NotificationFrequency, updatedAt: iso(row.updated_at)
  };
}
function mapDelivery(row: DeliveryRow): NotificationDelivery {
  return {
    id: row.id, notificationId: row.notification_id, recipientId: row.recipient_subject,
    channel: row.channel, status: row.delivery_state, attempts: row.attempt_count,
    ...(row.next_attempt_at ? { nextAttemptAt: iso(row.next_attempt_at) } : {}),
    ...(row.provider_message_id ? { providerMessageId: row.provider_message_id } : {}),
    ...(row.last_error_code ? { lastErrorCode: row.last_error_code } : {}),
    createdAt: iso(row.created_at), updatedAt: iso(row.updated_at)
  };
}
function pageCursor(cursor?: string): { at: string; id: string } | undefined {
  if (!cursor) return undefined;
  const split = cursor.indexOf("~");
  if (split < 1) throw new TypeError("notification cursor is invalid");
  const at = cursor.slice(0, split), id = cursor.slice(split + 1);
  if (!Number.isFinite(Date.parse(at)) || !id || id.length > 128) throw new TypeError("notification cursor is invalid");
  return { at: new Date(at).toISOString(), id };
}
function assertPage(page: PageRequest): void {
  if (!Number.isInteger(page.limit) || page.limit < 1 || page.limit > 100) {
    throw new TypeError("page limit must be between 1 and 100");
  }
}

export class SqlNotificationRepository implements NotificationRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async listOwn(actor: RequestActor, page: PageRequest): Promise<Page<UserNotification>> {
    assertPage(page);
    const cursor = pageCursor(page.cursor);
    const values: unknown[] = [actor.subject, page.limit + 1];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (n.created_at, n.id) < ($3::timestamptz, $4::uuid)";
    }
    const result = await this.db.query<NotificationRow>({
      text: `select n.id, n.recipient_subject, n.actor_subject, n.category,
                   n.target_type, n.target_id, n.read_at, n.created_at
            from connect.notifications n
            where n.recipient_subject = $1
              ${cursorSql}
            order by n.created_at desc, n.id desc
            limit $2`,
      values
    });
    const hasMore = result.rows.length > page.limit;
    const items = result.rows.slice(0, page.limit).map(mapNotification);
    const last = result.rows[page.limit - 1];
    return {
      items,
      ...(hasMore && last ? { nextCursor: iso(last.created_at) + "~" + last.id } : {})
    };
  }

  async unreadCount(actor: RequestActor): Promise<number> {
    const result = await this.db.query<{ count: string | number } & Record<string, unknown>>({
      text: "select count(*)::bigint as count from connect.notifications where recipient_subject = $1 and read_at is null",
      values: [actor.subject]
    });
    const count = Number(result.rows[0]?.count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("Unread notification count is invalid");
    return count;
  }

  async markRead(actor: RequestActor, notificationId: string): Promise<void> {
    const result = await this.db.query({
      text: "update connect.notifications set read_at = coalesce(read_at, now()) where id = $1::uuid and recipient_subject = $2",
      values: [notificationId, actor.subject]
    });
    if (!result.rowCount) throw new Error("Notification was not found");
  }

  async markAllRead(actor: RequestActor): Promise<void> {
    await this.db.query({
      text: "update connect.notifications set read_at = now() where recipient_subject = $1 and read_at is null",
      values: [actor.subject]
    });
  }
}

export class SqlNotificationPreferenceRepository implements NotificationPreferenceRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async listOwn(actor: RequestActor): Promise<readonly NotificationPreference[]> {
    const result = await this.db.query<PreferenceRow>({
      text: `select central_subject, channel, category, frequency, updated_at
            from connect.notification_preferences
            where central_subject = $1
            order by channel asc, category asc`,
      values: [actor.subject]
    });
    return result.rows.map(mapPreference);
  }

  async setOwn(actor: RequestActor, input: {
    channel: NotificationChannel; category: NotificationCategory; frequency: NotificationFrequency;
  }): Promise<NotificationPreference> {
    if (!["in-app", "email", "push"].includes(input.channel) ||
        !["social", "messages", "communities", "security", "product"].includes(input.category) ||
        !["immediate", "daily-digest", "off"].includes(input.frequency)) {
      throw new TypeError("Notification preference is invalid");
    }
    // In-app notifications are the durable source of truth and cannot be disabled.
    if (input.channel === "in-app" && input.frequency === "off") {
      throw new TypeError("In-app notifications cannot be disabled");
    }
    const result = await this.db.query<PreferenceRow>({
      text: `insert into connect.notification_preferences as existing_preference
                (central_subject, channel, category, frequency)
            values ($1, $2, $3, $4)
            on conflict (central_subject, channel, category)
            do update set frequency = excluded.frequency, updated_at = now()
            returning central_subject, channel, category, frequency, updated_at`,
      values: [actor.subject, input.channel === "in-app" ? "in_app" : input.channel, input.category, input.frequency === "daily-digest" ? "daily_digest" : input.frequency]
    });
    if (!result.rows[0]) throw new Error("Notification preference update failed");
    return mapPreference(result.rows[0]);
  }
}

/** Worker-only operations; never expose claimDue or delivery state mutation to clients. */
export class SqlNotificationDeliveryRepository implements NotificationDeliveryRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async enqueue(notificationId: string, recipientId: string, channel: NotificationChannel): Promise<NotificationDelivery> {
    if (!["email", "push"].includes(channel)) throw new TypeError("Notification channel is invalid");
    const result = await this.db.query<DeliveryRow>({
      text: `insert into connect.notification_deliveries
                (notification_id, recipient_subject, channel, delivery_state, attempt_count, next_attempt_at)
            select n.id, n.recipient_subject, $3, 'queued', 0, now()
            from connect.notifications n
            where n.id = $1::uuid and n.recipient_subject = $2
            on conflict (notification_id, channel)
            do update set notification_id = excluded.notification_id
            returning id, notification_id, recipient_subject, channel, delivery_state, attempt_count,
                      next_attempt_at, provider_message_id, last_error_code, created_at, updated_at`,
      values: [notificationId, recipientId, channel]
    });
    if (!result.rows[0]) throw new Error("Notification is unavailable for delivery");
    return mapDelivery(result.rows[0]);
  }

  async claimDue(limit: number): Promise<readonly NotificationDelivery[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new TypeError("claim limit must be between 1 and 100");
    return this.db.transaction(async tx => {
      const result = await tx.query<DeliveryRow>({
        text: `with due as (
                select id from connect.notification_deliveries
                where delivery_state in ('queued', 'failed') and next_attempt_at <= now()
                order by next_attempt_at asc, created_at asc, id asc
                for update skip locked
                limit $1
              )
              update connect.notification_deliveries d
              set delivery_state = 'processing', attempt_count = d.attempt_count + 1, updated_at = now()
              from due
              where d.id = due.id
              returning d.id, d.notification_id, d.recipient_subject, d.channel, d.delivery_state,
                        d.attempt_count, d.next_attempt_at, d.provider_message_id, d.last_error_code,
                        d.created_at, d.updated_at`,
        values: [limit]
      });
      return result.rows.map(mapDelivery);
    });
  }

  async markSent(deliveryId: string, providerMessageId?: string): Promise<void> {
    if (providerMessageId !== undefined && (providerMessageId.length < 1 || providerMessageId.length > 256)) {
      throw new TypeError("Provider message ID is invalid");
    }
    const result = await this.db.query({
      text: `update connect.notification_deliveries
            set delivery_state = 'sent', provider_message_id = $2, last_error_code = null, updated_at = now()
            where id = $1::uuid and delivery_state = 'processing'`,
      values: [deliveryId, providerMessageId ?? null]
    });
    if (!result.rowCount) throw new Error("Processing delivery was not found");
  }

  async markFailed(deliveryId: string, errorCode: string, retryAt?: string): Promise<void> {
    if (!/^[A-Z0-9_-]{1,64}$/.test(errorCode)) throw new TypeError("Delivery error code is invalid");
    if (retryAt !== undefined && !Number.isFinite(Date.parse(retryAt))) throw new TypeError("Retry time is invalid");
    const result = await this.db.query({
      text: `update connect.notification_deliveries
            set delivery_state = 'failed', last_error_code = $2,
                next_attempt_at = coalesce($3::timestamptz, now() + interval '5 minutes'), updated_at = now()
            where id = $1::uuid and delivery_state = 'processing'`,
      values: [deliveryId, errorCode, retryAt ?? null]
    });
    if (!result.rowCount) throw new Error("Processing delivery was not found");
  }
}

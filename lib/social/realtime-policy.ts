import type { NotificationCategory, NotificationChannel, NotificationFrequency, NotificationPreference, RealtimeEvent } from "./types";

/** In-app records remain available even when external notification channels are off. */
export function shouldDeliverNotification(input: {
  channel: NotificationChannel;
  category: NotificationCategory;
  preferences: readonly NotificationPreference[];
}): boolean {
  if (input.channel === "in-app") return true;
  const preference = input.preferences.find(item =>
    item.channel === input.channel && item.category === input.category
  );
  return preference !== undefined && preference.frequency !== "off";
}

export function notificationFrequency(input: {
  channel: NotificationChannel;
  category: NotificationCategory;
  preferences: readonly NotificationPreference[];
}): NotificationFrequency {
  if (input.channel === "in-app") return "immediate";
  return input.preferences.find(item =>
    item.channel === input.channel && item.category === input.category
  )?.frequency ?? "off";
}

/**
 * Realtime delivery must be scoped to the authenticated subject and verified
 * server-side against conversation membership / notification ownership.
 * This predicate is only an additional guard, not a substitute for lookup.
 */
export function mayReceiveRealtimeEvent(input: {
  authenticatedSubject: string;
  authorizedRecipientIds: ReadonlySet<string>;
  event: RealtimeEvent;
}): boolean {
  return input.authenticatedSubject.length > 0 &&
    input.authorizedRecipientIds.has(input.authenticatedSubject) &&
    input.event.subjectId.length > 0;
}

/** Idempotency keys are opaque, bounded tokens generated per client mutation. */
export function isValidIdempotencyKey(value: string): boolean {
  return /^[A-Za-z0-9_-]{16,128}$/.test(value);
}

/** Push/email previews must not contain message bodies or private resource data. */
export function safeNotificationPreview(input: {
  category: NotificationCategory;
  title: string;
}): { category: NotificationCategory; title: string } {
  return {
    category: input.category,
    title: input.title.replace(/[\r\n\u0000-\u001f]/g, " ").slice(0, 100)
  };
}

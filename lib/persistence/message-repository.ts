import type { ConnectDatabase } from "./contracts";
import type { MessageRepository, Page, PageRequest, RequestActor } from "../social/repositories";
import type { DirectMessage, MessageReadCursor } from "../social/types";

interface MessageRow extends Record<string, unknown> {
  id: string; conversation_id: string; sender_subject: string; body: string;
  attachment_ids: string[] | null; created_at: string | Date;
  edited_at: string | Date | null; deleted_at: string | Date | null;
}
interface ReadRow extends Record<string, unknown> {
  conversation_id: string; user_subject: string; last_read_message_id: string; read_at: string | Date;
}
function iso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function mapMessage(row: MessageRow): DirectMessage {
  return {
    id: row.id, conversationId: row.conversation_id, senderId: row.sender_subject,
    body: row.deleted_at ? "" : row.body,
    attachmentIds: row.deleted_at ? [] : (row.attachment_ids ?? []),
    createdAt: iso(row.created_at),
    ...(row.edited_at ? { editedAt: iso(row.edited_at) } : {}),
    ...(row.deleted_at ? { deletedAt: iso(row.deleted_at) } : {})
  };
}
function mapRead(row: ReadRow): MessageReadCursor {
  return {
    conversationId: row.conversation_id, userId: row.user_subject,
    lastReadMessageId: row.last_read_message_id, readAt: iso(row.read_at)
  };
}
function validatePage(request: PageRequest): void {
  if (!Number.isInteger(request.limit) || request.limit < 1 || request.limit > 100) {
    throw new TypeError("page limit must be between 1 and 100");
  }
}
function parseCursor(cursor?: string): { at: string; id: string } | undefined {
  if (!cursor) return undefined;
  const index = cursor.indexOf("~");
  if (index < 1) throw new TypeError("cursor is invalid");
  const at = cursor.slice(0, index), id = cursor.slice(index + 1);
  if (!Number.isFinite(Date.parse(at)) || !id || id.length > 128) throw new TypeError("cursor is invalid");
  return { at: new Date(at).toISOString(), id };
}

/**
 * Message adapter. It assumes the connect schema described in
 * docs/CONNECT_SCHEMA_PLAN.md. All actors must come from verified sessions.
 */
export class SqlMessageRepository implements MessageRepository {
  constructor(private readonly db: ConnectDatabase) {}

  async listConversationMessages(actor: RequestActor, conversationId: string, request: PageRequest): Promise<Page<DirectMessage>> {
    validatePage(request);
    const cursor = parseCursor(request.cursor);
    const values: unknown[] = [conversationId, actor.subject, request.limit + 1];
    let cursorSql = "";
    if (cursor) {
      values.push(cursor.at, cursor.id);
      cursorSql = "and (m.created_at, m.id) < ($4::timestamptz, $5::uuid)";
    }
    const result = await this.db.query<MessageRow>({
      text: `select m.id, m.conversation_id, m.sender_subject, m.body,
                   (select coalesce(array_agg(ma.media_id order by ma.position), '{}'::uuid[]) from connect.message_attachments ma where ma.message_id = m.id) as attachment_ids, m.created_at, m.edited_at, m.deleted_at
            from connect.messages m
            where m.conversation_id = $1::uuid
              and exists (
                select 1 from connect.conversation_participants self
                where self.conversation_id = m.conversation_id
                  and self.user_subject = $2 and self.status = 'active'
              )
              and not exists (
                select 1
                from connect.conversation_participants other
                join connect.blocks b
                  on (b.blocker_subject = $2 and b.blocked_subject = other.user_subject)
                  or (b.blocker_subject = other.user_subject and b.blocked_subject = $2)
                where other.conversation_id = m.conversation_id
                  and other.status = 'active' and other.user_subject <> $2
              )
              ${cursorSql}
            order by m.created_at desc, m.id desc limit $3`,
      values
    });
    const hasMore = result.rows.length > request.limit;
    const rows = result.rows.slice(0, request.limit);
    const last = rows[rows.length - 1];
    return {
      items: rows.map(mapMessage),
      ...(hasMore && last ? { nextCursor: iso(last.created_at) + "~" + last.id } : {})
    };
  }

  async send(actor: RequestActor, input: {
    conversationId: string; body: string; attachmentIds: readonly string[]; idempotencyKey: string;
  }): Promise<DirectMessage> {
    const body = input.body.trim();
    if (!body || body.length > 4000) throw new TypeError("message body must contain 1 to 4000 characters");
    if (!input.idempotencyKey || input.idempotencyKey.length > 128) throw new TypeError("idempotency key is invalid");
    if (input.attachmentIds.length > 10 || new Set(input.attachmentIds).size !== input.attachmentIds.length) {
      throw new TypeError("message attachment list is invalid");
    }

    return this.db.transaction(async tx => {
      const previous = await tx.query<MessageRow>({
        text: `select id, conversation_id, sender_subject, body, attachment_ids,
                     created_at, edited_at, deleted_at
              from connect.messages
              where conversation_id = $1::uuid and sender_subject = $2 and idempotency_key = $3
              limit 1`,
        values: [input.conversationId, actor.subject, input.idempotencyKey]
      });
      if (previous.rows[0]) return mapMessage(previous.rows[0]);

      if (input.attachmentIds.length) {
        const attachments = await tx.query<{ id: string } & Record<string, unknown>>({
          text: `select id from connect.media_assets
                where id = any($1::uuid[]) and owner_subject = $2 and scan_status = 'clean'`,
          values: [input.attachmentIds, actor.subject]
        });
        if (attachments.rowCount !== input.attachmentIds.length) {
          throw new Error("One or more message attachments are unavailable");
        }
      }

      const inserted = await tx.query<MessageRow>({
        text: `insert into connect.messages
                (conversation_id, sender_subject, body, attachment_ids, idempotency_key)
              select c.id, $2, $3, $4::uuid[], $5
              from connect.conversations c
              where c.id = $1::uuid
                and exists (
                  select 1 from connect.conversation_participants self
                  where self.conversation_id = c.id and self.user_subject = $2 and self.status = 'active'
                )
                and not exists (
                  select 1
                  from connect.conversation_participants other
                  join connect.blocks b
                    on (b.blocker_subject = $2 and b.blocked_subject = other.user_subject)
                    or (b.blocker_subject = other.user_subject and b.blocked_subject = $2)
                  where other.conversation_id = c.id
                    and other.status = 'active' and other.user_subject <> $2
                )
              returning id, conversation_id, sender_subject, body, attachment_ids,
                        created_at, edited_at, deleted_at`,
        values: [input.conversationId, actor.subject, body, input.idempotencyKey]
      });
      if (!inserted.rows[0]) throw new Error("Conversation is unavailable or messaging is blocked");
      return mapMessage(inserted.rows[0]);
    });
  }

  async editOwn(actor: RequestActor, input: { messageId: string; body: string }): Promise<DirectMessage> {
    const body = input.body.trim();
    if (!body || body.length > 4000) throw new TypeError("message body must contain 1 to 4000 characters");
    const result = await this.db.query<MessageRow>({
      text: `update connect.messages m
            set body = $3, edited_at = now()
            where m.id = $1::uuid and m.sender_subject = $2 and m.deleted_at is null
              and exists (
                select 1 from connect.conversation_participants p
                where p.conversation_id = m.conversation_id
                  and p.user_subject = $2 and p.status = 'active'
              )
            returning m.id, m.conversation_id, m.sender_subject, m.body, m.attachment_ids,
                      m.created_at, m.edited_at, m.deleted_at`,
      values: [input.messageId, actor.subject, body]
    });
    if (!result.rows[0]) throw new Error("Message was not found or cannot be edited");
    return mapMessage(result.rows[0]);
  }

  async deleteOwn(actor: RequestActor, messageId: string): Promise<void> {
    const result = await this.db.query({
      text: `update connect.messages m set deleted_at = now(), body = ''
            where m.id = $1::uuid and m.sender_subject = $2 and m.deleted_at is null
              and exists (
                select 1 from connect.conversation_participants p
                where p.conversation_id = m.conversation_id
                  and p.user_subject = $2 and p.status = 'active'
              )`,
      values: [messageId, actor.subject]
    });
    if (!result.rowCount) throw new Error("Message was not found or already deleted");
    await this.db.query({
      text: "delete from connect.message_attachments where message_id = $1::uuid",
      values: [messageId]
    });
  }

  async markRead(actor: RequestActor, input: { conversationId: string; lastReadMessageId: string }): Promise<MessageReadCursor> {
    const result = await this.db.query<ReadRow>({
      text: `insert into connect.message_read_cursors as existing_cursor
                (conversation_id, user_subject, last_read_message_id, read_at)
              select m.conversation_id, $2, m.id, now()
              from connect.messages m
              where m.conversation_id = $1::uuid and m.id = $3::uuid
                and exists (
                  select 1 from connect.conversation_participants p
                  where p.conversation_id = m.conversation_id
                    and p.user_subject = $2 and p.status = 'active'
                )
              on conflict (conversation_id, user_subject)
              do update set
                last_read_message_id = case
                  when exists (
                    select 1 from connect.messages newer
                    where newer.id = excluded.last_read_message_id
                      and (newer.created_at, newer.id) >= (
                        select current_message.created_at, current_message.id
                        from connect.messages current_message
                        where current_message.id = existing_cursor.last_read_message_id
                      )
                  ) then excluded.last_read_message_id
                  else existing_cursor.last_read_message_id end,
                read_at = now()
              returning conversation_id, user_subject, last_read_message_id, read_at`,
      values: [input.conversationId, actor.subject, input.lastReadMessageId]
    });
    if (!result.rows[0]) throw new Error("Message or active conversation membership was not found");
    return mapRead(result.rows[0]);
  }
}

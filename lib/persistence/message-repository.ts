import type { ConnectDatabase } from "./contracts";
import type { MessageRepository, Page, PageRequest, RequestActor } from "../social/repositories";
import type { DirectMessage, MessageReadCursor } from "../social/types";

interface MessageRow extends Record<string, unknown> {
  id: string; conversation_id: string; sender_subject: string; body: string;
  attachment_ids: string[] | null; created_at: string | Date;
  edited_at: string | Date | null; deleted_at: string | Date | null;
}
interface ReadRow extends Record<string, unknown> {
  conversation_id: string; participant_subject: string; last_read_message_id: string; last_read_at: string | Date;
}
function iso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function mapMessage(row: MessageRow): DirectMessage {
  const deleted = row.deleted_at !== null;
  return {
    id: row.id, conversationId: row.conversation_id, senderId: row.sender_subject,
    body: deleted ? "" : row.body,
    attachmentIds: deleted ? [] : (row.attachment_ids ?? []),
    createdAt: iso(row.created_at),
    ...(row.edited_at ? { editedAt: iso(row.edited_at) } : {}),
    ...(row.deleted_at ? { deletedAt: iso(row.deleted_at) } : {})
  };
}
function mapRead(row: ReadRow): MessageReadCursor {
  return { conversationId: row.conversation_id, userId: row.participant_subject,
    lastReadMessageId: row.last_read_message_id, readAt: iso(row.last_read_at) };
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
const MESSAGE_COLUMNS = `m.id, m.conversation_id, m.sender_subject, m.body,
  (select coalesce(array_agg(ma.media_id order by ma.position), '{}'::uuid[])
   from connect.message_attachments ma where ma.message_id = m.id) as attachment_ids,
  m.created_at, m.edited_at, m.deleted_at`;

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
      text: `select ${MESSAGE_COLUMNS}
        from connect.messages m
        where m.conversation_id = $1::uuid
          and (m.moderation_state = 'approved' or m.sender_subject = $2)
          and exists (select 1 from connect.conversation_participants self
            where self.conversation_id = m.conversation_id
              and self.participant_subject = $2 and self.participant_state = 'active')
          and not exists (
            select 1 from connect.conversation_participants other
            join connect.blocks b
              on (b.blocker_subject = $2 and b.blocked_subject = other.participant_subject)
              or (b.blocker_subject = other.participant_subject and b.blocked_subject = $2)
            where other.conversation_id = m.conversation_id
              and other.participant_state = 'active' and other.participant_subject <> $2
          )
          ${cursorSql}
        order by m.created_at desc, m.id desc limit $3`,
      values
    });
    const hasMore = result.rows.length > request.limit;
    const rows = result.rows.slice(0, request.limit);
    const last = rows[rows.length - 1];
    return { items: rows.map(mapMessage),
      ...(hasMore && last ? { nextCursor: iso(last.created_at) + "~" + last.id } : {}) };
  }

  async send(actor: RequestActor, input: {
    conversationId: string; body: string; attachmentIds: readonly string[]; idempotencyKey: string;
  }): Promise<DirectMessage> {
    const body = input.body.trim();
    if (!body || body.length > 4000) throw new TypeError("message body must contain 1 to 4000 characters");
    if (!input.idempotencyKey || input.idempotencyKey.length < 8 || input.idempotencyKey.length > 128) throw new TypeError("idempotency key is invalid");
    if (input.attachmentIds.length > 10 || new Set(input.attachmentIds).size !== input.attachmentIds.length) {
      throw new TypeError("message attachment list is invalid");
    }
    return this.db.transaction(async tx => {
      const previous = await tx.query<MessageRow>({
        text: `select ${MESSAGE_COLUMNS} from connect.messages m
          where m.conversation_id = $1::uuid and m.sender_subject = $2 and m.client_idempotency_key = $3 limit 1`,
        values: [input.conversationId, actor.subject, input.idempotencyKey]
      });
      if (previous.rows[0]) return mapMessage(previous.rows[0]);

      if (input.attachmentIds.length) {
        const owned = await tx.query<{ id: string } & Record<string, unknown>>({
          text: `select id from connect.media_assets
            where id = any($1::uuid[]) and owner_subject = $2 and scan_status = 'clean'`,
          values: [input.attachmentIds, actor.subject]
        });
        if (owned.rowCount !== input.attachmentIds.length) throw new Error("One or more message attachments are unavailable");
      }
      const inserted = await tx.query<{ id: string } & Record<string, unknown>>({
        text: `insert into connect.messages (conversation_id, sender_subject, body, client_idempotency_key)
          select c.id, $2, $3, $4 from connect.conversations c
          where c.id = $1::uuid
            and exists (select 1 from connect.conversation_participants self
              where self.conversation_id = c.id and self.participant_subject = $2 and self.participant_state = 'active')
            and not exists (
              select 1 from connect.conversation_participants other
              join connect.blocks b
                on (b.blocker_subject = $2 and b.blocked_subject = other.participant_subject)
                or (b.blocker_subject = other.participant_subject and b.blocked_subject = $2)
              where other.conversation_id = c.id and other.participant_state = 'active' and other.participant_subject <> $2
            )
          returning id`,
        values: [input.conversationId, actor.subject, body, input.idempotencyKey]
      });
      if (!inserted.rows[0]) throw new Error("Conversation is unavailable or messaging is blocked");
      for (let position = 0; position < input.attachmentIds.length; position++) {
        await tx.query({
          text: "insert into connect.message_attachments (message_id, media_id, position) values ($1::uuid, $2::uuid, $3)",
          values: [inserted.rows[0].id, input.attachmentIds[position], position]
        });
      }
      const hydrated = await tx.query<MessageRow>({
        text: `select ${MESSAGE_COLUMNS} from connect.messages m where m.id = $1::uuid`,
        values: [inserted.rows[0].id]
      });
      if (!hydrated.rows[0]) throw new Error("Message could not be loaded after insertion");
      return mapMessage(hydrated.rows[0]);
    });
  }

  async editOwn(actor: RequestActor, input: { messageId: string; body: string }): Promise<DirectMessage> {
    const body = input.body.trim();
    if (!body || body.length > 4000) throw new TypeError("message body must contain 1 to 4000 characters");
    const result = await this.db.query<MessageRow>({
      text: `update connect.messages m set body = $3, edited_at = now()
        where m.id = $1::uuid and m.sender_subject = $2 and m.deleted_at is null
          and exists (select 1 from connect.conversation_participants p
            where p.conversation_id = m.conversation_id and p.participant_subject = $2 and p.participant_state = 'active')
        returning ${MESSAGE_COLUMNS}`,
      values: [input.messageId, actor.subject, body]
    });
    if (!result.rows[0]) throw new Error("Message was not found or cannot be edited");
    return mapMessage(result.rows[0]);
  }

  async deleteOwn(actor: RequestActor, messageId: string): Promise<void> {
    await this.db.transaction(async tx => {
      const result = await tx.query<{ id: string } & Record<string, unknown>>({
        text: `update connect.messages m set deleted_at = now(), body = ''
          where m.id = $1::uuid and m.sender_subject = $2 and m.deleted_at is null
            and exists (select 1 from connect.conversation_participants p
              where p.conversation_id = m.conversation_id and p.participant_subject = $2 and p.participant_state = 'active')
          returning m.id`,
        values: [messageId, actor.subject]
      });
      if (!result.rows[0]) throw new Error("Message was not found or already deleted");
      await tx.query({ text: "delete from connect.message_attachments where message_id = $1::uuid",
        values: [messageId] });
    });
  }

  async markRead(actor: RequestActor, input: { conversationId: string; lastReadMessageId: string }): Promise<MessageReadCursor> {
    return this.db.transaction(async tx => {
      const target = await tx.query<{ id: string; created_at: string | Date } & Record<string, unknown>>({
        text: `select m.id, m.created_at from connect.messages m
          where m.id = $1::uuid and m.conversation_id = $2::uuid
            and (m.moderation_state = 'approved' or m.sender_subject = $3)
            and exists (select 1 from connect.conversation_participants p
              where p.conversation_id = m.conversation_id and p.participant_subject = $3 and p.participant_state = 'active')`,
        values: [input.lastReadMessageId, input.conversationId, actor.subject]
      });
      if (!target.rows[0]) throw new Error("Message or active conversation membership was not found");
      const current = await tx.query<{ id: string; created_at: string | Date } & Record<string, unknown>>({
        text: `select m.id, m.created_at from connect.message_read_cursors c
          join connect.messages m on m.id = c.last_read_message_id
          where c.conversation_id = $1::uuid and c.participant_subject = $2 for update`,
        values: [input.conversationId, actor.subject]
      });
      const targetTime = new Date(target.rows[0].created_at).getTime();
      const currentTime = current.rows[0] ? new Date(current.rows[0].created_at).getTime() : -1;
      const newer = !current.rows[0] || targetTime > currentTime ||
        (targetTime === currentTime && input.lastReadMessageId >= current.rows[0].id);
      const saved = await tx.query<ReadRow>({
        text: `insert into connect.message_read_cursors
          (conversation_id, participant_subject, last_read_message_id, last_read_at)
          values ($1::uuid, $2, $3::uuid, now())
          on conflict (conversation_id, participant_subject) do update
            set last_read_message_id = case when $4 then excluded.last_read_message_id
              else connect.message_read_cursors.last_read_message_id end,
                last_read_at = now()
          returning conversation_id, participant_subject, last_read_message_id, last_read_at`,
        values: [input.conversationId, actor.subject, input.lastReadMessageId, newer]
      });
      if (!saved.rows[0]) throw new Error("Read cursor could not be saved");
      return mapRead(saved.rows[0]);
    });
  }
}

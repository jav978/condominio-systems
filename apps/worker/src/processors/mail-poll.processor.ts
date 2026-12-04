import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { Queue } from 'bullmq';
import type { Knex } from 'knex';
import type { Logger } from 'pino';
import {
  extractCondominiumSlugFromAddress,
  validateAttachment,
} from '../lib/attachment-security.js';
import { decryptSecret, sha256Buffer } from '../lib/crypto.js';
import { putObjectBuffer } from '../lib/s3.js';

export async function processMailPoll(
  db: Knex,
  parseQueue: Queue,
  logger: Logger,
  mailAccountId: string,
) {
  const account = await db('mail_accounts')
    .where({ id: mailAccountId, is_active: true })
    .first();
  if (!account) return;

  const client = new ImapFlow({
    host: account.host,
    port: account.port,
    secure: account.secure,
    auth: {
      user: account.username,
      pass: decryptSecret(account.password_enc),
    },
    logger: false,
  });

  await client.connect();
  const lock = await client.getMailboxLock(account.mailbox || 'INBOX');

  try {
    let highestUid = Number(account.last_uid ?? 0);
    const range = `${highestUid + 1}:*`;

    for await (const msg of client.fetch(range, { uid: true, source: true })) {
      if (msg.uid <= highestUid) continue;
      highestUid = msg.uid;

      if (!msg.source) continue;
      const parsed = await simpleParser(msg.source);

      const messageId = parsed.messageId ?? `uid-${account.id}-${msg.uid}`;
      const fromEmail = parsed.from?.value?.[0]?.address?.trim().toLowerCase() ?? 'unknown@invalid';
      const fromName = parsed.from?.value?.[0]?.name ?? null;
      const toAddress =
        (Array.isArray(parsed.to) ? parsed.to[0]?.value?.[0]?.address : parsed.to?.value?.[0]?.address) ??
        account.username;

      // Resolver condominio: cuenta dedicada o alias `facturas+{slug}@`
      let condominiumId = account.condominium_id as string | null;
      if (!condominiumId) {
        const slug = extractCondominiumSlugFromAddress(toAddress);
        if (slug) {
          const condo = await db('condominiums').where({ slug, is_active: true }).first();
          condominiumId = condo?.id ?? null;
        }
      }
      if (!condominiumId) {
        logger.warn({ messageId, toAddress }, 'Correo ignorado: no se pudo resolver condominio');
        continue;
      }

      // Idempotencia por (condominium_id, message_id)
      const exists = await db('inbound_emails')
        .where({ condominium_id: condominiumId, message_id: messageId })
        .first();
      if (exists) continue;

      // Identificar remitente contra `person_emails`
      const senderMatch = await db('person_emails')
        .where({ condominium_id: condominiumId, email: fromEmail, is_verified: true })
        .first();

      const emailStatus = senderMatch ? 'RECEIVED' : 'QUARANTINED';

      const [inboundEmail] = await db('inbound_emails')
        .insert({
          condominium_id: condominiumId,
          mail_account_id: account.id,
          message_id: messageId,
          from_email: fromEmail,
          from_name: fromName,
          to_email: toAddress,
          subject: (parsed.subject ?? '').slice(0, 500),
          received_at: parsed.date ?? new Date(),
          person_id: senderMatch?.person_id ?? null,
          status: emailStatus,
        })
        .returning('*');

      for (const att of parsed.attachments ?? []) {
        const filename = att.filename ?? 'adjunto';
        const validation = validateAttachment(filename, att.content.length);
        if (!validation.allowed) {
          logger.warn({ filename, reason: validation.reason }, 'Adjunto rechazado');
          continue;
        }

        const hash = sha256Buffer(att.content);
        const dupFile = await db('files')
          .where({ condominium_id: condominiumId, sha256: hash })
          .first();
        if (dupFile) {
          logger.info({ filename, hash }, 'Adjunto duplicado omitido (idempotente)');
          continue;
        }

        const storageKey = `${condominiumId}/inbound/${inboundEmail.id}/${hash}.${validation.ext}`;
        await putObjectBuffer(storageKey, att.content, att.contentType || 'application/octet-stream');

        const [fileRow] = await db('files')
          .insert({
            condominium_id: condominiumId,
            storage_key: storageKey,
            original_name: filename.slice(0, 255),
            mime_type: att.contentType || 'application/octet-stream',
            size_bytes: att.content.length,
            sha256: hash,
            av_status: process.env.AV_REQUIRED === 'true' ? 'PENDING' : 'SKIPPED',
          })
          .returning('*');

        const docStatus = senderMatch ? 'PENDING_PARSE' : 'QUARANTINED';
        const [docRow] = await db('inbound_documents')
          .insert({
            condominium_id: condominiumId,
            inbound_email_id: inboundEmail.id,
            file_id: fileRow.id,
            doc_kind: 'EXPENSE_INVOICE',
            status: docStatus,
            person_id: senderMatch?.person_id ?? null,
          })
          .returning('*');

        if (docStatus === 'PENDING_PARSE') {
          await parseQueue.add(
            'parse',
            { documentId: docRow.id, condominiumId },
            { jobId: `parse:${docRow.id}` },
          );
        }
      }

      await db('inbound_emails')
        .where({ id: inboundEmail.id })
        .update({ status: senderMatch ? 'PROCESSED' : 'QUARANTINED' });
    }

    await db('mail_accounts').where({ id: account.id }).update({
      last_uid: highestUid,
      last_polled_at: new Date(),
      last_error: null,
    });
  } finally {
    lock.release();
    await client.logout();
  }
}

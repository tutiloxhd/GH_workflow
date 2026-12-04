import { setTimeout as delay } from 'node:timers/promises';
import type { RowDataPacket } from 'mysql2/promise';
import type { Clock } from '../../../platform/clock/clock.js';
import type { Database } from '../../../platform/database/database.js';
import { logger } from '../../../platform/logging/logger.js';
import type { Result } from '../../../platform/result.js';
import { maskPhone } from '../domain/whatsapp-phone.js';
import {
  isRetryableFailure,
  type SendFailure,
  type SentMessage,
  type UltraMsgClient,
} from '../whatsapp/ultramsg-client.js';

// Envío de la cola `whatsapp_messages` (ADR 0017): de a un mensaje, con una pausa aleatoria entre
// envíos para no arriesgar el bloqueo del número. La llamada de red ocurre fuera de transacciones.

const BATCH_SIZE = 5;
// Cubre el lote completo: pausa máxima + timeout de 30 s por mensaje.
const LEASE_MILLISECONDS = 5 * 60_000;
const MAX_ATTEMPTS = 3;
const INSTANCE_RETRY_MILLISECONDS = 60_000;
// Solo una sesión autenticada envía. Con «standby» UltraMsg responde `sent` con id, pero la
// sesión no está conectada y el mensaje queda en su cola (verificado el 2026-12-04).
const READY_INSTANCE_STATUSES: ReadonlySet<string> = new Set(['authenticated']);

export interface WhatsappDeliverySettings {
  // Modo prueba: todo mensaje va al número de prueba con el destino original enmascarado.
  readonly isTestMode: boolean;
  readonly testRecipient: string | null;
  readonly minIntervalMilliseconds: number;
  readonly maxIntervalMilliseconds: number;
}

export interface WhatsappDocument {
  readonly filename: string;
  readonly base64: string;
}

export interface WhatsappDeliveryDependencies {
  readonly database: Database;
  readonly clock: Clock;
  readonly client: UltraMsgClient;
  readonly settings: WhatsappDeliverySettings;
  readonly loadDocument: (key: string) => Promise<WhatsappDocument | null>;
  readonly sleep?: (milliseconds: number) => Promise<void>;
  readonly random?: () => number;
}

interface MessageRow extends RowDataPacket {
  readonly id: number;
  readonly body: string;
  readonly document_key: string | null;
  readonly destination: string | null;
  readonly attempts: number;
  readonly user_status: string;
}

export function testModePrefix(destination: string): string {
  return `[PRUEBA → destino original: ${maskPhone(destination)}]\n`;
}

async function claimDueMessages(
  dependencies: WhatsappDeliveryDependencies,
  workerId: string,
): Promise<MessageRow[]> {
  const now = dependencies.clock.now();
  const connection = await dependencies.database.pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<MessageRow[]>(
      `SELECT wm.id, wm.body, wm.document_key, wm.destination, wm.attempts,
              u.status AS user_status
         FROM whatsapp_messages wm
         JOIN users u ON u.id = wm.user_id
        WHERE wm.available_at <= ?
          AND (wm.status = 'PENDING' OR (wm.status = 'PROCESSING' AND wm.locked_until < ?))
        ORDER BY wm.available_at, wm.id
        LIMIT ${BATCH_SIZE}
        FOR UPDATE SKIP LOCKED`,
      [now, now],
    );
    for (const row of rows) {
      await connection.execute(
        `UPDATE whatsapp_messages SET status = 'PROCESSING', locked_by = ?, locked_until = ?
          WHERE id = ?`,
        [workerId, new Date(now.getTime() + LEASE_MILLISECONDS), row.id],
      );
    }
    await connection.commit();
    return rows;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function finish(
  dependencies: WhatsappDeliveryDependencies,
  workerId: string,
  messageId: number,
  changes: {
    readonly status: 'PENDING' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
    readonly availableAt?: Date;
    readonly providerMessageId?: string;
    readonly lastError?: string | null;
    readonly countsAttempt: boolean;
  },
): Promise<void> {
  const now = dependencies.clock.now();
  await dependencies.database.pool.execute(
    `UPDATE whatsapp_messages
        SET status = ?, available_at = COALESCE(?, available_at),
            provider_message_id = COALESCE(?, provider_message_id), last_error = ?,
            completed_at = ?, attempts = attempts + ?, locked_by = NULL, locked_until = NULL
      WHERE id = ? AND locked_by = ?`,
    [
      changes.status,
      changes.availableAt ?? null,
      changes.providerMessageId ?? null,
      changes.lastError ?? null,
      changes.status === 'COMPLETED' ? now : null,
      changes.countsAttempt ? 1 : 0,
      messageId,
      workerId,
    ],
  );
}

async function send(
  dependencies: WhatsappDeliveryDependencies,
  message: MessageRow,
  destination: string,
): Promise<Result<SentMessage, SendFailure | 'DOCUMENT_NOT_FOUND'>> {
  const { settings, client } = dependencies;
  const prefix = settings.isTestMode ? testModePrefix(destination) : '';
  const to = settings.isTestMode && settings.testRecipient ? settings.testRecipient : destination;
  if (message.document_key === null) return client.sendText(to, `${prefix}${message.body}`);
  const document = await dependencies.loadDocument(message.document_key);
  if (!document) return { isSuccess: false, failure: 'DOCUMENT_NOT_FOUND' };
  return client.sendDocument(to, { ...document, caption: `${prefix}${message.body}` });
}

export async function processWhatsappDeliveries(
  dependencies: WhatsappDeliveryDependencies,
  workerId: string,
): Promise<number> {
  const messages = await claimDueMessages(dependencies, workerId);
  if (messages.length === 0) return 0;

  // UltraMsg encola en silencio si la sesión no está autenticada: se confirma antes de enviar.
  const status = await dependencies.client.instanceStatus();
  if (!status.isSuccess || !READY_INSTANCE_STATUSES.has(status.value)) {
    const reason = status.isSuccess ? `INSTANCE_${status.value.toUpperCase()}` : status.failure;
    logger.info('whatsapp.instance_not_ready', { reason });
    const retryAt = new Date(dependencies.clock.now().getTime() + INSTANCE_RETRY_MILLISECONDS);
    for (const message of messages) {
      await finish(dependencies, workerId, message.id, {
        status: 'PENDING',
        availableAt: retryAt,
        lastError: reason,
        countsAttempt: false,
      });
    }
    return 0;
  }

  const sleep = dependencies.sleep ?? ((milliseconds: number) => delay(milliseconds));
  const random = dependencies.random ?? Math.random;
  const { minIntervalMilliseconds, maxIntervalMilliseconds } = dependencies.settings;
  for (const message of messages) {
    if (message.user_status !== 'ACTIVE' || message.destination === null) {
      await finish(dependencies, workerId, message.id, {
        status: 'CANCELLED',
        lastError: message.destination === null ? 'MISSING_PHONE' : 'USER_NOT_ACTIVE',
        countsAttempt: false,
      });
      continue;
    }
    await sleep(
      Math.round(
        minIntervalMilliseconds + random() * (maxIntervalMilliseconds - minIntervalMilliseconds),
      ),
    );
    const result = await send(dependencies, message, message.destination);
    const masked = maskPhone(message.destination);
    if (result.isSuccess) {
      await finish(dependencies, workerId, message.id, {
        status: 'COMPLETED',
        providerMessageId: result.value.providerMessageId,
        countsAttempt: true,
      });
      logger.info('whatsapp.message_sent', {
        messageId: message.id,
        destination: masked,
        isTestMode: dependencies.settings.isTestMode,
      });
      continue;
    }
    const attempt = message.attempts + 1;
    const willRetry =
      result.failure !== 'DOCUMENT_NOT_FOUND' &&
      isRetryableFailure(result.failure) &&
      attempt < MAX_ATTEMPTS;
    await finish(dependencies, workerId, message.id, {
      status: willRetry ? 'PENDING' : 'FAILED',
      availableAt: new Date(dependencies.clock.now().getTime() + 2 ** attempt * 60_000),
      lastError: result.failure,
      countsAttempt: true,
    });
    logger.info('whatsapp.message_failed', {
      messageId: message.id,
      destination: masked,
      failure: result.failure,
      willRetry,
    });
  }
  return messages.length;
}

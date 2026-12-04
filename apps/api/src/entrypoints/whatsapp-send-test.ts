import { parseEnv } from '../config/env.js';
import { toWhatsappSettings } from '../config/whatsapp-settings.js';
import { maskPhone } from '../modules/notifications/domain/whatsapp-phone.js';
import { createUltraMsgClient } from '../modules/notifications/whatsapp/ultramsg-client.js';
import { logger } from '../platform/logging/logger.js';

// Prueba manual del canal (ADR 0017): consulta el estado de la sesión de WhatsApp y envía un
// mensaje fijo SOLO a WHATSAPP_TEST_RECIPIENT. Es un envío real: ejecutarlo requiere autorización.
const TEST_MESSAGE = 'Mensaje de prueba del motor de WhatsApp';

async function run(): Promise<void> {
  const env = parseEnv(process.env);
  const settings = toWhatsappSettings(env);
  if (!settings) {
    logger.info('whatsapp.test_not_configured', {
      missing: 'ULTRAMSG_INSTANCE_ID y ULTRAMSG_TOKEN',
    });
    process.exitCode = 1;
    return;
  }
  const recipient = env.WHATSAPP_TEST_RECIPIENT;
  if (!recipient) {
    logger.info('whatsapp.test_not_configured', { missing: 'WHATSAPP_TEST_RECIPIENT' });
    process.exitCode = 1;
    return;
  }

  const client = createUltraMsgClient(settings.ultraMsg);
  const status = await client.instanceStatus();
  logger.info('whatsapp.test_instance_status', {
    ok: status.isSuccess,
    status: status.isSuccess ? status.value : null,
    error: status.isSuccess ? null : status.failure,
  });
  // Con la sesión sin conectar UltraMsg igual responde `sent`, pero solo encola el mensaje.
  if (!status.isSuccess || status.value !== 'authenticated') {
    logger.info('whatsapp.test_not_sent', {
      reason: 'La sesión de WhatsApp no está conectada: vincúlala en el panel de UltraMsg',
    });
    process.exitCode = 1;
    return;
  }

  const result = await client.sendText(recipient, TEST_MESSAGE);
  logger.info('whatsapp.test_result', {
    ok: result.isSuccess,
    destino: maskPhone(recipient),
    idMensaje: result.isSuccess ? result.value.providerMessageId : null,
    error: result.isSuccess ? null : result.failure,
  });
  if (!result.isSuccess) process.exitCode = 1;
}

run().catch((error: unknown) => {
  logger.error('whatsapp.test_failed', error);
  process.exitCode = 1;
});

import type { WhatsappDeliverySettings } from '../modules/notifications/application/whatsapp-deliveries.js';
import type { UltraMsgSettings } from '../modules/notifications/whatsapp/ultramsg-client.js';
import type { Env } from './env.js';

export interface WhatsappRuntimeSettings {
  readonly ultraMsg: UltraMsgSettings;
  readonly delivery: WhatsappDeliverySettings;
}

// Sin credenciales de UltraMsg el canal queda desactivado y el resto de los avisos sigue igual.
export function toWhatsappSettings(env: Env): WhatsappRuntimeSettings | null {
  if (!env.ULTRAMSG_INSTANCE_ID || !env.ULTRAMSG_TOKEN) return null;
  return {
    ultraMsg: { instanceId: env.ULTRAMSG_INSTANCE_ID, token: env.ULTRAMSG_TOKEN },
    delivery: {
      isTestMode: env.WHATSAPP_TEST_MODE,
      testRecipient: env.WHATSAPP_TEST_RECIPIENT ?? null,
      minIntervalMilliseconds: env.WHATSAPP_SEND_INTERVAL_MIN_MS,
      maxIntervalMilliseconds: env.WHATSAPP_SEND_INTERVAL_MAX_MS,
    },
  };
}

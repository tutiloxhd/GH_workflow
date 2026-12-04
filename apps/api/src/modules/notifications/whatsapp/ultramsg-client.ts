import { z } from 'zod';
import { fail, succeed, type Result } from '../../../platform/result.js';

// Adaptador HTTP de UltraMsg (ADR 0017). No registra nada: el token viaja en el cuerpo o en la
// query de la URL, así que ni la URL ni la respuesta cruda salen de este módulo.

const API_BASE_URL = 'https://api.ultramsg.com';
export const ULTRAMSG_TIMEOUT_MILLISECONDS = 30_000;

export interface UltraMsgSettings {
  readonly instanceId: string;
  readonly token: string;
}

export type FetchFunction = typeof fetch;

export const SEND_FAILURES = [
  'INVALID_TOKEN',
  'INVALID_RECIPIENT',
  'REJECTED',
  'UNEXPECTED_RESPONSE',
  'RATE_LIMITED',
  'SERVER_ERROR',
  'TIMEOUT',
  'NETWORK',
] as const;
export type SendFailure = (typeof SEND_FAILURES)[number];

// Solo se reintenta lo transitorio. Una respuesta 200 que no confirma el envío no se reintenta
// para no duplicar un mensaje que quizá sí salió.
const RETRYABLE_FAILURES: ReadonlySet<SendFailure> = new Set([
  'RATE_LIMITED',
  'SERVER_ERROR',
  'TIMEOUT',
  'NETWORK',
]);
export const isRetryableFailure = (failure: SendFailure): boolean =>
  RETRYABLE_FAILURES.has(failure);

export interface SentMessage {
  readonly providerMessageId: string;
}

export const INSTANCE_STATUSES = [
  'initialize',
  'qr',
  'retrying',
  'loading',
  'authenticated',
  'disconnected',
  'standby',
] as const;
export type InstanceStatus = (typeof INSTANCE_STATUSES)[number] | 'unknown';

// La documentación pública no muestra ejemplos de respuesta: solo se acepta como éxito una
// confirmación explícita con identificador.
const sentResponseSchema = z.object({
  sent: z.union([z.literal('true'), z.literal(true)]),
  id: z.union([z.string().min(1), z.number()]),
});
const errorResponseSchema = z.object({ error: z.unknown() });
const instanceStatusSchema = z.union([
  z.object({ status: z.object({ accountStatus: z.object({ status: z.string() }) }) }),
  z.object({ status: z.string() }),
]);

const instancePath = (instanceId: string) => `instance${instanceId.replace(/^instance/, '')}`;

function classifyHttpStatus(status: number): SendFailure {
  if (status === 401 || status === 403) return 'INVALID_TOKEN';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 500) return 'SERVER_ERROR';
  return 'REJECTED';
}

function classifyProviderError(error: unknown): SendFailure {
  const text = JSON.stringify(error).toLowerCase();
  if (text.includes('token')) return 'INVALID_TOKEN';
  if (/(phone|number|chatid|\bto\b)/.test(text)) return 'INVALID_RECIPIENT';
  return 'REJECTED';
}

function classifyThrown(error: unknown): SendFailure {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
    ? 'TIMEOUT'
    : 'NETWORK';
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export interface UltraMsgClient {
  sendText(to: string, body: string): Promise<Result<SentMessage, SendFailure>>;
  sendDocument(
    to: string,
    document: { readonly filename: string; readonly base64: string; readonly caption: string },
  ): Promise<Result<SentMessage, SendFailure>>;
  instanceStatus(): Promise<Result<InstanceStatus, SendFailure>>;
}

export function createUltraMsgClient(
  settings: UltraMsgSettings,
  fetchFunction: FetchFunction = fetch,
): UltraMsgClient {
  const baseUrl = `${API_BASE_URL}/${instancePath(settings.instanceId)}`;

  async function post(
    path: string,
    fields: Readonly<Record<string, string>>,
  ): Promise<Result<SentMessage, SendFailure>> {
    let response: Response;
    try {
      response = await fetchFunction(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: settings.token, ...fields }),
        signal: AbortSignal.timeout(ULTRAMSG_TIMEOUT_MILLISECONDS),
      });
    } catch (error) {
      return fail(classifyThrown(error));
    }
    if (!response.ok) return fail(classifyHttpStatus(response.status));
    const payload = await readJson(response);
    const sent = sentResponseSchema.safeParse(payload);
    if (sent.success) return succeed({ providerMessageId: String(sent.data.id) });
    const providerError = errorResponseSchema.safeParse(payload);
    return fail(
      providerError.success
        ? classifyProviderError(providerError.data.error)
        : 'UNEXPECTED_RESPONSE',
    );
  }

  return {
    sendText: (to, body) => post('/messages/chat', { to, body }),
    sendDocument: (to, document) =>
      post('/messages/document', {
        to,
        filename: document.filename,
        document: document.base64,
        caption: document.caption,
      }),
    async instanceStatus() {
      let response: Response;
      try {
        response = await fetchFunction(
          `${baseUrl}/instance/status?${new URLSearchParams({ token: settings.token }).toString()}`,
          { signal: AbortSignal.timeout(ULTRAMSG_TIMEOUT_MILLISECONDS) },
        );
      } catch (error) {
        return fail(classifyThrown(error));
      }
      if (!response.ok) return fail(classifyHttpStatus(response.status));
      const parsed = instanceStatusSchema.safeParse(await readJson(response));
      if (!parsed.success) return succeed('unknown');
      const raw =
        typeof parsed.data.status === 'string'
          ? parsed.data.status
          : parsed.data.status.accountStatus.status;
      const status = INSTANCE_STATUSES.find((known) => known === raw.toLowerCase());
      return succeed(status ?? 'unknown');
    },
  };
}

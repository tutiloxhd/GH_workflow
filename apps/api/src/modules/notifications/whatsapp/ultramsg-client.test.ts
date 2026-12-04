import { describe, expect, it, vi } from 'vitest';
import { createUltraMsgClient, isRetryableFailure, type FetchFunction } from './ultramsg-client.js';

// Credenciales ficticias: nunca se llama a la API real en las pruebas.
const settings = { instanceId: '1150', token: 'token-de-prueba' };

const respondWith = (status: number, body: unknown) =>
  vi.fn<FetchFunction>(() => Promise.resolve(new Response(JSON.stringify(body), { status })));

describe('UltraMsg', () => {
  it('envía texto como formulario a la instancia configurada', async () => {
    const fetchFunction = respondWith(200, { sent: 'true', message: 'ok', id: 987 });
    const result = await createUltraMsgClient(settings, fetchFunction).sendText(
      '56912345678',
      'Hola *Ana*',
    );

    expect(result).toEqual({ isSuccess: true, value: { providerMessageId: '987' } });
    const [url, init] = fetchFunction.mock.calls[0] ?? [];
    expect(url).toBe('https://api.ultramsg.com/instance1150/messages/chat');
    const body = new URLSearchParams(init?.body as URLSearchParams);
    expect(Object.fromEntries(body)).toEqual({
      token: 'token-de-prueba',
      to: '56912345678',
      body: 'Hola *Ana*',
    });
  });

  it('acepta el id de instancia con o sin prefijo', async () => {
    const fetchFunction = respondWith(200, { sent: true, id: 'abc' });
    await createUltraMsgClient({ ...settings, instanceId: 'instance1150' }, fetchFunction).sendText(
      '56912345678',
      'x',
    );
    expect(fetchFunction.mock.calls[0]?.[0]).toBe(
      'https://api.ultramsg.com/instance1150/messages/chat',
    );
  });

  it.each([
    [200, { error: 'Wrong token. Please provide token as a GET parameter.' }, 'INVALID_TOKEN'],
    [200, { error: [{ to: 'Invalid phone number' }] }, 'INVALID_RECIPIENT'],
    [200, { error: 'instance stopped' }, 'REJECTED'],
    [200, { sent: 'false', message: 'not sent' }, 'UNEXPECTED_RESPONSE'],
    [200, { sent: 'true' }, 'UNEXPECTED_RESPONSE'],
    [401, {}, 'INVALID_TOKEN'],
    [429, {}, 'RATE_LIMITED'],
    [503, {}, 'SERVER_ERROR'],
    [400, {}, 'REJECTED'],
  ])('HTTP %i %j → %s', async (status, body, failure) => {
    const result = await createUltraMsgClient(settings, respondWith(status, body)).sendText(
      '56912345678',
      'x',
    );
    expect(result).toEqual({ isSuccess: false, failure });
  });

  it('distingue timeout de error de red', async () => {
    const timeout = vi.fn<FetchFunction>(() =>
      Promise.reject(new DOMException('timeout', 'TimeoutError')),
    );
    const network = vi.fn<FetchFunction>(() => Promise.reject(new TypeError('fetch failed')));
    expect(await createUltraMsgClient(settings, timeout).sendText('1', 'x')).toEqual({
      isSuccess: false,
      failure: 'TIMEOUT',
    });
    expect(await createUltraMsgClient(settings, network).sendText('1', 'x')).toEqual({
      isSuccess: false,
      failure: 'NETWORK',
    });
  });

  it('solo reintenta fallos transitorios', () => {
    expect(isRetryableFailure('SERVER_ERROR')).toBe(true);
    expect(isRetryableFailure('TIMEOUT')).toBe(true);
    expect(isRetryableFailure('INVALID_TOKEN')).toBe(false);
    expect(isRetryableFailure('INVALID_RECIPIENT')).toBe(false);
    expect(isRetryableFailure('UNEXPECTED_RESPONSE')).toBe(false);
  });

  it('envía documentos en base64 con nombre y leyenda', async () => {
    const fetchFunction = respondWith(200, { sent: 'true', id: 5 });
    await createUltraMsgClient(settings, fetchFunction).sendDocument('56912345678', {
      filename: 'formulario.docx',
      base64: 'UEsDBA==',
      caption: 'Formulario',
    });
    const [url, init] = fetchFunction.mock.calls[0] ?? [];
    expect(url).toBe('https://api.ultramsg.com/instance1150/messages/document');
    expect(new URLSearchParams(init?.body as URLSearchParams).get('filename')).toBe(
      'formulario.docx',
    );
  });

  it.each([
    [
      { status: { accountStatus: { status: 'authenticated', substatus: 'connected' } } },
      'authenticated',
    ],
    [{ status: 'qr' }, 'qr'],
    [{ something: 'else' }, 'unknown'],
  ])('lee el estado de la instancia %j', async (body, expected) => {
    const result = await createUltraMsgClient(settings, respondWith(200, body)).instanceStatus();
    expect(result).toEqual({ isSuccess: true, value: expected });
  });
});

import { describe, expect, it } from 'vitest';
import { InvalidEnvError, parseEnv } from './env.js';

const validSource = {
  NODE_ENV: 'development',
  PORT: '3000',
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_NAME: 'workflow',
  DB_USER: 'workflow_app',
  DB_PASSWORD: 'synthetic-password',
  ADMIN_NEW_DB_NAME: 'admin_new',
  WEB_ORIGIN: 'http://localhost:4200',
};

function captureEnvError(source: Record<string, string | undefined>): InvalidEnvError {
  try {
    parseEnv(source);
  } catch (error) {
    if (error instanceof InvalidEnvError) return error;
  }
  throw new Error('Se esperaba InvalidEnvError');
}

describe('parseEnv', () => {
  it('acepta un entorno completo, convierte números y aplica la duración de sesión por defecto', () => {
    const env = parseEnv(validSource);

    expect(env.PORT).toBe(3000);
    expect(env.DB_PORT).toBe(3306);
    expect(env.SESSION_TTL_HOURS).toBe(8);
  });

  it('rechaza un entorno incompleto e informa solo los nombres de las variables', () => {
    const { DB_PASSWORD: _omitted, ...sourceWithoutPassword } = validSource;

    const error = captureEnvError({ ...sourceWithoutPassword, PORT: 'no-es-un-puerto' });

    expect(error.variableNames).toEqual(['PORT', 'DB_PASSWORD']);
    expect(error.message).not.toContain('no-es-un-puerto');
  });

  it('rechaza nombres de base con caracteres que no son seguros como identificador', () => {
    expect(captureEnvError({ ...validSource, DB_NAME: 'workflow`; DROP' }).variableNames).toEqual([
      'DB_NAME',
    ]);
  });

  it('exige que WEB_ORIGIN sea un origen exacto, sin ruta ni barra final', () => {
    expect(
      captureEnvError({ ...validSource, WEB_ORIGIN: 'http://localhost:4200/app' }).variableNames,
    ).toEqual(['WEB_ORIGIN']);
  });

  it('valida el origen adicional del túnel como URL HTTPS exacta', () => {
    expect(parseEnv({
      ...validSource,
      WEB_ADDITIONAL_ORIGIN: 'https://example.devtunnels.ms',
    }).WEB_ADDITIONAL_ORIGIN).toBe('https://example.devtunnels.ms');
    expect(captureEnvError({
      ...validSource,
      WEB_ADDITIONAL_ORIGIN: 'https://example.devtunnels.ms/path',
    }).variableNames).toEqual(['WEB_ADDITIONAL_ORIGIN']);
    expect(captureEnvError({
      ...validSource,
      WEB_ADDITIONAL_ORIGIN: 'http://example.devtunnels.ms',
    }).variableNames).toEqual(['WEB_ADDITIONAL_ORIGIN']);
  });

  it('limita la duración de la sesión a 24 horas', () => {
    expect(captureEnvError({ ...validSource, SESSION_TTL_HOURS: '48' }).variableNames).toEqual([
      'SESSION_TTL_HOURS',
    ]);
  });

  it('requiere las tres variables VAPID juntas', () => {
    const error = captureEnvError({
      ...validSource,
      PUSH_VAPID_PUBLIC_KEY: 'A'.repeat(87),
    });
    expect(error.variableNames).toEqual([
      'PUSH_VAPID_SUBJECT', 'PUSH_VAPID_PUBLIC_KEY', 'PUSH_VAPID_PRIVATE_KEY',
    ]);
  });
  it('deja WhatsApp desactivado y en modo prueba por omisión', () => {
    const env = parseEnv(validSource);
    expect(env.ULTRAMSG_INSTANCE_ID).toBeUndefined();
    expect(env.WHATSAPP_TEST_MODE).toBe(true);
    expect(env.WHATSAPP_SEND_INTERVAL_MIN_MS).toBe(3000);
    expect(env.WHATSAPP_SEND_INTERVAL_MAX_MS).toBe(5000);
  });

  it('exige ambas credenciales de UltraMsg y el número de prueba en modo prueba', () => {
    expect(captureEnvError({ ...validSource, ULTRAMSG_TOKEN: 'tokenficticio123' }).variableNames).toEqual([
      'ULTRAMSG_INSTANCE_ID',
      'ULTRAMSG_TOKEN',
      'WHATSAPP_TEST_RECIPIENT',
    ]);
    const configured = { ...validSource, ULTRAMSG_INSTANCE_ID: '1150', ULTRAMSG_TOKEN: 'tokenficticio123' };
    expect(captureEnvError(configured).variableNames).toEqual(['WHATSAPP_TEST_RECIPIENT']);
    expect(parseEnv({ ...configured, WHATSAPP_TEST_MODE: '0' }).WHATSAPP_TEST_MODE).toBe(false);
    expect(
      parseEnv({ ...configured, WHATSAPP_TEST_RECIPIENT: '56900000000' }).WHATSAPP_TEST_RECIPIENT,
    ).toBe('56900000000');
  });

  it('rechaza un intervalo máximo menor que el mínimo', () => {
    expect(
      captureEnvError({ ...validSource, WHATSAPP_SEND_INTERVAL_MAX_MS: '2000' }).variableNames,
    ).toEqual(['WHATSAPP_SEND_INTERVAL_MAX_MS']);
  });
});

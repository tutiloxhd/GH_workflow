import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  callApi,
  logInAs,
  resetIdentityTables,
  startIdentityTestContext,
  type ApiResponse,
  type IdentityTestContext,
} from './identity-test-harness.js';
import { givenCast, type WorkflowCast } from './workflow-test-helpers.js';

interface RuleView {
  eventType: string;
  offsetMinutes: number;
  isEnabled: boolean;
  isWhatsappEnabled: boolean;
}

interface RuleSetView {
  id: number;
  version: number;
  workflowTemplate: { version: number };
  rules: RuleView[];
  settings: {
    dailyDigestMinuteOfDay: number;
    isDailyDigestBusinessDaysOnly: boolean;
    auctionEveStartMinute: number;
    auctionEveEndMinute: number;
    guaranteeBriefingMinuteOfDay: number;
  };
  awardRecipients: { id: number; name: string }[];
}

const ruleSetOf = (response: ApiResponse): RuleSetView =>
  (response.body as { ruleSet: RuleSetView }).ruleSet;

const userOf = (response: ApiResponse) =>
  (response.body as { user: { id: number; whatsappPhone: string | null } }).user;

const DEFAULT_SETTINGS = {
  dailyDigestMinuteOfDay: 540,
  isDailyDigestBusinessDaysOnly: true,
  auctionEveStartMinute: 900,
  auctionEveEndMinute: 1080,
  guaranteeBriefingMinuteOfDay: 480,
};

const SETTINGS = {
  dailyDigestMinuteOfDay: 510,
  isDailyDigestBusinessDaysOnly: false,
  auctionEveStartMinute: 960,
  auctionEveEndMinute: 1020,
  guaranteeBriefingMinuteOfDay: 450,
};

describe('configuración de avisos y teléfonos de WhatsApp', () => {
  let context: IdentityTestContext;
  let cast: WorkflowCast;

  beforeAll(async () => {
    context = await startIdentityTestContext();
  });

  // La plantilla base es compartida por todos los archivos de prueba: se restauran los horarios
  // y destinatarios por defecto para no alterar los mensajes que prueban los demás.
  afterAll(async () => {
    await resetIdentityTables(context);
    const { admin } = await givenCast(context);
    const cookie = await logInAs(context, admin.email);
    const listed = await callApi(context, 'GET', '/api/notification-rules', {
      sessionCookie: cookie,
    });
    const sets = (listed.body as { ruleSets: RuleSetView[] }).ruleSets;
    for (const set of sets) {
      await callApi(context, 'PUT', `/api/notification-rules/${String(set.id)}`, {
        sessionCookie: cookie,
        body: { rules: set.rules, settings: DEFAULT_SETTINGS, awardRecipientIds: [] },
      });
    }
    await resetIdentityTables(context);
    await context.close();
  });

  beforeEach(async () => {
    await resetIdentityTables(context);
    cast = await givenCast(context);
  });

  const asAdmin = (method: 'GET' | 'PUT' | 'PATCH', path: string, body?: unknown) =>
    callApi(context, method, path, {
      sessionCookie: cast.cookies.admin,
      ...(body === undefined ? {} : { body }),
    });

  async function latestRuleSet(): Promise<RuleSetView> {
    const listed = await asAdmin('GET', '/api/notification-rules');
    const sets = (listed.body as { ruleSets: RuleSetView[] }).ruleSets;
    const latest = sets.at(-1);
    if (!latest) throw new Error('No hay reglas publicadas');
    return latest;
  }

  describe('Panel de control', () => {
    it('publica WhatsApp por aviso, horarios y destinatarios de adjudicación', async () => {
      const current = await latestRuleSet();
      const rules = current.rules.map((rule) => ({
        ...rule,
        isWhatsappEnabled: rule.eventType === 'TASK_REMINDER' ? true : rule.isWhatsappEnabled,
      }));

      const published = await asAdmin('PUT', `/api/notification-rules/${current.id}`, {
        rules,
        settings: SETTINGS,
        awardRecipientIds: [cast.admin.id],
      });
      expect(published.status).toBe(200);
      const ruleSet = ruleSetOf(published);
      expect(ruleSet.version).toBe(current.version + 1);
      expect(ruleSet.settings).toEqual(SETTINGS);
      expect(ruleSet.awardRecipients).toEqual([{ id: cast.admin.id, name: cast.admin.name }]);
      expect(ruleSet.rules.find((rule) => rule.eventType === 'TASK_REMINDER')).toMatchObject({
        isWhatsappEnabled: true,
      });

      // Un cliente que solo envía las reglas conserva WhatsApp, horarios y destinatarios.
      const legacy = await asAdmin('PUT', `/api/notification-rules/${ruleSet.id}`, {
        rules: ruleSet.rules.map(({ eventType, offsetMinutes, isEnabled }) => ({
          eventType,
          offsetMinutes,
          isEnabled,
        })),
      });
      expect(legacy.status).toBe(200);
      const copied = ruleSetOf(legacy);
      expect(copied.settings).toEqual(SETTINGS);
      expect(copied.awardRecipients).toEqual(ruleSet.awardRecipients);
      expect(copied.rules.find((rule) => rule.eventType === 'TASK_REMINDER')).toMatchObject({
        isWhatsappEnabled: true,
      });
    });

    it('rechaza una ventana de víspera invertida y destinatarios inexistentes', async () => {
      const current = await latestRuleSet();
      const inverted = await asAdmin('PUT', `/api/notification-rules/${current.id}`, {
        rules: current.rules,
        settings: { ...SETTINGS, auctionEveStartMinute: 1080, auctionEveEndMinute: 900 },
      });
      expect(inverted.status).toBe(400);

      const unknown = await asAdmin('PUT', `/api/notification-rules/${current.id}`, {
        rules: current.rules,
        awardRecipientIds: [cast.admin.id + 100_000],
      });
      expect(unknown.status).toBe(400);
      expect(unknown.body).toMatchObject({ invalidFields: ['awardRecipientIds'] });
      expect((await latestRuleSet()).version).toBe(current.version);
    });
  });

  describe('teléfono de WhatsApp', () => {
    it('el administrador registra el número normalizado y puede borrarlo', async () => {
      const saved = await asAdmin('PATCH', `/api/users/${cast.manager.id}/contact`, {
        whatsappPhone: '+56 9 1234-5678',
      });
      expect(saved.status).toBe(200);
      expect(userOf(saved)).toMatchObject({ id: cast.manager.id, whatsappPhone: '56912345678' });

      const local = await asAdmin('PATCH', `/api/users/${cast.manager.id}/contact`, {
        whatsappPhone: '9 8765 4321',
      });
      expect(userOf(local).whatsappPhone).toBe('56987654321');

      const invalid = await asAdmin('PATCH', `/api/users/${cast.manager.id}/contact`, {
        whatsappPhone: '56 2 2345 678',
      });
      expect(invalid.status).toBe(400);

      const cleared = await asAdmin('PATCH', `/api/users/${cast.manager.id}/contact`, {
        whatsappPhone: '',
      });
      expect(userOf(cleared).whatsappPhone).toBeNull();

      const forbidden = await callApi(context, 'PATCH', `/api/users/${cast.admin.id}/contact`, {
        sessionCookie: cast.cookies.manager,
        body: { whatsappPhone: '56912345678' },
      });
      expect(forbidden.status).toBe(403);
      expect(
        (await asAdmin('PATCH', '/api/users/999999/contact', { whatsappPhone: null })).status,
      ).toBe(404);
    });

    it('cada persona actualiza su número desde Mi perfil', async () => {
      const profile = { name: cast.bidder.name, email: cast.bidder.email };
      const updated = await callApi(context, 'PUT', '/api/auth/me', {
        sessionCookie: cast.cookies.bidder,
        body: { ...profile, whatsappPhone: '+56 9 5555 4444' },
      });
      expect(updated.status).toBe(200);
      expect(userOf(updated).whatsappPhone).toBe('56955554444');

      // Sin el campo, el número guardado no cambia.
      const unchanged = await callApi(context, 'PUT', '/api/auth/me', {
        sessionCookie: cast.cookies.bidder,
        body: profile,
      });
      expect(userOf(unchanged).whatsappPhone).toBe('56955554444');
    });
  });
});

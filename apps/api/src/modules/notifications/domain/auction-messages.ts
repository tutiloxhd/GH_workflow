import { BUSINESS_TIME_ZONE } from '../../workflow/domain/due-date.js';
import type { AuctionRole } from './auction-roles.js';

// Catálogo de mensajes especiales del remate (docs/alertas-y-mensajes-remate.md §4). El texto usa
// el formato de WhatsApp (*negrita*); la app recibe la versión sin marcas (`toPlainText`).

export interface AuctionDetails {
  readonly propertyTitle: string;
  readonly tribunal: string | null;
  readonly court: string | null;
  readonly caseReference: string | null;
  readonly auctionAt: Date | null;
  readonly guaranteeDeadlineAt: Date | null;
  readonly guaranteeReturnAt: Date | null;
  readonly minimumBidClp: number | null;
  readonly maximumBidClp: number | null;
  readonly auctionVideoUrl: string | null;
}

export interface AuctionMessage {
  readonly title: string;
  readonly body: string;
}

const dateFormatter = new Intl.DateTimeFormat('es-CL', {
  timeZone: BUSINESS_TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const timeFormatter = new Intl.DateTimeFormat('es-CL', {
  timeZone: BUSINESS_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const clpFormatter = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});

const MISSING = 'por confirmar';
const formatDate = (instant: Date | null) => (instant ? dateFormatter.format(instant) : MISSING);
const formatTime = (instant: Date | null) => (instant ? timeFormatter.format(instant) : MISSING);
const formatClp = (amount: number) => clpFormatter.format(amount);

const ROLE_LABELS: Readonly<Record<AuctionRole, string>> = {
  MANAGER: 'gestor',
  BIDDER: 'postor',
  MANAGER_AND_BIDDER: 'gestor y postor',
};

const greeting = (name: string) => `Hola ${name}`;
const auctionWhen = (details: AuctionDetails) =>
  `*${formatDate(details.auctionAt)}* a las *${formatTime(details.auctionAt)}*`;
const tribunalOf = (details: AuctionDetails) => details.tribunal ?? 'tribunal por confirmar';
// Las líneas sin dato se omiten: nunca se muestra un valor inventado.
const joinLines = (lines: readonly (string | null)[]) =>
  lines.filter((line): line is string => line !== null).join('\n');

export function participantAssignedMessage(
  name: string,
  role: AuctionRole,
  details: AuctionDetails,
): AuctionMessage {
  return {
    title: 'Remate asignado',
    body: `${greeting(name)}, se te asignó como *${ROLE_LABELS[role]}* el remate de *${details.propertyTitle}*, programado para el ${auctionWhen(details)}. Revisa el detalle en la app de Workflow.`,
  };
}

export function participantUnassignedMessage(
  name: string,
  role: AuctionRole,
  details: AuctionDetails,
): AuctionMessage {
  return {
    title: 'Ya no participas en un remate',
    body: `${greeting(name)}, ya no eres *${ROLE_LABELS[role]}* del remate de *${details.propertyTitle}* (${formatDate(details.auctionAt)}). No necesitas realizar más acciones en este remate.`,
  };
}

export function auctionEveMessage(
  name: string,
  role: AuctionRole,
  details: AuctionDetails,
): AuctionMessage {
  const reminder =
    role === 'MANAGER_AND_BIDDER'
      ? ' Después del remate, registra el resultado en la app y, si no se adjudica, retira el Vale Vista.'
      : '';
  return {
    title: 'Mañana tienes un remate',
    body: `${greeting(name)}, te recordamos que *mañana ${formatDate(details.auctionAt)} a las ${formatTime(details.auctionAt)}* tienes el remate de *${details.propertyTitle}* (${tribunalOf(details)}). Mantente atento a las tareas en la app.${reminder}`,
  };
}

function managerBriefing(details: AuctionDetails): string {
  return `la revisión de garantía de *${details.propertyTitle}* está aprobada: *se participa*. Debes entregar la garantía en el *${tribunalOf(details)}* a más tardar a las *${formatTime(details.guaranteeDeadlineAt)}* de hoy. Te adjuntamos el formulario del Poder Judicial; el Vale Vista está en preparación.`;
}

function bidderBriefing(details: AuctionDetails): string {
  return joinLines([
    `se confirmó la participación en el remate de *${details.propertyTitle}*:`,
    `• Causa: ${details.caseReference ?? MISSING}`,
    `• Tribunal: ${tribunalOf(details)}${details.court ? ` · Corte: ${details.court}` : ''}`,
    `• Fecha y hora: ${formatDate(details.auctionAt)} a las ${formatTime(details.auctionAt)}`,
    details.minimumBidClp === null ? null : `• Postura mínima: ${formatClp(details.minimumBidClp)}`,
    details.maximumBidClp === null ? null : `• Puja máxima: ${formatClp(details.maximumBidClp)}`,
    details.auctionVideoUrl === null ? null : `• Link del remate: ${details.auctionVideoUrl}`,
    'Recuerda registrar el resultado en la app de Workflow apenas termine el remate.',
  ]);
}

export function guaranteeBriefingMessage(
  name: string,
  role: AuctionRole,
  details: AuctionDetails,
): AuctionMessage {
  const sections = {
    MANAGER: managerBriefing(details),
    BIDDER: bidderBriefing(details),
    MANAGER_AND_BIDDER: `${managerBriefing(details)}\n\nAdemás, ${bidderBriefing(details)}`,
  } satisfies Record<AuctionRole, string>;
  return { title: 'Se participa en el remate', body: `${greeting(name)}, ${sections[role]}` };
}

export function participationDeclinedMessage(
  name: string,
  details: AuctionDetails,
): AuctionMessage {
  return {
    title: 'Remate suspendido',
    body: `${greeting(name)}, te informamos que se *suspendió* la participación en el remate de *${details.propertyTitle}* (${formatDate(details.auctionAt)}). *No vayas a gestionar el remate.* Cualquier cambio te lo avisaremos por este medio.`,
  };
}

export function auctionAwardedMessage(
  details: AuctionDetails,
  awardedAmountClp: number | null,
): AuctionMessage {
  const amount = awardedAmountClp === null ? '' : ` por *${formatClp(awardedAmountClp)}*`;
  return {
    title: 'Remate adjudicado',
    body: `🎉 ¡Remate adjudicado! *${details.propertyTitle}* se adjudicó${amount} en el ${tribunalOf(details)}.`,
  };
}

export function auctionNotAwardedMessage(name: string, details: AuctionDetails): AuctionMessage {
  return {
    title: 'Retirar Vale Vista',
    body: `${greeting(name)}, el remate de *${details.propertyTitle}* no se adjudicó. Debes *retirar el Vale Vista* de la garantía en el ${tribunalOf(details)} antes del *${formatDate(details.guaranteeReturnAt)}*.`,
  };
}

export function taskEscalatedMessage(
  taskName: string,
  holderName: string | null,
  details: AuctionDetails,
): AuctionMessage {
  return {
    title: 'Escalamiento de tarea',
    body: `⚠️ Escalamiento: la tarea *${taskName}* del remate de *${details.propertyTitle}* (${formatDate(details.auctionAt)}) no se completó a tiempo. Responsable: ${holderName ?? 'sin titular'}. Revisa y decide en la app.`,
  };
}

export function taskSosMessage(
  holderName: string,
  reason: string,
  details: AuctionDetails,
): AuctionMessage {
  return {
    title: 'SOS del postor',
    body: `🆘 SOS del postor en *${details.propertyTitle}* (remate ${formatDate(details.auctionAt)} ${formatTime(details.auctionAt)}). ${holderName} informó: "${reason}". Puedes cambiar al postor desde la app.`,
  };
}

// Versión para la campana de la app: sin marcas de negrita de WhatsApp.
export const toPlainText = (text: string): string => text.replace(/\*([^*\n]+)\*/g, '$1');

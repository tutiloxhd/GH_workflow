import { describe, expect, it } from 'vitest';
import {
  auctionAwardedMessage,
  auctionEveMessage,
  guaranteeBriefingMessage,
  participantAssignedMessage,
  participationDeclinedMessage,
  taskSosMessage,
  toPlainText,
  type AuctionDetails,
} from './auction-messages.js';

// Datos sintéticos. Remate el martes 15 dic 2026 a las 12:00 (UTC-3).
const details: AuctionDetails = {
  propertyTitle: 'Depto Av. Siempre Viva 742',
  tribunal: '1° Juzgado Civil de Santiago',
  court: 'C.A. de Santiago',
  caseReference: 'C-1234-2026',
  auctionAt: new Date('2026-12-15T15:00:00.000Z'),
  guaranteeDeadlineAt: new Date('2026-12-14T14:30:00.000Z'),
  guaranteeReturnAt: new Date('2026-12-30T15:00:00.000Z'),
  minimumBidClp: 45_000_000,
  maximumBidClp: 52_500_000,
  auctionVideoUrl: 'https://zoom.example.invalid/j/123',
};

describe('mensajes del remate', () => {
  it('la asignación indica rol, propiedad, fecha y hora en Santiago', () => {
    const message = participantAssignedMessage('Ana', 'BIDDER', details);
    expect(message.body).toContain('*postor*');
    expect(message.body).toContain('*martes, 15 de diciembre* a las *12:00*');
  });

  it('el gestor recibe la hora límite de la garantía', () => {
    expect(guaranteeBriefingMessage('Ana', 'MANAGER', details).body).toContain(
      'a más tardar a las *11:30*',
    );
  });

  it('el postor recibe la ficha del remate con montos en pesos', () => {
    const body = guaranteeBriefingMessage('Ana', 'BIDDER', details).body;
    expect(body).toContain('• Causa: C-1234-2026');
    expect(body).toContain('• Postura mínima: $45.000.000');
    expect(body).toContain('• Puja máxima: $52.500.000');
    expect(body).toContain('• Link del remate: https://zoom.example.invalid/j/123');
  });

  it('omite las líneas sin dato en vez de inventarlas', () => {
    const body = guaranteeBriefingMessage('Ana', 'BIDDER', {
      ...details,
      maximumBidClp: null,
      auctionVideoUrl: null,
    }).body;
    expect(body).not.toContain('Puja máxima');
    expect(body).not.toContain('Link del remate');
  });

  it('gestor y postor a la vez reciben ambos contenidos en un mensaje', () => {
    const body = guaranteeBriefingMessage('Ana', 'MANAGER_AND_BIDDER', details).body;
    expect(body).toContain('a más tardar a las');
    expect(body).toContain('• Causa:');
    expect(auctionEveMessage('Ana', 'MANAGER_AND_BIDDER', details).body).toContain(
      'retira el Vale Vista',
    );
  });

  it('la suspensión pide no ir al remate', () => {
    expect(participationDeclinedMessage('Ana', details).body).toContain(
      '*No vayas a gestionar el remate.*',
    );
  });

  it('la adjudicación muestra el monto si existe', () => {
    expect(auctionAwardedMessage(details, 50_000_000).body).toContain('por *$50.000.000*');
    expect(auctionAwardedMessage(details, null).body).not.toContain(' por ');
  });

  it('el SOS incluye el motivo informado', () => {
    expect(taskSosMessage('Luis', 'Se cayó la conexión', details).body).toContain(
      'Luis informó: "Se cayó la conexión"',
    );
  });

  it('la versión de la app no lleva marcas de negrita', () => {
    expect(toPlainText('Hola *Ana*, el *remate* es hoy')).toBe('Hola Ana, el remate es hoy');
  });
});

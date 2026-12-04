import { describe, expect, it } from 'vitest';
import type { CurrentParticipant } from '../../workflow/domain/participants.js';
import { auctionRecipients } from './auction-roles.js';

const primary = (participantType: CurrentParticipant['participantType'], userId: number) =>
  ({ participantType, assignmentType: 'PRIMARY', userId }) as const;

describe('auctionRecipients', () => {
  it('gestor y postor distintos reciben cada uno su mensaje', () => {
    expect(auctionRecipients([primary('MANAGER', 1), primary('BIDDER', 2)])).toEqual([
      { userId: 1, role: 'MANAGER' },
      { userId: 2, role: 'BIDDER' },
    ]);
  });

  it('si el gestor también es postor recibe un solo mensaje combinado', () => {
    expect(auctionRecipients([primary('MANAGER', 1), primary('BIDDER', 1)])).toEqual([
      { userId: 1, role: 'MANAGER_AND_BIDDER' },
    ]);
  });

  it('ignora suplentes y revisores legales', () => {
    expect(
      auctionRecipients([
        primary('LEGAL_REVIEWER', 3),
        { participantType: 'BIDDER', assignmentType: 'BACKUP', userId: 4 },
        primary('MANAGER', 1),
      ]),
    ).toEqual([{ userId: 1, role: 'MANAGER' }]);
  });
});

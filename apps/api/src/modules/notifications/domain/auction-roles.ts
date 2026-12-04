import { currentHolder, type CurrentParticipant } from '../../workflow/domain/participants.js';

// Rol de una persona en los mensajes del remate: gestor, postor o ambos (la misma persona recibe
// un solo mensaje con los dos contenidos).
export const AUCTION_ROLES = ['MANAGER', 'BIDDER', 'MANAGER_AND_BIDDER'] as const;
export type AuctionRole = (typeof AUCTION_ROLES)[number];

export interface AuctionRecipient {
  readonly userId: number;
  readonly role: AuctionRole;
}

// Destinatarios de los mensajes del remate según los titulares vigentes del workflow.
export function auctionRecipients(
  participants: readonly CurrentParticipant[],
): readonly AuctionRecipient[] {
  const managerId = currentHolder(participants, 'MANAGER', 'PRIMARY');
  const bidderId = currentHolder(participants, 'BIDDER', 'PRIMARY');
  if (managerId !== null && managerId === bidderId) {
    return [{ userId: managerId, role: 'MANAGER_AND_BIDDER' }];
  }
  return [
    ...(managerId === null ? [] : [{ userId: managerId, role: 'MANAGER' as const }]),
    ...(bidderId === null ? [] : [{ userId: bidderId, role: 'BIDDER' as const }]),
  ];
}

export const includesManager = (role: AuctionRole): boolean => role !== 'BIDDER';
export const includesBidder = (role: AuctionRole): boolean => role !== 'MANAGER';

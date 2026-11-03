import type { Invitation, PartnerId } from '../../src/domain/models';

export type PlanBucket = 'mine' | 'partner' | 'confirmed' | 'ended';

export function getInvitationPlanBucket(
  invitation: Invitation,
  actorId: PartnerId,
  today: string,
): PlanBucket | null {
  if (invitation.status === 'pending') {
    return invitation.recipientId === actorId ? 'mine' : 'partner';
  }
  if (invitation.status === 'adjustment_pending') {
    return invitation.senderId === actorId ? 'mine' : 'partner';
  }
  if (invitation.status === 'confirmed') {
    return invitation.date < today ? 'ended' : 'confirmed';
  }
  return null;
}

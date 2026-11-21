import { expect, it, vi } from 'vitest';
import { createSupabaseBookingRepository } from './supabaseBookingRepository';

it('accepts a successful void RPC response when confirming an invitation', async () => {
  const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) };
  const repository = createSupabaseBookingRepository(client as never, 'couple-1', 'user-1');

  await expect(repository.respondToInvitation('invite-1', { type: 'confirm' })).resolves.toBeUndefined();
  expect(client.rpc).toHaveBeenCalledWith('respond_to_invitation', expect.objectContaining({
    p_invitation_id: 'invite-1',
    p_action: 'confirm',
  }));
});

it('reuses supplied member identities while loading the initial booking snapshot', async () => {
  function createQuery(result: unknown) {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      order: vi.fn(() => query),
      maybeSingle: vi.fn(async () => result),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(result).then(resolve, reject),
    };
    return query;
  }
  const client = {
    from: vi.fn((table: string) => createQuery({
      data: table === 'user_preferences' ? null : [],
      error: null,
    })),
  };
  const repository = createSupabaseBookingRepository(
    client as never,
    'couple-1',
    'user-1',
    new Map([['user-1', 'him'], ['user-2', 'her']]),
  );

  await repository.load();

  expect(client.from).toHaveBeenCalledTimes(6);
  expect(client.from).not.toHaveBeenCalledWith('couple_members');
});

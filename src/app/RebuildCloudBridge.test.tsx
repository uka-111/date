import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, vi } from 'vitest';
import { getSupabaseBrowserRuntime } from '../lib/supabaseClient';
import { createSupabaseBookingRepository } from '../storage/supabaseBookingRepository';
import { useCloudSnapshot } from '../../rebuild/src/cloudBridge';

vi.mock('../lib/supabaseClient', () => ({
  getSupabaseBrowserRuntime: vi.fn(),
}));

vi.mock('../storage/supabaseBookingRepository', () => ({
  createSupabaseBookingRepository: vi.fn(() => ({
    load: vi.fn().mockResolvedValue({
      availability: [],
      invitations: [],
      notifications: [],
      dailyNotes: [],
      viewPreference: 'month',
    }),
  })),
}));

vi.mock('../storage/supabasePhotoRepository', () => ({
  createSupabasePhotoRepository: vi.fn(() => ({ listAll: vi.fn() })),
}));

const mockedGetSupabaseBrowserRuntime = vi.mocked(getSupabaseBrowserRuntime);
const mockedCreateSupabaseBookingRepository = vi.mocked(createSupabaseBookingRepository);
let contextLookup: ReturnType<typeof vi.fn>;
let client: { auth: { getSession: ReturnType<typeof vi.fn> }; from: ReturnType<typeof vi.fn>; rpc: ReturnType<typeof vi.fn> };

function createQuery(result: unknown) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    is: vi.fn(() => query),
    maybeSingle: vi.fn(async () => result),
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return query;
}

describe('useCloudSnapshot', () => {
  beforeEach(() => {
    mockedCreateSupabaseBookingRepository.mockClear();
    contextLookup = vi.fn().mockResolvedValue({
      data: [
        { couple_id: 'couple-1', user_id: 'user-1', identity: 'him', display_name: '测试用户', active_member_count: 2 },
        { couple_id: 'couple-1', user_id: 'user-2', identity: 'her', display_name: '对方', active_member_count: 2 },
      ],
      error: null,
    });
    client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: 'user-1', email: 'one@example.com' } } },
          error: null,
        }),
      },
      from: vi.fn(),
      rpc: contextLookup,
    };
    mockedGetSupabaseBrowserRuntime.mockReturnValue({
      client: client as never,
      storage: {} as never,
    });
  });

  it('does not show the calendar when only one active couple member remains', async () => {
    contextLookup.mockResolvedValueOnce({
      data: [
        { couple_id: 'couple-1', user_id: 'user-1', identity: 'him', display_name: '测试用户', active_member_count: 1 },
      ],
      error: null,
    });
    const { result } = renderHook(() => useCloudSnapshot());

    await waitFor(() => expect(result.current.state.status).not.toBe('loading'));

    expect(result.current.state).toEqual({ status: 'unpaired' });
  });

  it('loads the calendar when both active couple members are present', async () => {
    const { result } = renderHook(() => useCloudSnapshot());

    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(contextLookup).toHaveBeenCalledOnce();
    expect(contextLookup).toHaveBeenCalledWith('get_current_couple_context');
    expect(client.from).not.toHaveBeenCalled();
    expect(mockedCreateSupabaseBookingRepository).toHaveBeenCalledWith(
      client,
      'couple-1',
      'user-1',
      new Map([['user-1', 'him'], ['user-2', 'her']]),
    );
  });

  it('falls back to existing cloud queries when the combined context RPC is not deployed', async () => {
    contextLookup
      .mockResolvedValueOnce({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function in the schema cache' },
      })
      .mockResolvedValueOnce({
        data: [
          { user_id: 'user-1', identity: 'him', display_name: '测试用户' },
          { user_id: 'user-2', identity: 'her', display_name: '对方' },
        ],
        error: null,
      });
    client.from
      .mockReturnValueOnce(createQuery({ data: { couple_id: 'couple-1', identity: 'him' }, error: null }))
      .mockReturnValueOnce(createQuery({ count: 2, error: null }));

    const { result } = renderHook(() => useCloudSnapshot());

    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(contextLookup).toHaveBeenNthCalledWith(1, 'get_current_couple_context');
    expect(contextLookup).toHaveBeenNthCalledWith(2, 'get_current_couple_profiles');
    expect(client.from).toHaveBeenCalledTimes(2);
    expect(mockedCreateSupabaseBookingRepository).toHaveBeenCalledWith(
      client,
      'couple-1',
      'user-1',
      new Map([['user-1', 'him'], ['user-2', 'her']]),
    );
  });

  it('does not fall back when the combined context request fails for another reason', async () => {
    contextLookup.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'permission denied' },
    });

    const { result } = renderHook(() => useCloudSnapshot());

    await waitFor(() => expect(result.current.state.status).toBe('unavailable'));
    expect(client.from).not.toHaveBeenCalled();
    expect(contextLookup).toHaveBeenCalledOnce();
  });

  it('waits for the combined cloud context before loading the calendar', async () => {
    let resolveContext!: (value: unknown) => void;
    contextLookup.mockImplementation(() => new Promise((resolve) => {
      resolveContext = resolve;
    }));

    const { result } = renderHook(() => useCloudSnapshot());
    await waitFor(() => expect(contextLookup).toHaveBeenCalledOnce());
    expect(result.current.state).toEqual({ status: 'loading' });

    resolveContext({
      data: [
        { couple_id: 'couple-1', user_id: 'user-1', identity: 'him', display_name: '测试用户', active_member_count: 2 },
        { couple_id: 'couple-1', user_id: 'user-2', identity: 'her', display_name: '对方', active_member_count: 2 },
      ],
      error: null,
    });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
  });
});

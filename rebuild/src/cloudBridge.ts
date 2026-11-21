import { useCallback, useEffect, useRef, useState } from 'react';
import type { Invitation, PartnerId } from '../../src/domain/models';
import type { BookingSnapshot } from '../../src/app/bookingSnapshot';
import type { DateBookingRepository } from '../../src/app/bookingRepository';
import type { PhotoRepository } from '../../src/storage/photoRepository';
import { getSupabaseBrowserRuntime } from '../../src/lib/supabaseClient';
import { createSupabaseBookingRepository } from '../../src/storage/supabaseBookingRepository';
import { createSupabasePhotoRepository } from '../../src/storage/supabasePhotoRepository';
import { createPhotoRepository } from '../../src/storage/photoRepository';

export type CloudSnapshotState =
  | { status: 'loading' }
  | { status: 'signed_out' }
  | { status: 'unpaired' }
  | {
      status: 'ready';
      snapshot: BookingSnapshot;
      identity: PartnerId;
      displayName: string;
      email: string;
      partnerName: string;
      repository: DateBookingRepository;
      photoRepository: PhotoRepository;
    }
  | { status: 'unavailable' };

const notificationPreviewSnapshot: BookingSnapshot = {
  availability: [],
  dailyNotes: [],
  viewPreference: 'month',
  invitations: ([
    ['preview-invitation-1', '2026-09-18', '周末散步', 'pending'],
    ['preview-invitation-2', '2026-09-20', '一起吃晚餐', 'confirmed'],
    ['preview-invitation-3', '2026-09-21', '看一场电影', 'rejected'],
    ['preview-invitation-4', '2026-09-22', '公园散步', 'cancelled'],
    ['preview-invitation-5', '2026-09-23', '去看展览', 'adjustment_pending'],
    ['preview-invitation-6', '2026-09-24', '逛书店', 'pending'],
    ['preview-invitation-7', '2026-09-25', '喝咖啡', 'confirmed'],
  ] as [string, string, string, Invitation['status']][]).map(([id, date, activity, status], index) => {
    const createdAt = new Date(Date.now() - index * 60_000).toISOString();
    return {
      id,
      senderId: 'her',
      recipientId: 'him',
      date,
      periods: ['evening'],
      activity: [activity],
      note: '',
      status,
      createdAt,
      updatedAt: createdAt,
      history: [{ id: `${id}-created`, actorId: 'her', action: 'created', createdAt }],
    };
  }),
  notifications: Array.from({ length: 7 }, (_, index) => ({
    id: `preview-notification-${index + 1}`,
    recipientId: 'him',
    invitationId: `preview-invitation-${index + 1}`,
    kind: index === 4 ? 'adjusted' : index === 1 || index === 6 ? 'confirmed' : 'created',
    createdAt: new Date(Date.now() - index * 60_000).toISOString(),
    readAt: null,
  })),
};

const notificationPreviewRepository: DateBookingRepository = {
  load: async () => notificationPreviewSnapshot,
  saveAvailability: async () => undefined,
  createInvitation: async () => 'preview-invitation-new',
  respondToInvitation: async () => undefined,
  markNotificationRead: async (id) => {
    notificationPreviewSnapshot.notifications = notificationPreviewSnapshot.notifications.map((item) =>
      item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
    );
  },
  saveDailyNote: async () => undefined,
  deleteDailyNote: async () => undefined,
  saveViewPreference: async (viewPreference) => {
    notificationPreviewSnapshot.viewPreference = viewPreference;
  },
  subscribe: () => () => undefined,
};

function isMissingCoupleContextFunction(error: { code: string; message: string }) {
  return error.code === 'PGRST202'
    || error.code === '42883'
    || (/get_current_couple_context/i.test(error.message) && /schema cache|not found|does not exist/i.test(error.message));
}

async function loadCloudSnapshot(): Promise<Exclude<CloudSnapshotState, { status: 'loading' }>> {
  if (new URLSearchParams(window.location.search).get('preview') === 'notifications') {
    return {
      status: 'ready',
      snapshot: notificationPreviewSnapshot,
      identity: 'him',
      displayName: '小雨',
      email: 'preview@example.com',
      partnerName: '林林',
      repository: notificationPreviewRepository,
      photoRepository: createPhotoRepository('rebuild-notification-preview'),
    };
  }

  try {
    const { client } = getSupabaseBrowserRuntime();
    const sessionResponse = await client.auth.getSession();
    if (sessionResponse.error) return { status: 'unavailable' };
    const user = sessionResponse.data.session?.user;
    if (!user) return { status: 'signed_out' };

    const contextResponse = await client.rpc('get_current_couple_context');
    let coupleId: string;
    let identity: PartnerId;
    let displayName: string;
    let partnerName = '对方';
    let identities: Map<string, PartnerId> | undefined;

    if (contextResponse.error) {
      if (!isMissingCoupleContextFunction(contextResponse.error)) return { status: 'unavailable' };

      const [membershipResponse, profilesResponse] = await Promise.all([
        client
          .from('couple_members')
          .select('couple_id, identity')
          .eq('user_id', user.id)
          .is('left_at', null)
          .maybeSingle(),
        client.rpc('get_current_couple_profiles'),
      ]);
      if (membershipResponse.error) return { status: 'unavailable' };
      if (!membershipResponse.data) return { status: 'unpaired' };

      const memberCountResponse = await client
        .from('couple_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('couple_id', membershipResponse.data.couple_id)
        .is('left_at', null);
      if (memberCountResponse.error) return { status: 'unavailable' };
      if (memberCountResponse.count !== 2) return { status: 'unpaired' };
      if (profilesResponse.error) return { status: 'unavailable' };

      const currentProfile = profilesResponse.data.find((profile) => profile.user_id === user.id);
      const partnerProfile = profilesResponse.data.find((profile) => profile.user_id !== user.id);
      if (!currentProfile) return { status: 'unavailable' };
      coupleId = membershipResponse.data.couple_id;
      identity = membershipResponse.data.identity;
      displayName = currentProfile.display_name;
      partnerName = partnerProfile?.display_name ?? partnerName;
      identities = profilesResponse.data.length === 2
        ? new Map(profilesResponse.data.map((profile) => [profile.user_id, profile.identity]))
        : undefined;
    } else {
      const context = contextResponse.data;
      if (context.length === 0 || context[0].active_member_count !== 2) return { status: 'unpaired' };

      const currentProfile = context.find((profile) => profile.user_id === user.id);
      const partnerProfile = context.find((profile) => profile.user_id !== user.id);
      if (!currentProfile) return { status: 'unavailable' };
      coupleId = currentProfile.couple_id;
      identity = currentProfile.identity;
      displayName = currentProfile.display_name;
      partnerName = partnerProfile?.display_name ?? partnerName;
      identities = context.length === 2
        ? new Map(context.map((profile) => [profile.user_id, profile.identity]))
        : undefined;
    }

    const repository = createSupabaseBookingRepository(
      client,
      coupleId,
      user.id,
      identities,
    );
    const photoRepository = createSupabasePhotoRepository(
      client,
      coupleId,
      user.id,
    );
    void photoRepository.listAll?.();
    const snapshot = await repository.load();
    return {
      status: 'ready',
      snapshot,
      identity,
      displayName,
      email: user.email ?? '',
      partnerName,
      repository,
      photoRepository,
    };
  } catch {
    return { status: 'unavailable' };
  }
}

export function useCloudSnapshot(): { state: CloudSnapshotState; refresh: () => Promise<void> } {
  const [state, setState] = useState<CloudSnapshotState>({ status: 'loading' });
  const refreshRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;

    const refresh = async () => {
      const next = await loadCloudSnapshot();
      if (active) setState(next);
    };

    refreshRef.current = refresh;
    void refresh();
    timer = window.setInterval(() => void refresh(), 30_000);
    return () => {
      active = false;
      refreshRef.current = async () => undefined;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  const refresh = useCallback(() => refreshRef.current(), []);
  return { state, refresh };
}

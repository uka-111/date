import { useCallback, useEffect, useRef, useState } from 'react';
import type { DailyNote, Invitation, PartnerId } from '../../src/domain/models';
import type { BookingSnapshot } from '../../src/app/bookingSnapshot';
import type { DateBookingRepository } from '../../src/app/bookingRepository';
import type { PhotoRecord, PhotoRepository } from '../../src/storage/photoRepository';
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
      isPreview: boolean;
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

function createIsolatedPreviewState() {
  const now = new Date().toISOString();
  const note = (ownerId: PartnerId, date: string, body: string): DailyNote => ({
    ownerId,
    date,
    title: '文字记录',
    body,
    createdAt: now,
    updatedAt: now,
  });
  const snapshot: BookingSnapshot = {
    availability: [
      { id: 'preview-availability-him', ownerId: 'him', date: '2026-09-09', periods: ['evening'], note: '', updatedAt: now },
      { id: 'preview-availability-her', ownerId: 'her', date: '2026-09-09', periods: ['evening'], note: '', updatedAt: now },
    ],
    invitations: [
      {
        id: 'preview-records-dinner',
        senderId: 'him',
        recipientId: 'her',
        date: '2026-09-09',
        periods: ['evening'],
        activity: ['一起吃晚餐'],
        note: '去常去的那家小店',
        status: 'confirmed',
        createdAt: now,
        updatedAt: now,
        history: [{ id: 'preview-records-dinner-created', actorId: 'him', action: 'created', createdAt: now }],
      },
      {
        id: 'preview-records-walk',
        senderId: 'her',
        recipientId: 'him',
        date: '2026-09-18',
        periods: ['afternoon'],
        activity: ['沿着河边散步'],
        note: '',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
        history: [{ id: 'preview-records-walk-created', actorId: 'her', action: 'created', createdAt: now }],
      },
    ],
    notifications: [],
    dailyNotes: [
      note('him', '2026-09-09', '晚饭后的风很舒服，回家路上还聊了好久。'),
      note('her', '2026-09-09', '甜点分着吃刚刚好，下次还想再来。'),
      note('him', '2026-09-18', '一起沿河边慢慢走，不赶时间。'),
      note('her', '2026-09-24', '把今天的晚霞也留在这一页。'),
    ],
    viewPreference: 'month',
  };
  const repository: DateBookingRepository = {
    load: async () => snapshot,
    saveAvailability: async (input) => {
      const existing = snapshot.availability.find((item) => item.date === input.date && item.ownerId === 'him');
      if (existing) Object.assign(existing, { periods: input.periods, note: input.note, updatedAt: new Date().toISOString() });
      else snapshot.availability.push({ id: `preview-availability-${input.date}`, ownerId: 'him', ...input, updatedAt: new Date().toISOString() });
    },
    createInvitation: async (input) => {
      const id = `preview-invitation-${crypto.randomUUID()}`;
      const createdAt = new Date().toISOString();
      const { activities, ...invitationInput } = input;
      snapshot.invitations.push({
        id,
        senderId: 'him',
        recipientId: 'her',
        ...invitationInput,
        activity: activities,
        status: 'pending',
        createdAt,
        updatedAt: createdAt,
        history: [{ id: `${id}-created`, actorId: 'him', action: 'created', createdAt }],
      });
      return id;
    },
    respondToInvitation: async () => undefined,
    markNotificationRead: async (id) => {
      snapshot.notifications = snapshot.notifications.map((item) =>
        item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
      );
    },
    saveDailyNote: async (input) => {
      const existing = snapshot.dailyNotes.find((item) => item.date === input.date && item.ownerId === 'him');
      if (existing) Object.assign(existing, { ...input, updatedAt: new Date().toISOString() });
      else snapshot.dailyNotes.push(note('him', input.date, input.body));
    },
    deleteDailyNote: async (date) => {
      snapshot.dailyNotes = snapshot.dailyNotes.filter((item) => !(item.date === date && item.ownerId === 'him'));
    },
    saveViewPreference: async (viewPreference) => { snapshot.viewPreference = viewPreference; },
    subscribe: () => () => undefined,
  };

  const imageUrl = (background: string, accent: string) => `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360"><rect width="480" height="360" fill="${background}"/><circle cx="360" cy="92" r="58" fill="${accent}" opacity=".7"/><path d="M0 282 Q95 208 185 268 T360 250 T520 270 V360 H0Z" fill="${accent}" opacity=".48"/><path d="M0 316 Q110 254 220 314 T480 300 V360 H0Z" fill="#fff" opacity=".35"/></svg>`,
  )}`;
  const photo = (id: string, ownerId: PartnerId, date: string, title: string, colors: [string, string], order: number): PhotoRecord => {
    const blob = new Blob([imageUrl(...colors)], { type: 'image/svg+xml' });
    return { id, ownerId, date, title, blob, thumbnail: blob, url: imageUrl(...colors), thumbnailUrl: imageUrl(...colors), createdAt: now, order };
  };
  const photos = [
    photo('preview-photo-mine-1', 'him', '2026-09-09', '夜晚散步', ['#dce5e5', '#edb697'], 0),
    photo('preview-photo-mine-2', 'him', '2026-09-24', '晚霞与街角', ['#ead8c9', '#e99b80'], 0),
    photo('preview-photo-partner-1', 'her', '2026-09-09', '晚餐后的甜点', ['#e7d9e2', '#c7a6bd'], 0),
    photo('preview-photo-partner-2', 'her', '2026-09-18', '河边的风景', ['#d6e1df', '#9cbdb4'], 0),
  ];
  const photoRepository: PhotoRepository = {
    list: async (date, ownerId) => photos.filter((item) => item.date === date && (!ownerId || item.ownerId === ownerId)).sort((a, b) => a.order - b.order),
    listAll: async () => [...photos].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order),
    add: async (input) => {
      const existing = photos.filter((item) => item.date === input.date && item.ownerId === 'him');
      if (existing.length >= 30) throw new Error('每天最多保存 30 张照片');
      const url = URL.createObjectURL(input.blob);
      const record: PhotoRecord = {
        id: `preview-photo-${crypto.randomUUID()}`,
        ownerId: 'him',
        date: input.date,
        title: input.title.trim(),
        blob: input.blob,
        thumbnail: input.blob,
        url,
        thumbnailUrl: url,
        createdAt: new Date().toISOString(),
        order: existing.length,
      };
      photos.push(record);
      return record;
    },
    updateTitle: async (id, title) => {
      const item = photos.find((photoItem) => photoItem.id === id);
      if (item) item.title = title.trim();
    },
    delete: async (id) => {
      const index = photos.findIndex((item) => item.id === id);
      if (index >= 0) {
        const [item] = photos.splice(index, 1);
        if (item.url?.startsWith('blob:')) URL.revokeObjectURL(item.url);
      }
    },
    count: async (date) => photos.filter((item) => item.date === date).length,
    countAll: async () => photos.length,
  };

  return {
    snapshot,
    repository,
    photoRepository,
  };
}

function isMissingCoupleContextFunction(error: { code: string; message: string }) {
  return error.code === 'PGRST202'
    || error.code === '42883'
    || (/get_current_couple_context/i.test(error.message) && /schema cache|not found|does not exist/i.test(error.message));
}

async function loadCloudSnapshot(): Promise<Exclude<CloudSnapshotState, { status: 'loading' }>> {
  const previewMode = new URLSearchParams(window.location.search).get('preview');
  if (previewMode === 'isolated' || previewMode === 'calendar') {
    const preview = createIsolatedPreviewState();
    return {
      status: 'ready',
      snapshot: preview.snapshot,
      identity: 'him',
      displayName: '小雨',
      email: 'preview@example.com',
      partnerName: '林林',
      repository: preview.repository,
      photoRepository: preview.photoRepository,
      isPreview: true,
    };
  }

  if (previewMode === 'notifications') {
    return {
      status: 'ready',
      snapshot: notificationPreviewSnapshot,
      identity: 'him',
      displayName: '小雨',
      email: 'preview@example.com',
      partnerName: '林林',
      repository: notificationPreviewRepository,
      photoRepository: createPhotoRepository('rebuild-notification-preview'),
      isPreview: true,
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
      isPreview: false,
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

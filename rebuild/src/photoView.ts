import type { PartnerId } from '../../src/domain/models';

export type PhotoView = 'mine' | 'partner';

export function photoOwnerForView(identity: PartnerId, view: PhotoView): PartnerId {
  if (view === 'mine') return identity;
  return identity === 'him' ? 'her' : 'him';
}

export function photoStateKey(date: string, identity: PartnerId, view: PhotoView): string {
  return `${date}:${photoOwnerForView(identity, view)}`;
}

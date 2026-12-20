import { useState } from 'react';
import type { Invitation, PartnerId } from '../../src/domain/models';
import type { NotificationRecord } from '../../src/storage/schema';
import { canRespondToInvitation } from '../../src/domain/invitations';

type NotificationSource = {
  notifications: NotificationRecord[];
  invitations: Invitation[];
  actorId: PartnerId;
};

export function unreadNotifications({ notifications, invitations, actorId }: NotificationSource) {
  return notifications.filter((item) => !item.readAt && item.recipientId === actorId
    && invitations.some((invitation) => invitation.id === item.invitationId));
}

export function NotificationItems({ notifications, invitations, actorId, onOpen }: NotificationSource & {
  onOpen: (id: string, date: string) => void;
}) {
  const [pressedId, setPressedId] = useState<string | null>(null);
  const visible = unreadNotifications({ notifications, invitations, actorId });
  return <div className="notice-list" role="region" aria-label="提醒列表">
    {visible.map((notification) => {
      const invitation = invitations.find((item) => item.id === notification.invitationId);
      if (!invitation) return null;
      const date = invitation.date;
      const title = invitation.activity.join('、') || '见面安排';
      const day = new Date(`${date}T00:00:00`);
      const dateLabel = `${day.getMonth() + 1}月${day.getDate()}日 · 星期${'日一二三四五六'[day.getDay()]}`;
      const headline = invitation.status === 'confirmed' ? '你们的安排已经确定'
        : invitation.status === 'rejected' ? '这份邀请没有继续'
        : invitation.status === 'cancelled' ? '这份安排已取消'
        : canRespondToInvitation(invitation, actorId) ? '有一项安排需要你处理'
        : '等待对方回应';
      const pressed = pressedId === notification.id;
      return <button type="button" className={`notice-item${pressed ? ' notice-item--pressed' : ''}`} data-pressed={pressed}
        key={notification.id}
        onPointerDown={() => setPressedId(notification.id)}
        onPointerUp={() => setPressedId(null)}
        onPointerLeave={() => setPressedId(null)}
        onBlur={() => setPressedId(null)}
        onClick={() => onOpen(notification.id, date)}>
        <strong>{headline}</strong><span>{dateLabel} · {title}</span>
      </button>;
    })}
    {visible.length === 0 && <p className="notice-empty">暂时没有新的提醒</p>}
  </div>;
}

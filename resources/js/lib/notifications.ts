import { router } from '@inertiajs/react';
import type { NotificationApi } from '../Components/notifications/NotificationBell';
import { jsonFetch } from './http';

/** The bell's data on the website (session-signed-in endpoints). */
export const webNotifications: NotificationApi = {
  load: async () => {
    const r = await jsonFetch<{ items: any[]; unread: number }>('/notifications');
    if (!r.ok) throw new Error('notifications');
    return r.data;
  },
  markRead: async (ids) => {
    const r = await jsonFetch<{ unread: number }>('/notifications/read', { body: { ids } });
    return { unread: r.data?.unread ?? 0 };
  },
  open: (link) => router.visit(link),
};

export const resendEmailConfirmation = async () => {
  const r = await jsonFetch<{ ok: boolean; message?: string }>('/email/verification-notification', { body: {} });
  return { ok: r.ok && !!r.data?.ok, message: r.data?.message };
};

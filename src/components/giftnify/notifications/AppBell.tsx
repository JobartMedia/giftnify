import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useContent } from "@/lib/content";
import { NotificationBell, EmailConfirmBanner, type NotificationApi, type NotificationItem } from "./NotificationBell";

/** The bell in the app (signed-in only), on the website's /api/v1/me/notifications. */
export function AppBell({ tone = "light", align = "right" }: { tone?: "light" | "dark"; align?: "left" | "right" }) {
  const { me } = useMe();
  const content = useContent();
  const navigate = useNavigate();
  const bellApi = useMemo<NotificationApi>(() => ({
    load: () => api<{ items: NotificationItem[]; unread: number }>("/me/notifications"),
    markRead: (ids) => api<{ unread: number }>("/me/notifications/read", { body: { ids } }),
    open: (link) => { navigate({ to: link as never }).catch(() => window.location.assign(link)); },
  }), [navigate]);
  if (!me) return null;
  return <NotificationBell api={bellApi} initialUnread={me.notifications_unread ?? 0} tone={tone} align={align} sounds={content.sounds} />;
}

/** "Confirm your email" strip in the app for accounts made with email + password. */
export function AppEmailBanner() {
  const { me } = useMe();
  if (!me || me.email_verified !== false) return null;
  return (
    <EmailConfirmBanner email={me.email} resend={async () => {
      try { const r = await api<{ ok: boolean; message?: string }>("/me/verify-email", { body: {} }); return r; }
      catch { return { ok: false, message: "Could not send. Try again in a few minutes." }; }
    }} />
  );
}

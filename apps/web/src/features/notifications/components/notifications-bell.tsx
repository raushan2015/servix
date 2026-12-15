// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import {
  Bell,
  Bot,
  CalendarClock,
  CheckCheck,
  ClipboardList,
  Newspaper,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { timeAgo } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useMarkNotificationsRead } from '../api/actions/use-mark-notifications-read';
import { useNotifications } from '../api/queries';
import { t } from '@/lib/i18n';

const ICON: Record<string, React.ReactNode> = {
  task_assigned: <ClipboardList className="h-[1rem] w-[1rem] text-brand-2" />,
  approval: <CheckCheck className="h-[1rem] w-[1rem] text-green" />,
  system_alert: <TriangleAlert className="h-[1rem] w-[1rem] text-red" />,
  security: <ShieldAlert className="h-[1rem] w-[1rem] text-amber" />,
  agent_run: <Bot className="h-[1rem] w-[1rem] text-brand-2" />,
  digest: <Newspaper className="h-[1rem] w-[1rem] text-ink-2" />,
  general: <CalendarClock className="h-[1rem] w-[1rem] text-ink-2" />,
};

/** The top-bar bell: unread count, the latest notifications, mark as read, open. */
export function NotificationsBell() {
  const { data } = useNotifications();
  const mark = useMarkNotificationsRead();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const now = useNow()?.getTime() ?? 0;
  const unread = data?.unread ?? 0;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) =>
      !box.current?.contains(e.target as Node) &&
      !panel.current?.contains(e.target as Node) &&
      setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative ml-[2.1rem] max-lg:ml-[1.2rem]">
      <button
        type="button"
        aria-label={unread ? t('Notifications ({unread} unread)', { unread }) : t('Notifications')}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={(e) => {
          // The top bar clips its overflow, so the panel is placed in a portal under the bell.
          const r = e.currentTarget.getBoundingClientRect();
          setPos({ top: r.bottom + 10, right: Math.max(8, window.innerWidth - r.right - 10) });
          setOpen((o) => !o);
        }}
        className="relative flex text-ink hover:text-white"
      >
        <Bell className="h-[1.3rem] w-[1.3rem]" strokeWidth={1.8} />
        {unread > 0 && (
          <span className="absolute top-[-0.35rem] right-[-0.45rem] flex h-[1rem] min-w-[1rem] items-center justify-center rounded-full border border-topbar bg-red px-[0.2rem] text-[0.58rem] font-semibold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label={t('Notifications')}
            style={{ top: pos.top, right: pos.right }}
            className="fixed z-50 w-[23rem] max-lg:max-w-full overflow-hidden rounded-[0.6rem] border border-line-strong bg-[#0a1a30] shadow-2xl shadow-black/60"
          >
            <header className="flex items-center justify-between border-b border-line px-[0.9rem] py-[0.65rem]">
              <span className="text-[0.9rem] font-semibold text-white">{t('Notifications')}</span>
              <button
                type="button"
                disabled={!unread}
                onClick={() => mark.mutate(undefined)}
                className="text-[0.74rem] text-link hover:underline disabled:text-muted disabled:no-underline"
              >
                {t('Mark all as read')}
              </button>
            </header>
            <ul className="scrollbar-thin max-h-[26rem] overflow-y-auto">
              {(data?.items ?? []).map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.read) mark.mutate([n.id]);
                      setOpen(false);
                      if (n.link) router.push(n.link);
                    }}
                    className={`flex w-full gap-[0.65rem] border-b border-line-soft px-[0.9rem] py-[0.6rem] text-left hover:bg-white/5 ${n.read ? '' : 'bg-brand/5'}`}
                  >
                    <span className="mt-[0.15rem] shrink-0">{ICON[n.kind] ?? ICON.general}</span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-[0.8rem] leading-[1.1rem] ${n.read ? 'text-ink-2' : 'font-medium text-white'}`}
                      >
                        {n.title}
                      </span>
                      {n.body && (
                        <span className="mt-[0.15rem] line-clamp-2 block text-[0.72rem] text-ink-2">
                          {n.body}
                        </span>
                      )}
                      <span className="mt-[0.2rem] block text-[0.66rem] text-muted" suppressHydrationWarning>
                        {now ? timeAgo(n.createdAt, now) : ''}
                      </span>
                    </span>
                    {!n.read && (
                      <span className="mt-[0.35rem] h-[0.5rem] w-[0.5rem] shrink-0 rounded-full bg-brand" />
                    )}
                  </button>
                </li>
              ))}
              {data && !data.items.length && (
                <li className="px-[0.9rem] py-[1.6rem] text-center text-[0.8rem] text-ink-2">
                  {t("You're all caught up.")}
                </li>
              )}
            </ul>
            <footer className="border-t border-line px-[0.9rem] py-[0.5rem] text-right">
              <button
                type="button"
                onClick={() => (setOpen(false), router.push('/profile?tab=notifications'))}
                className="text-[0.74rem] text-link hover:underline"
              >
                {t('Notification settings')}
              </button>
            </footer>
          </div>,
          document.body,
        )}
    </div>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import {
  CircleArrowUp,
  Cloud,
  Coffee,
  Crown,
  ExternalLink,
  Globe,
  Keyboard,
  LogOut,
  MessageSquareText,
  Palette,
  Settings,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog } from '@/components/form/dialog';
import { FeedbackDialog } from '@/features/feedback/components/feedback-dialog';
import { useUpdate } from '@/features/updates/api/queries';
import { useTechshanAccount } from '@/features/profile/api/queries';
import { UpdateDialog } from '@/features/updates/components/update-dialog';
import { authClient } from '@/lib/auth-client';
import { roleLabel } from '@/lib/format';
import { Avatar } from './avatar';
import type { ShellUser } from './types';
import { LANGUAGES, chosenLanguage, t, tk } from '@/lib/i18n';

const BUY_ME_A_COFFEE_URL = 'https://www.buymeacoffee.com/raushan2015';

const SHORTCUTS: [string, string][] = [
  [tk('Esc'), tk('Close the open dialog or menu; cancel an inline edit')],
  [tk('Enter'), tk('Confirm an inline edit (a server name, a host entry…)')],
  [tk('Ctrl / ⌘ + S'), tk('Save the file open in Files or Configuration Files')],
  [tk('Enter'), tk('Send a chat message (Shift + Enter for a new line)')],
  [tk('Ctrl / ⌘ + Enter'), tk('Send a chat message when Enter is set to add a line')],
];

/** Avatar dropdown — defined by User-View-Profile-page.PNG (top right). */
export function ProfileMenu({ user, settings, children }: { user: ShellUser; /** The panel's settings are the administrators'; everyone has their own under Profile. */ settings: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const [updates, setUpdates] = useState(false);
  const { data: update } = useUpdate();
  const { data: techshan } = useTechshanAccount();
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const qc = useQueryClient();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function signOut() {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem('servix.connect.activeServerId');
      } catch {
        /* ignore */
      }
    }
    qc.removeQueries({ queryKey: ['remote'] });
    await authClient.signOut();
    router.replace('/login');
    router.refresh();
  }

  /** A link when it has an href, a button when it has an action; with neither it is shown as not available. */
  const item = (icon: LucideIcon, label: string, href?: string, extra?: ReactNode, action?: () => void, why?: string) => {
    const Icon = icon;
    const body = (
      <>
        <Icon className="h-[1rem] w-[1rem] text-ink-2" strokeWidth={1.8} />
        <span className="flex-1">{label}</span>
        {extra}
      </>
    );
    const cls = 'flex h-[2.1rem] items-center gap-[0.9rem] rounded-[0.35rem] px-[0.9rem] text-[0.85rem] text-ink hover:bg-white/5';
    return href ? (
      href.startsWith('http') ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cls} onClick={() => setOpen(false)} role="menuitem">
          {body}
        </a>
      ) : (
        <Link href={href} className={cls} onClick={() => setOpen(false)} role="menuitem">
          {body}
        </Link>
      )
    ) : (
      <button
        type="button"
        className={`${cls} w-full text-left disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent`}
        role="menuitem"
        disabled={!action}
        title={action ? undefined : why}
        onClick={() => {
          setOpen(false);
          action?.();
        }}
      >
        {body}
      </button>
    );
  };

  return (
    <div ref={ref} className="relative">
      {shortcuts && (
        <Dialog title={t('Keyboard Shortcuts')} subtitle={t('The shortcuts that work in Servix today.')} width="30rem" onClose={() => setShortcuts(false)}>
          <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-y-[0.55rem] text-[0.8rem]">
            {SHORTCUTS.map(([keys, what]) => (
              <div key={keys} className="contents">
                <dt>
                  <kbd className="rounded-[0.3rem] border border-line-strong bg-panel-2 px-[0.45rem] py-[0.1rem] font-mono text-[0.72rem] text-white">{t(keys)}</kbd>
                </dt>
                <dd className="text-ink">{t(what)}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      )}
      {feedback && <FeedbackDialog email={user.email} onClose={() => setFeedback(false)} />}
      {updates && <UpdateDialog onClose={() => setUpdates(false)} />}
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {children}
      </button>
      {open && (
        <div
          role="menu"
          // On a phone it hangs from the screen's edge, not from the avatar: "as wide as its box" there was the avatar's own width, which cut every entry off.
          className="absolute top-[calc(100%+0.45rem)] right-[-0.6rem] z-50 w-[16rem] rounded-[0.5rem] border border-line-strong bg-[#0a1a30] p-[0.3rem] shadow-2xl shadow-black/60 max-lg:fixed max-lg:top-[3.6rem] max-lg:right-[0.5rem] max-lg:max-h-[calc(100dvh-4.2rem)] max-lg:max-w-[calc(100vw-1rem)] max-lg:overflow-y-auto"
        >
          <div className="flex items-center gap-[0.8rem] px-[0.7rem] pt-[0.6rem] pb-[0.9rem]">
            <Avatar user={user} className="h-[3.4rem] w-[3.4rem] text-[1.1rem]" />
            <div className="min-w-0">
              <p className="truncate text-[0.9rem] font-semibold text-ink">{user.name}</p>
              <p className="truncate text-[0.72rem] text-muted">{user.email}</p>
              <span className="mt-[0.3rem] inline-flex items-center gap-[0.3rem] rounded-[0.3rem] bg-green/10 px-[0.4rem] py-[0.1rem] text-[0.62rem] text-green">
                <Crown className="h-[0.7rem] w-[0.7rem]" /> {roleLabel(user.role)}
              </span>
            </div>
          </div>
          <div className="space-y-[0.1rem]">
            {item(User, t('View Profile'), '/profile')}
            {settings && item(Settings, t('Account Settings'), '/settings')}
            {settings && item(Palette, t('Appearance'), '/settings/theme-appearance')}
            {item(Globe, t('Language'), '/profile?tab=preferences', <span className="text-[0.78rem] text-muted">{(LANGUAGES[chosenLanguage()] ?? 'English').replace(/ \(.*\)$/, '')}</span>)}
            {item(Keyboard, t('Keyboard Shortcuts'), undefined, undefined, () => setShortcuts(true))}
            {item(MessageSquareText, t('Send Feedback'), undefined, undefined, () => setFeedback(true))}
            {item(CircleArrowUp, t('Check for Updates'), undefined, update?.available ? <span className="rounded-[0.3rem] bg-amber/15 px-[0.4rem] py-[0.1rem] text-[0.62rem] font-semibold text-amber uppercase">{t('Update')}</span> : undefined, () => setUpdates(true))}
            {item(Cloud, t('techshan.app'), '/profile?tab=techshan', techshan?.canManage && (techshan.connected ? <span className="rounded-[0.3rem] bg-green/15 px-[0.4rem] py-[0.1rem] text-[0.62rem] font-semibold text-green">{t('Connected')}</span> : <span className="text-[0.75rem] text-muted">{t('Connect')}</span>))}
          </div>
          <div className="my-[0.4rem] border-t border-line" />
          {item(Coffee, t('Buy Me a Coffee'), BUY_ME_A_COFFEE_URL, <ExternalLink className="h-[0.9rem] w-[0.9rem] text-ink-2" />)}
          <button
            type="button"
            role="menuitem"
            onClick={signOut}
            className="flex h-[2.1rem] w-full items-center gap-[0.9rem] rounded-[0.35rem] px-[0.9rem] text-left text-[0.85rem] text-red hover:bg-red/10"
          >
            <LogOut className="h-[1rem] w-[1rem]" strokeWidth={1.8} /> {t('Sign Out')}
          </button>
        </div>
      )}
    </div>
  );
}

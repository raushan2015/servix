// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Logo } from '@servix/ui';
import {
  ChevronDown,
  House,
  Menu,
  MessagesSquare,
  Settings,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { PageShellConfig } from './page-config';
import { FeedbackButton } from '@/features/feedback/components/feedback-button';
import { UpdateButton } from '@/features/updates/components/update-button';
import { NotificationsBell } from '@/features/notifications/components/notifications-bell';
import { Avatar } from './avatar';
import { GlobalSearch } from './global-search';
import { GlobalServerSelector } from './global-server-selector';
import { ProfileMenu } from './profile-menu';
import type { ShellUser } from './types';
import { t } from '@/lib/i18n';

/** Main sections: links in the top bar on desktop, first block of the drawer on phones. */
export const NAV: { key: NonNullable<PageShellConfig['topNav']>; label: string; href: string; icon: LucideIcon }[] = [
  { key: 'office', get label() { return t('Home'); }, href: '/', icon: House },
  { key: 'chat', get label() { return t('AI Chat'); }, href: '/chat', icon: MessagesSquare },
  { key: 'settings', get label() { return t('Settings'); }, href: '/settings', icon: Settings },
];

export function TopBar({
  config,
  user,
  serverAccess = true,
  areas = [],
  ai,
  settings,
  menuOpen,
  onMenu,
}: {
  config: PageShellConfig;
  user: ShellUser;
  serverAccess?: boolean;
  areas?: readonly string[];
  /** AI Chat is the server owner's. */
  ai: boolean;
  /** Settings are the administrators'. */
  settings: boolean;
  menuOpen: boolean;
  onMenu: () => void;
}) {
  return (
    <header className="z-40 flex min-w-0 items-center border-b border-[#0c192a] bg-topbar pr-[1rem] pl-[0.95rem] max-lg:sticky max-lg:top-0 max-lg:h-[3.5rem] max-lg:shrink-0 lg:relative lg:h-full lg:overflow-x-clip">
      <button type="button" onClick={onMenu} aria-label={menuOpen ? t('Close menu') : t('Open menu')} aria-expanded={menuOpen} className="mr-[0.7rem] -ml-[0.3rem] flex h-[2.5rem] w-[2.5rem] shrink-0 items-center justify-center rounded-[0.5rem] text-ink hover:bg-white/5 lg:hidden">
        {menuOpen ? <X className="h-[1.4rem] w-[1.4rem]" /> : <Menu className="h-[1.4rem] w-[1.4rem]" />}
      </button>
      <Link href="/" aria-label={t('Servix home')} className="mr-[2.2rem] shrink-0 max-lg:mr-auto">
        <Logo size="md" />
      </Link>

      <nav aria-label={t('Main')} className="hidden items-center gap-[0.2rem] whitespace-nowrap lg:flex">
        {NAV.filter((n) => (ai || n.key !== 'chat') && (settings || n.key !== 'settings')).map(({ key, label, href, icon: Icon }) => {
          const active = config.topNav === key;
          return (
            <Link
              key={key}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={
                'flex h-[2.25rem] items-center gap-[0.5rem] rounded-[0.4rem] px-[1.05rem] text-[0.86rem] transition-colors ' +
                (active
                  ? 'border border-[#12305e] bg-nav-pill text-[#4aa8ff]'
                  : 'border border-transparent text-ink hover:bg-white/5')
              }
            >
              <Icon className="h-[1.1rem] w-[1.1rem]" strokeWidth={active ? 2.2 : 1.7} fill={active && key === 'office' ? 'currentColor' : 'none'} />
              {label}
            </Link>
          );
        })}
      </nav>

      <GlobalSearch
        placeholder={config.search}
        serverAccess={serverAccess}
        serverManage={ai}
        areas={areas}
        settingsAccess={settings}
        className="ml-auto hidden h-[2.15rem] w-[16.9rem] max-lg:max-w-full shrink-0 items-center gap-[0.6rem] rounded-[0.5rem] border border-line bg-field lg:flex px-[0.8rem] text-muted focus-within:border-brand/60"
        inputClassName="w-full bg-transparent text-[0.8rem] text-ink outline-none placeholder:text-muted"
      />

      <GlobalServerSelector className="ml-[0.75rem] shrink-0 max-lg:hidden" />

      <UpdateButton />

      <FeedbackButton email={user.email} />

      <NotificationsBell />

      <ProfileMenu user={user} settings={settings}>
        <span className="ml-[1.3rem] flex items-center gap-[0.7rem] max-lg:ml-[0.8rem]">
          <Avatar user={user} className="h-[2.25rem] w-[2.25rem] text-[0.85rem]" />
          <span className="hidden flex-col text-left leading-tight lg:flex">
            <span className="text-[0.82rem] font-medium text-ink">{user.name}</span>
            <span className="text-[0.72rem] text-muted">{t('You')}</span>
          </span>
          <ChevronDown className="ml-[3.3rem] hidden h-[1rem] w-[1rem] text-ink-2 lg:block" />
        </span>
      </ProfileMenu>
    </header>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import Link from 'next/link';
import { GlobalSearch } from './global-search';
import { GlobalServerSelector } from './global-server-selector';
import type { PageShellConfig, SidebarSlot } from './page-config';
import { PromoCard } from './promo-card';
import { ServerQuickActions } from './server-quick-actions';
import { AI_NAV, COMPUTE_NAV, SERVER_NAV, type NavItem } from './sidebar-nav-items';
import { NAV } from './top-bar';
import { t } from '@/lib/i18n';

export function Sidebar({
  pathname,
  serverAccess,
  serverManage,
  areas,
  settingsAccess,
  slot,
  className,
  open,
  topNav,
  search,
}: {
  /** Phones: the drawer is showing. */
  open: boolean;
  /** Phones: the top bar's links and search live at the top of the drawer. */
  topNav: PageShellConfig['topNav'];
  search: string;
  pathname: string;
  serverAccess: boolean;
  /** The AI pages are the server owner's. */
  serverManage: boolean;
  /** The parts of My Server this person was given; the others are not in the menu. */
  areas: readonly string[];
  settingsAccess: boolean;
  slot: SidebarSlot;
  className?: string;
}) {
  // With the AI pages under the server menu the list is long: rows are tighter.
  const dense = serverAccess && serverManage;
  const row = (items: NavItem[]) =>
    items.map(({ label, href, icon: Icon }) => {
      // Settings has sub-pages (/server/settings/logs…); the others match exactly, or by their own sub-pages. Tools is a Settings sub-page with its own entry.
      const active =
        pathname === href ||
        (href === '/server/settings' && pathname.startsWith(`${href}/`) && !SERVER_NAV.some((n) => n.href === pathname)) ||
        (!href.startsWith('/server') && href !== '/compute' && pathname.startsWith(`${href}/`));
      return (
        <li key={href}>
          <Link
            href={href}
            prefetch={false}
            aria-current={active ? 'page' : undefined}
            className={
              `flex ${dense ? 'h-[2rem]' : 'h-[2.35rem]'} max-lg:h-[2.75rem] items-center gap-[0.8rem] rounded-r-[0.45rem] pl-[1.1rem] text-[0.9rem] transition-colors ` +
              (active ? 'bg-nav-active font-medium text-white' : 'text-ink-2 hover:bg-white/5 hover:text-ink')
            }
          >
            <Icon className="h-[1.05rem] w-[1.05rem]" strokeWidth={1.8} fill={active ? 'currentColor' : 'none'} fillOpacity={0.25} />
            {label}
          </Link>
        </li>
      );
    });
  return (
    <aside
      className={`flex min-h-0 flex-col gap-[0.6rem] max-lg:fixed max-lg:top-[3.5rem] max-lg:bottom-0 max-lg:left-0 max-lg:z-50 max-lg:w-[17.5rem] max-lg:max-w-[85vw] max-lg:overflow-y-auto max-lg:border-r max-lg:border-[#102139] max-lg:bg-[#030d1c] max-lg:pt-[0.6rem] max-lg:pr-[0.5rem] max-lg:pb-[1rem] max-lg:transition-transform max-lg:duration-200 lg:overflow-hidden ${open ? '' : 'max-lg:invisible max-lg:-translate-x-full'} ${className ?? ''}`}
    >
      <div className="shrink-0 pl-[0.5rem] lg:hidden">
        <GlobalServerSelector className="mb-[0.6rem] w-full [&>button]:w-full [&>button]:max-w-none" />
        <GlobalSearch
          placeholder={search}
          serverAccess={serverAccess}
          serverManage={serverManage}
          areas={areas}
          settingsAccess={settingsAccess}
          className="flex h-[2.5rem] flex-nowrap items-center gap-[0.6rem] rounded-[0.5rem] border border-line bg-field px-[0.8rem] text-muted focus-within:border-brand/60"
          inputClassName="w-full bg-transparent text-[0.9rem] text-ink outline-none placeholder:text-muted"
        />
        <nav aria-label={t('Main')} className="mt-[0.6rem] grid grid-cols-2 gap-[0.35rem]">
          {NAV.filter((n) => (serverManage || n.key !== 'chat') && (settingsAccess || n.key !== 'settings')).map(({ key, label, href, icon: Icon }) => (
            <Link
              key={key}
              href={href}
              aria-current={topNav === key ? 'page' : undefined}
              className={`flex h-[2.5rem] items-center gap-[0.5rem] rounded-[0.4rem] border px-[0.7rem] text-[0.86rem] ${topNav === key ? 'border-[#12305e] bg-nav-pill text-[#4aa8ff]' : 'border-[#102139] text-ink'}`}
            >
              <Icon className="h-[1.05rem] w-[1.05rem] shrink-0" strokeWidth={1.8} />
              <span className="truncate">{label}</span>
            </Link>
          ))}
        </nav>
      </div>
      <nav
        aria-label={t('Workspace')}
        className="min-h-0 shrink overflow-y-auto rounded-r-[0.6rem] border border-l-0 border-[#102139] bg-[#041020] pt-[0.7rem] pb-[0.9rem]"
      >
        <ul className="space-y-[0.05rem] pr-[0.45rem]">
          {row(serverAccess ? SERVER_NAV.filter((n) => !n.area || areas.includes(n.area)) : [])}
          {serverAccess && (
            <>
              <li aria-hidden="true" className="mt-[0.45rem] mb-[0.15rem] ml-[1.1rem] border-t border-[#102139] pt-[0.45rem] text-[0.66rem] font-semibold tracking-[0.08em] text-muted uppercase">
                {t('Compute')}
              </li>
              {row(COMPUTE_NAV)}
            </>
          )}
          {serverManage && (
            <>
              <li aria-hidden="true" className="mt-[0.45rem] mb-[0.15rem] ml-[1.1rem] border-t border-[#102139] pt-[0.45rem] text-[0.66rem] font-semibold tracking-[0.08em] text-muted uppercase">
                {t('AI')}
              </li>
              {row(AI_NAV)}
            </>
          )}
        </ul>
      </nav>

      {slot.kind === 'server' && (
        <>
          {/* The shortcuts create and change things: they are the administrators'. */}
          {serverManage && <ServerQuickActions set={slot.actions} />}
          <PromoCard lines={slot.promo} compact className="min-h-0 flex-1 max-lg:hidden" />
        </>
      )}
      {slot.kind === 'promo' && <PromoCard lines={slot.lines} sub={slot.sub} className="h-[21.2rem] min-h-0 shrink max-lg:hidden" />}
      {slot.kind === 'profile' && (
        <>
          <PromoCard lines={['Your', 'Server,', 'Your', 'Control.']} large className="h-[25.3rem] shrink-0 max-lg:hidden" />
          <p className="mt-auto pb-[0.4rem] pl-[1.25rem] text-[0.85rem] text-muted">{process.env.NEXT_PUBLIC_APP_VERSION}</p>
        </>
      )}
    </aside>
  );
}

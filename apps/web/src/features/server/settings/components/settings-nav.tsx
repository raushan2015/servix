// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronDown, Lock } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { settingsSlugRule } from '@/features/connect/components/remote-route-gate';
import { SETTINGS_NAV, settingsItemHref } from '../settings-nav-items';
import { t } from '@/lib/i18n';

/** Left list of Settings sections; sections without a page yet are shown but not linked. */
export function SettingsNav() {
  const pathname = usePathname();
  const { isRemote, activeServer, hasScope } = useActiveServer();
  // Phones: the list is folded under the current section's name, so the page itself starts near the top.
  const [open, setOpen] = useState(false);
  const current = SETTINGS_NAV.find((i) => i.slug && pathname === settingsItemHref(i));
  const CurrentIcon = current?.icon;
  return (
    <nav aria-label={t('Server settings')} className="scrollbar-thin flex min-h-0 flex-col overflow-y-auto rounded-card border border-line bg-panel px-[0.3rem] py-[0.3rem]">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex h-[2.75rem] items-center gap-[0.85rem] rounded-[0.4rem] pr-[0.7rem] pl-[0.75rem] text-left text-[0.9rem] font-medium text-white lg:hidden">
        {CurrentIcon && <CurrentIcon className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={2} />}
        <span className="min-w-0 flex-1 truncate">{current?.label ?? t('Settings sections')}</span>
        <span className="text-[0.72rem] font-normal text-ink-2">{open ? t('Close') : t('All sections')}</span>
        <ChevronDown className={`h-[1rem] w-[1rem] text-ink-2 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <ul className={`divide-y divide-line-soft ${open ? '' : 'max-lg:hidden'}`}>
        {[...SETTINGS_NAV].sort((a, b) => a.label.localeCompare(b.label)).map((item) => {
          const { label, slug, icon: Icon, hint } = item;
          const href = settingsItemHref(item);
          const active = !!href && pathname === href;
          const rule = slug ? settingsSlugRule(slug) : undefined;
          const remoteBlocked =
            isRemote &&
            (!rule ||
              (rule.requiresRemoteAdmin && !activeServer.supportsRemoteAdmin) ||
              (rule.scope && !hasScope(rule.scope)));
          const body = (
            <>
              <Icon className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={2} fill={active ? 'none' : 'currentColor'} fillOpacity={0.15} />
              <span className="min-w-0 flex-1 leading-[1.05rem]">
                <span className="block truncate">{label}</span>
                {active && <span className="block truncate text-[0.66rem] text-[#c9dbff]">{hint}</span>}
              </span>
              {remoteBlocked && <Lock className="mr-[0.55rem] h-[0.75rem] w-[0.75rem] shrink-0 text-ink-2" />}
            </>
          );
          const cls = `flex items-center gap-[0.85rem] rounded-[0.4rem] pl-[0.75rem] text-[0.84rem] ${active ? 'my-[0.1rem] h-[3rem] bg-gradient-to-r from-[#0c3aa6] to-[#0a2f86] font-medium text-white shadow-[0_0_0.9rem_rgba(30,107,255,0.35)]' : 'h-[2.05rem] text-ink max-lg:h-[2.6rem]'} ${remoteBlocked ? 'opacity-55' : ''}`;
          return (
            <li key={label} className="border-line-soft">
              {slug && href ? (
                <Link href={href} prefetch={false} aria-current={active ? 'page' : undefined} className={`${cls} ${active ? '' : 'hover:bg-white/5 hover:text-white'}`}>
                  {body}
                </Link>
              ) : (
                <span aria-disabled title={t('{label} — coming soon', { label })} className={`${cls} cursor-default opacity-90`}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

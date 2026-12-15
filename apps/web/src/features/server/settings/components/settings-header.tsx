// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronRight, House, RefreshCw, Settings, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useServers } from '@/features/server/api/queries';
import { ServerPicker } from '@/features/server/components/server-picker';
import { t } from '@/lib/i18n';

/** Page icon, breadcrumb, title and subtitle; server picker, online state, last update and Refresh. */
export function SettingsHeader({ icon: Icon, title, crumb, subtitle, updatedAt, refreshing, onRefresh }: { icon: LucideIcon; title: string; crumb: string; subtitle: string; updatedAt?: number; refreshing?: boolean; onRefresh: () => void }) {
  const servers = useServers();
  const online = servers.data?.[0]?.online ?? false;
  const at = updatedAt ? new Date(updatedAt) : null;
  return (
    <div className="grid grid-cols-[3rem_minmax(0,1fr)] items-start gap-x-[1rem] max-lg:gap-x-[0.75rem] lg:grid-cols-[4.6rem_minmax(0,1fr)_auto] lg:grid-rows-[auto_auto]">
      <span className="mt-[0.35rem] flex h-[3rem] w-[3rem] items-center lg:row-span-2 lg:h-[4.4rem] lg:w-[4.6rem] justify-center rounded-[0.6rem] border border-[#123b7a] bg-gradient-to-b from-[#0b2a63] to-[#071a3e] shadow-[0_0_1.4rem_rgba(43,141,255,0.3)]">
        <Icon className="h-[1.7rem] w-[1.7rem] text-[#2b8dff] lg:h-[2.5rem] lg:w-[2.5rem] drop-shadow-[0_0_0.6rem_#2b8dff]" strokeWidth={2} fill="currentColor" fillOpacity={0.2} />
      </span>
      <div className="min-w-0 pt-[0.2rem]">
        <nav aria-label={t('Breadcrumb')} className="flex flex-wrap items-center gap-[0.35rem] text-[0.76rem] text-ink">
          <House className="h-[0.8rem] w-[0.8rem]" />
          <Link href="/server" className="hover:text-white">
            {t('My Server')}
          </Link>
          <ChevronRight className="h-[0.75rem] w-[0.75rem] text-ink-2" />
          <Settings className="h-[0.8rem] w-[0.8rem]" />
          <Link href="/server/settings" className="hover:text-white">
            {t('Settings')}
          </Link>
          <ChevronRight className="h-[0.75rem] w-[0.75rem] text-ink-2" />
          <span aria-current="page">{crumb}</span>
        </nav>
        <h1 className="mt-[0.2rem] text-[1.4rem] leading-[1.75rem] font-bold text-white lg:text-[1.85rem] lg:leading-[2.15rem]">{title}</h1>
      </div>

      <div className="flex items-center gap-[0.9rem] max-lg:order-last max-lg:col-span-2 max-lg:mt-[0.7rem] max-lg:flex-wrap max-lg:gap-[0.5rem]">
        <ServerPicker servers={servers.data} className="max-lg:w-full max-lg:[&>button]:h-[2.8rem] max-lg:[&>button]:w-full lg:[&>button]:h-[3.6rem] lg:[&>button]:w-[15.4rem]" />
        <span className={`flex h-[3.6rem] w-[6.9rem] max-lg:h-[2.8rem] max-lg:text-[0.9rem] items-center justify-center gap-[0.6rem] rounded-card border text-[1.05rem] font-medium ${online ? 'border-green/25 bg-[#073226] text-green' : 'border-red/30 bg-red/10 text-red'}`}>
          <span className={`h-[1rem] w-[1rem] rounded-full ${online ? 'bg-green shadow-[0_0_0.6rem_#17e67f]' : 'bg-red'}`} /> {servers.data ? (online ? t('Online') : t('Offline')) : '…'}
        </span>
        <div className="flex h-[3.6rem] w-[18.8rem] max-lg:max-w-full max-lg:h-[2.8rem] max-lg:w-auto max-lg:min-w-0 max-lg:flex-1 max-lg:flex-nowrap max-lg:gap-[0.5rem] items-center justify-between rounded-card border border-line bg-panel pr-[0.7rem] pl-[0.8rem]">
          <p className="text-[0.78rem] leading-[1.3rem] text-ink max-lg:min-w-0 max-lg:text-[0.68rem] max-lg:leading-[1rem]">
            {t('Last updated:')}
            <span suppressHydrationWarning className="block text-[0.86rem] whitespace-pre text-white max-lg:truncate max-lg:text-[0.74rem]">
              {at ? (
                <>
                  <span className="max-lg:hidden">{`${at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}    `}</span>
                  <span className="lg:hidden">{`${at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, `}</span>
                  {at.toLocaleTimeString('en-GB')}
                </>
              ) : (
                '—'
              )}
            </span>
          </p>
          <button type="button" onClick={onRefresh} disabled={refreshing} aria-label={t('Refresh')} className="flex h-[2.3rem] shrink-0 flex-nowrap items-center gap-[0.5rem] rounded-[0.4rem] border border-brand/50 bg-[#0b2d66] px-[0.8rem] text-[0.8rem] text-white hover:bg-[#0e3a82] disabled:opacity-60 max-lg:h-[2rem] max-lg:px-[0.6rem]">
            <RefreshCw className={`h-[1.05rem] w-[1.05rem] text-brand-2 ${refreshing ? 'animate-spin' : ''}`} /> <span className="max-lg:hidden">{t('Refresh')}</span>
          </button>
        </div>
      </div>
      <p className="text-[0.86rem] text-ink max-lg:col-span-2 max-lg:mt-[0.5rem] lg:col-span-2 lg:col-start-2 lg:-mt-[0.1rem] lg:truncate">{subtitle}</p>
    </div>
  );
}

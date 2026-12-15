// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetworkOverview } from '@servix/types';
import { ArrowDownUp, Database, Globe, Network, SlidersHorizontal } from 'lucide-react';
import { IconTile } from '../../components/icon-tile';
import { StatTile } from '../../components/stat-tile';
import { linkStatus, listed, rate } from '../net-format';
import { t } from '@/lib/i18n';

/** Network Status, Active Interfaces, Default Route, DNS Servers, Network Traffic. */
export function NetworkStats({ n }: { n: NetworkOverview | undefined }) {
  const ifaces = (n?.interfaces ?? []).filter(listed);
  const up = ifaces.filter((i) => linkStatus(i) === 'Connected');
  const disabled = ifaces.filter((i) => !i.adminUp).length;
  const down = ifaces.filter((i) => i.adminUp && linkStatus(i) !== 'Connected' && !i.managedBy).length;
  const primary = n?.interfaces.find((i) => i.name === n.primary);
  const connected = !!n?.defaultRoute && !!primary && linkStatus(primary) === 'Connected';
  const dns = n?.dns.servers ?? [];
  return (
    <div className="grid lg:h-[5.5rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[13.1rem_12.25rem_11.8rem_13.9rem_minmax(0,1fr)] gap-[0.75rem]">
      <StatTile
        icon={Globe}
        label={t('Network Status')}
        value={<span className={!n ? '' : connected ? 'text-green' : 'text-red'}>{!n ? '—' : connected ? t('Connected') : n.defaultRoute ? t('Link down') : t('No default route')}</span>}
        sub={!n ? '' : down ? t('{down} interface{v2} without link', { down, v2: down === 1 ? '' : 's' }) : t('All interfaces operational')}
        dense
      />
      <StatTile icon={SlidersHorizontal} label={t('Active Interfaces')} value={n ? `${up.length} / ${ifaces.length}` : '—'} sub={n ? t('{disabled} disabled', { disabled }) : ''} dense />
      <StatTile icon={Network} label={t('Default Route')} value={n?.defaultRoute?.gateway ?? n?.defaultRoute6?.gateway ?? 'None'} sub={n?.defaultRoute ? `via ${n.defaultRoute.dev}` : n?.defaultRoute6 ? t('via {dev} (IPv6)', { dev: n.defaultRoute6.dev }) : ''} dense />
      <StatTile icon={Database} label={t('DNS Servers')} value={dns.length ? dns.slice(0, 2).map((d) => d.address).join(', ') : 'None'} sub={n ? t('{length} configured', { length: dns.length }) : ''} dense />
      <div className="flex min-w-0 items-center gap-[0.8rem] rounded-card border border-line bg-panel px-[0.8rem]">
        <IconTile icon={ArrowDownUp} size="lg" filled />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.74rem] text-ink-2">{t('Network Traffic')}</p>
          <div className="mt-[0.1rem] grid grid-cols-2 gap-[0.6rem]">
            <div className="min-w-0">
              <p className="truncate text-[1rem] leading-[1.55rem] font-semibold text-white">{rate(primary?.rxRate)}</p>
              <p className="text-[0.72rem] text-ink-2">{t('Download')}</p>
            </div>
            <div className="min-w-0">
              <p className="truncate text-[1rem] leading-[1.55rem] font-semibold text-white">{rate(primary?.txRate)}</p>
              <p className="text-[0.72rem] text-ink-2">{t('Upload')}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


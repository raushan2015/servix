// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DnsOverview } from '@servix/types';
import { BarChart2, Database, Layers, PieChart } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { useClearDnsCache } from '../api/actions/use-clear-dns-cache';
import type { Report } from '../report';
import { t as tr } from '@/lib/i18n';

const Stat = ({ icon: Icon, tone, value, label }: { icon: typeof Layers; tone: string; value: string; label: string }) => (
  <div className="flex items-center gap-[0.8rem]">
    <div className={`flex h-[2.2rem] w-[2.2rem] items-center justify-center rounded-full ${tone}`}>
      <Icon className="h-[1.1rem] w-[1.1rem]" />
    </div>
    <div>
      <div className="text-[1.1rem] font-semibold text-white">{value}</div>
      <div className="text-[0.74rem] text-ink-2">{label}</div>
    </div>
  </div>
);

/** The resolver cache's real counters (systemd-resolved) and the most queried names when queries are logged. */
export function CacheStatistics({ overview, canManage, report }: { overview: DnsOverview | undefined; canManage: boolean; report: Report }) {
  const clear = useClearDnsCache();
  const stats = overview?.cache ?? null;
  const lookups = stats ? stats.hits + stats.misses : 0;
  const top = overview?.topDomains ?? [];
  const max = Math.max(1, ...top.map((t) => t.count));
  const n = (v: number) => v.toLocaleString('en-US');

  return (
    <Panel
      title={tr('Cache Statistics')}
      subtitle={tr('DNS cache statistics and performance.')}
      icon={BarChart2}
      className="min-h-0 shrink-0"
      actions={
        <Btn variant="outline" disabled={!canManage || clear.isPending} onClick={() => void report(clear.mutateAsync(), (r) => `DNS cache cleared (${r.cleared}).`)}>
          {clear.isPending ? tr('Clearing…') : tr('Clear Cache')}
        </Btn>
      }
    >
      <div className="flex flex-col gap-[1.2rem] px-[0.8rem] pb-[0.8rem]">
        {stats ? (
          <div className="flex items-center justify-between px-[0.5rem]">
            <Stat icon={Layers} tone="bg-[#0c3aa6]/20 text-[#1e6bff]" value={n(stats.size)} label={tr('Cached Entries')} />
            <Stat icon={PieChart} tone="bg-green/10 text-green" value={lookups ? `${((stats.hits / lookups) * 100).toFixed(1)}%` : '—'} label={tr('Cache Hit Rate')} />
            <Stat icon={Database} tone="bg-[#0c3aa6]/20 text-[#1e6bff]" value={n(lookups)} label={tr('Lookups (hits + misses)')} />
          </div>
        ) : (
          <p className="px-[0.5rem] text-[0.78rem] text-ink-2">{overview ? tr('This server’s resolver does not publish cache statistics (they come from systemd-resolved).') : tr('Loading…')}</p>
        )}

        <div>
          <div className="mb-[0.6rem] flex items-center justify-between text-[0.74rem]">
            <span className="text-ink">{tr('Top Queried Domains')}</span>
            <span className="text-ink-2">{tr('Queries')}</span>
          </div>
          {top.length ? (
            <div className="flex flex-col gap-[0.4rem]">
              {top.map((item) => (
                <div key={item.domain} className="grid grid-cols-[10rem_1fr_3rem] items-center gap-[1rem] text-[0.74rem]">
                  <span className="truncate text-ink" title={item.domain}>
                    {item.domain}
                  </span>
                  <div className="h-[0.4rem] w-full overflow-hidden rounded-full bg-field">
                    <div className="h-full rounded-full bg-[#1e6bff]" style={{ width: `${(item.count / max) * 100}%` }} />
                  </div>
                  <span className="text-right text-white">{n(item.count)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[0.74rem] text-ink-2">{tr('Available when the resolver logs its queries (dnsmasq or unbound with query logging).')}</p>
          )}
        </div>
      </div>
    </Panel>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Activity } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Panel } from '../../components/panel';
import { TimeSeries } from '@/components/charts/time-series';
import { useServerApi } from '@/lib/use-server-api';
import { t } from '@/lib/i18n';

type NtpSample = { at: string; offsets: Record<string, number | null> };

const COLORS = ['#3b82f6', '#22c55e', '#a855f7', '#eab308', '#f97316', '#ec4899'];

/**
 * NTP Server Health — real offset samples recorded by the host agent
 * (one sample per minute while the page is open; kept 24 hours).
 */
export function NtpServerHealth() {
  const { activeId, api, key } = useServerApi();
  const { data: samples } = useQuery({
    queryKey: key(['server', 'time', 'history']),
    queryFn: () => api<NtpSample[]>('/server/time/history'),
    refetchInterval: 60_000,
    enabled: !!activeId,
  });

  const usable = (samples ?? []).filter((s) => Object.keys(s.offsets ?? {}).length > 0);
  const serverNames = [...new Set(usable.flatMap((s) => Object.keys(s.offsets ?? {})))];
  const times = usable.map((s) => s.at);

  const series = serverNames.map((name, i) => ({
    key: name,
    color: COLORS[i % COLORS.length]!,
    // The chart draws 0…max, so plot how far off each server is; a missed sample counts as 0.
    values: usable.map((s) => Math.abs(s.offsets[name] ?? 0)),
    area: false,
  }));
  const max = Math.max(1, ...series.flatMap((s) => s.values));

  return (
    <Panel
      icon={Activity}
      title={t('NTP Server Health')}
      subtitle={t('Absolute offset of configured NTP servers, sampled on this host (last 24 hours).')}
    >
      <div className="flex p-[0.8rem] gap-[1rem] max-lg:flex-col">
        <div className="flex-1 h-[10rem] max-lg:flex-none ml-[2rem] mb-[1.5rem] mt-2">
          {usable.length < 2 ? (
            <div className="flex h-full items-center justify-center text-[0.78rem] text-ink-2">
              {serverNames.length ? t('Collecting samples — the chart fills in over the next minutes.') : t('No NTP servers are reporting offsets yet.')}
            </div>
          ) : (
            <TimeSeries
              times={times}
              series={series}
              max={max}
              yLabel={(v) => (Number.isFinite(v) ? `${Math.round(v * 10) / 10} ms` : '—')}
              label={t('NTP server offsets')}
              ticks={6}
            />
          )}
        </div>

        <div className="w-[12rem] max-lg:max-w-full shrink-0 flex-col gap-2 mt-2 flex">
          {serverNames.slice(0, 6).map((name, i) => (
            <div key={name} className="flex items-center gap-2 text-[0.75rem] text-ink-2">
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
              <span className="truncate">{name}</span>
            </div>
          ))}
          {!serverNames.length && <span className="text-[0.75rem] text-ink-2">{t('No servers configured')}</span>}
        </div>
      </div>
    </Panel>
  );
}

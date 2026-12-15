// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmDetail } from '@servix/types';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { TimeSeries } from '@/components/charts/time-series';
import { pct, size, uptimeLong } from '../../vm-format';
import { VmScreen } from '../vm-screen';
import { VmSignIn } from './vm-sign-in';
import { t } from '@/lib/i18n';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[0.68rem] leading-[0.95rem] text-ink-2">{label}</p>
      <p className="truncate text-[0.74rem] leading-[1rem] text-white">{children ?? '—'}</p>
    </div>
  );
}

function Metric({
  title,
  value,
  sub,
  color,
  values,
  times,
}: {
  title: string;
  value: string;
  sub?: string;
  color: string;
  values: number[];
  times: string[];
}) {
  return (
    <div className="flex min-h-0 flex-col rounded-[0.45rem] border border-line bg-panel-2/60 px-[0.55rem] pt-[0.45rem] max-lg:h-[8.5rem]">
      <p className="text-[0.72rem] text-ink">{title}</p>
      <p className="truncate text-[0.95rem] font-semibold text-white">
        {value} {sub && <span className="text-[0.66rem] font-normal text-ink-2">{sub}</span>}
      </p>
      <TimeSeries
        className="mt-[0.3rem] mr-[0.1rem] mb-[1.2rem] ml-[1.9rem] min-h-[2.6rem] flex-1"
        ticks={4}
        label={title}
        times={times}
        series={[{ key: title, color, values, area: true }]}
        max={100}
        yLabel={(v) => `${Math.round(v)}%`}
      />
    </div>
  );
}

const rate = (b: number) =>
  `${b >= 1024 ** 2 ? (b / 1024 ** 2).toFixed(1) : (b / 1024).toFixed(1)} ${b >= 1024 ** 2 ? 'MB' : 'KB'}/s`;

/** Screen, identity, 30 min of CPU / memory / disk, network. */
export function VmOverview({ vm, now }: { vm: VmDetail; now: number }) {
  const times = vm.history.map((h) => h.t);
  const on = vm.state === 'running';
  const memPct = pct(vm.memUsed, vm.memMax);
  const diskPct = pct(vm.diskUsed, vm.diskCapacity);
  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-[0.55rem] max-lg:overflow-y-auto">
      {/* Phones: the screen on top, the facts in two columns under it, then one chart per row; the tab scrolls. */}
      <div className="grid shrink-0 grid-cols-2 gap-x-[0.8rem] gap-y-[0.6rem] lg:grid-cols-[9.4rem_minmax(0,1fr)_minmax(0,1fr)]">
        <VmScreen vm={vm} className="h-[6.3rem] max-lg:col-span-2 max-lg:h-[11.5rem]" />
        <div className="space-y-[0.3rem]">
          <Field label={t('OS')}>{vm.os ?? t('Unknown')}</Field>
          <Field label={t('VM ID')}>
            <span title={vm.uuid}>{vm.uuid.slice(0, 8)}</span>
          </Field>
          <Field label={t('Created')}>
            {vm.createdAt
              ? new Date(vm.createdAt).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })
              : '—'}
          </Field>
          <Field label={t('Uptime')}>{on ? uptimeLong(vm.startedAt, now) : '-'}</Field>
          {vm.login && <VmSignIn name={vm.name} users={vm.login} />}
        </div>
        <div className="space-y-[0.3rem] border-l border-line pl-[0.8rem]">
          <Field label={t('IP Address')}>{vm.ip ?? '-'}</Field>
          <Field label={t('MAC Address')}>{vm.mac}</Field>
          <Field label={t('Host Node')}>{vm.node}</Field>
          <Field label={t('Datastore')}>{vm.datastore}</Field>
          <p className="flex gap-[0.8rem] text-[0.7rem] text-ink-2">
            {t('Auto Start')}{' '}
            <span className={vm.autostart ? 'text-green' : 'text-ink'}>
              {vm.autostart ? t('Yes') : t('No')}
            </span>
          </p>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-[0.45rem] max-lg:flex-none lg:grid-cols-3">
        <Metric
          title={t('CPU Usage')}
          value={`${on ? Math.round(vm.cpuPct ?? 0) : 0}%`}
          color="#1e8bff"
          values={vm.history.map((h) => h.cpu)}
          times={times}
        />
        <Metric
          title={t('Memory Usage')}
          value={size(on ? (vm.memUsed ?? 0) : 0)}
          sub={`/ ${size(vm.memMax, 0)} (${on ? memPct : 0}%)`}
          color="#a855f7"
          values={vm.history.map((h) => h.mem)}
          times={times}
        />
        <Metric
          title={t('Disk Usage')}
          value={size(vm.diskUsed ?? 0, 0)}
          sub={`/ ${size(vm.diskCapacity ?? 0, 0)} (${diskPct}%)`}
          color="#22c55e"
          values={vm.history.map((h) => h.disk)}
          times={times}
        />
      </div>
      <div className="flex h-[2.2rem] shrink-0 items-center gap-[0.6rem] text-[0.76rem] max-lg:h-auto max-lg:gap-y-[0.4rem]">
        <span className="w-[5.2rem] font-semibold text-white">{t('Network')}</span>
        <span className="flex h-full flex-nowrap items-center overflow-hidden rounded-[0.35rem] border border-line bg-panel-2/60 max-lg:h-[2.2rem]">
          <span className="px-[0.7rem] text-ink">{vm.ip ?? vm.bridge ?? '—'}</span>
          <span
            className={`flex h-full items-center gap-[0.35rem] px-[0.6rem] ${on ? 'bg-green/10 text-green' : 'bg-white/5 text-ink-2'}`}
          >
            <span
              className={`h-[0.5rem] w-[0.5rem] rounded-full ${on ? 'bg-green' : 'bg-subtle'}`}
            />{' '}
            {on ? t('Online') : t('Offline')}
          </span>
        </span>
        <span className="ml-auto flex h-full flex-nowrap items-center gap-[0.8rem] rounded-[0.35rem] border border-line bg-panel-2/60 px-[0.7rem] text-ink max-lg:h-[2.2rem]">
          <span className="flex items-center gap-[0.2rem]">
            <ArrowDown className="h-[0.8rem] w-[0.8rem] text-brand-2" /> {rate(vm.rxRate)}
          </span>
          <span className="flex items-center gap-[0.2rem]">
            <ArrowUp className="h-[0.8rem] w-[0.8rem] text-brand-2" /> {rate(vm.txRate)}
          </span>
        </span>
      </div>
    </div>
  );
}

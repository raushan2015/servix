// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerDetail } from '@servix/types';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { TimeSeries } from '@/components/charts/time-series';
import { since, size } from '../../docker-format';
import { t } from '@/lib/i18n';

function Field({ label, value, copy }: { label: string; value: React.ReactNode; copy?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      <p className="text-[0.66rem] text-ink-2">{label}</p>
      <p className="flex items-center gap-[0.4rem] truncate text-[0.76rem] text-white">
        <span className="truncate">{value ?? '—'}</span>
        {copy && (
          <button
            type="button"
            aria-label={t('Copy {label}', { label })}
            onClick={() => {
              void navigator.clipboard.writeText(copy);
              setDone(true);
            }}
            className="ml-auto text-ink-2 hover:text-white"
          >
            {done ? <Check className="h-[0.8rem] w-[0.8rem] text-green" /> : <Copy className="h-[0.8rem] w-[0.8rem]" />}
          </button>
        )}
      </p>
    </div>
  );
}

export function InspectorOverview({ c, now }: { c: ContainerDetail; now: number }) {
  const net = c.networks[0];
  const memLimit = c.memLimit ?? 0;
  const memPct = c.memUsed && memLimit ? Math.round((c.memUsed / memLimit) * 100) : 0;
  const times = c.history.map((h) => h.t);
  const cpuMax = Math.max(10, Math.ceil(Math.max(0, ...c.history.map((h) => h.cpu)) / 5) * 5);
  const memMax = Math.max(memLimit ? Math.min(memLimit, Math.max(...c.history.map((h) => h.mem), 1) * 2) : 1, 1);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[0.55rem]">
      <div className="grid grid-cols-2 gap-[0.55rem]">
        <div className="space-y-[0.45rem] rounded-[0.45rem] border border-line bg-panel-2/60 p-[0.6rem]">
          <Field label={t('Container ID')} value={`${c.shortId}…`} copy={c.id} />
          <Field label={t('Created')} value={new Date(c.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} />
          <Field label={t('Uptime')} value={c.state === 'running' ? since(c.startedAt, now) : c.status} />
          <Field label={t('Restart Policy')} value={c.restartPolicy} />
          <Field label={t('Size')} value={c.sizeRw != null ? `${size(c.sizeRw)} (writable)` : '—'} />
        </div>
        <div className="space-y-[0.45rem] rounded-[0.45rem] border border-line bg-panel-2/60 p-[0.6rem]">
          <Field label={t('Ports')} value={c.portMap.length ? c.portMap.map((p) => (p.host ? `${p.host} → ${p.container}` : p.container)).join(', ') : 'None'} />
          <Field label={t('Network')} value={net?.name} />
          <Field label={t('IP Address')} value={net?.ip} />
          <Field label={t('Gateway')} value={net?.gateway} />
          <Field label={t('Mac Address')} value={net?.mac} />
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2 gap-[0.55rem]">
        <div className="flex min-h-0 flex-col rounded-[0.45rem] border border-line bg-panel-2/60 px-[0.6rem] pt-[0.5rem]">
          <p className="text-[0.74rem] text-ink">{t('CPU Usage')}</p>
          <p className="text-[1.15rem] font-semibold text-white">{c.cpuPct ?? 0}%</p>
          <TimeSeries className="mt-[0.4rem] mr-[0.2rem] mb-[1.3rem] ml-[2rem] min-h-[3rem] flex-1" ticks={3} label={t('CPU usage')} times={times} series={[{ key: 'cpu', color: '#2f84fc', values: c.history.map((h) => h.cpu) }]} max={cpuMax} yLabel={(v) => `${Math.round(v)}%`} />
        </div>
        <div className="flex min-h-0 flex-col rounded-[0.45rem] border border-line bg-panel-2/60 px-[0.6rem] pt-[0.5rem]">
          <p className="text-[0.74rem] text-ink">{t('Memory Usage')}</p>
          <p className="text-[0.95rem] font-semibold text-white">
            {size(c.memUsed ?? 0)} <span className="text-[0.74rem] font-normal text-ink-2">/ {memLimit ? size(memLimit, 0) : '—'} ({memPct}%)</span>
          </p>
          <TimeSeries className="mt-[0.4rem] mr-[0.2rem] mb-[1.3rem] ml-[2.6rem] min-h-[3rem] flex-1" ticks={3} label={t('Memory usage')} times={times} series={[{ key: 'mem', color: '#a855f7', values: c.history.map((h) => h.mem) }]} max={memMax} yLabel={(v) => size(v, 0)} />
        </div>
      </div>
    </div>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HealthCheckResult, ServiceDetail } from '@servix/types';
import { HeartPulse, RotateCw, ScrollText } from 'lucide-react';
import { ServiceIcon } from '../service-icon';
import { InspectorConfig } from './inspector-config';
import { InspectorLogs } from './inspector-logs';
import { InspectorMetrics } from './inspector-metrics';
import { InspectorOverview } from './inspector-overview';
import { t as tr, tk } from '@/lib/i18n';

export type InspectorTab = 'overview' | 'metrics' | 'logs' | 'config';
const TABS: [InspectorTab, string][] = [
  ['overview', tk('Overview')],
  ['metrics', tk('Metrics')],
  ['logs', tk('Logs')],
  ['config', tk('Config')],
];

/** Right rail: the selected service. */
export function SystemInspector({
  service,
  now,
  tab,
  onTab,
  onHealthCheck,
  checking,
  check,
  canRestart,
  restarting,
  onRestart,
}: {
  service?: ServiceDetail;
  now: number;
  tab: InspectorTab;
  onTab: (t: InspectorTab) => void;
  onHealthCheck: () => void;
  checking: boolean;
  check?: HealthCheckResult | null;
  /** The owner may restart services that run in their own container. */
  canRestart: boolean;
  restarting: boolean;
  onRestart: () => void;
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.75rem] pb-[0.8rem]">
      <header className="flex items-center justify-between">
        <h2 className="text-[0.95rem] font-semibold text-white">{tr('System Inspector')}</h2>
        <span className="inline-flex h-[1.3rem] items-center gap-[0.35rem] rounded-full border border-green/40 bg-green/10 px-[0.55rem] text-[0.66rem] text-green">
          <span className="h-[0.5rem] w-[0.5rem] rounded-full bg-green" /> {service?.live ? tr('Live') : tr('Registry')}
        </span>
      </header>
      {service && (
        <>
          <div className="mt-[0.75rem] flex items-center gap-[0.9rem]">
            <span className="flex h-[3.2rem] w-[3.2rem] shrink-0 items-center justify-center rounded-[0.5rem] border border-line-strong bg-[#0a2346]">
              <ServiceIcon serviceKey={service.key} size="2rem" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[1.05rem] font-semibold text-white">{service.name}</p>
              <p className="text-[0.74rem] text-ink-2">{service.slug}</p>
            </div>
          </div>
          <div role="tablist" className="mt-[0.7rem] grid grid-cols-4 rounded-[0.4rem] border border-line bg-panel-2/60">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => onTab(id)}
                className={`h-[2rem] rounded-[0.35rem] text-[0.74rem] ${tab === id ? 'border border-brand bg-brand-deep text-white' : 'text-ink hover:bg-white/5'}`}
              >
                {tr(label)}
              </button>
            ))}
          </div>
          <div className="mt-[0.6rem] mb-[0.7rem] min-h-0">
            {tab === 'overview' && <InspectorOverview s={service} now={now} />}
            {tab === 'metrics' && <InspectorMetrics s={service} />}
            {tab === 'logs' && <InspectorLogs s={service} />}
            {tab === 'config' && <InspectorConfig s={service} />}
          </div>
          {check && check.service === service.name && (
            <p role="status" className={`mb-[0.45rem] text-[0.68rem] ${check.ok ? 'text-green' : 'text-amber'}`}>
              {tr('Health check')} {check.ok ? 'passed' : tr('found issues')}: {check.checks.map((c) => `${c.name} ${c.ok ? '✓' : '✗'}`).join(' · ')}
            </p>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_1.25fr] gap-[0.5rem]">
            <button
              type="button"
              disabled={!service.restartable || !canRestart || restarting}
              onClick={onRestart}
              title={!service.restartable ? tr('{name} does not run in its own container', { name: service.name }) : !canRestart ? tr('Only the server owner can restart services') : undefined}
              className="flex h-[2.2rem] items-center justify-center gap-[0.4rem] rounded-[0.4rem] bg-brand-deep text-[0.74rem] text-white disabled:cursor-not-allowed disabled:opacity-70"
            >
              <RotateCw className={`h-[0.9rem] w-[0.9rem] ${restarting ? 'animate-spin' : ''}`} /> {restarting ? tr('Restarting…') : tr('Restart')}
            </button>
            <button type="button" onClick={() => onTab('logs')} className="flex h-[2.2rem] items-center justify-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong text-[0.74rem] text-ink hover:border-brand/60">
              <ScrollText className="h-[0.9rem] w-[0.9rem]" /> {tr('View Logs')}
            </button>
            <button
              type="button"
              onClick={onHealthCheck}
              disabled={checking}
              className="flex h-[2.2rem] items-center justify-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong text-[0.74rem] text-ink hover:border-brand/60 disabled:opacity-60"
            >
              <HeartPulse className="h-[0.9rem] w-[0.9rem]" /> {checking ? tr('Checking…') : tr('Health Check')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

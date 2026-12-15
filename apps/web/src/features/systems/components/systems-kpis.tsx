// Author: RAUSHAN KUMAR CHAUDHARY
import type { SystemsOverview } from '@servix/types';
import { Clock3, Database, ShieldCheck, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';

function Kpi({ icon: Icon, tone, label, value, sub, alert }: { icon: LucideIcon; tone: string; label: string; value: ReactNode; sub: ReactNode; alert?: boolean }) {
  return (
    <div className={`flex h-[5.1rem] items-center gap-[0.7rem] rounded-card border px-[0.75rem] ${alert ? 'border-red/25 bg-[#1d0f1d]' : 'border-line bg-panel'}`}>
      <span className={`flex h-[2.55rem] w-[2.55rem] shrink-0 items-center justify-center rounded-[0.5rem] ${tone}`}>
        <Icon className="h-[1.55rem] w-[1.55rem]" strokeWidth={2} />
      </span>
      <div className="min-w-0 overflow-hidden">
        <p className="text-[0.74rem] whitespace-nowrap text-ink-2">{label}</p>
        <p className="text-[1.3rem] leading-[1.6rem] font-bold text-white">{value}</p>
        <p className="text-[0.68rem] whitespace-nowrap">{sub}</p>
      </div>
    </div>
  );
}

const sep = <span className="mx-[0.25rem] text-ink-2">|</span>;

/** System Health · Services Online · Alerts · Infrastructure Uptime. */
export function SystemsKpis({ data }: { data?: SystemsOverview }) {
  if (!data) return <div className="h-[5.1rem]" />;
  const { health, services, alerts, uptime } = data;
  const notOnline = services.warning + services.offline;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[0.75rem]">
      <Kpi
        icon={ShieldCheck}
        tone="bg-green/12 text-green"
        label={t('System Health')}
        value={`${health.pct}%`}
        sub={health.operational ? <span className="text-green">{t('All systems operational')}</span> : <span className="text-amber">{t('Degraded — see alerts')}</span>}
      />
      <Kpi
        icon={Database}
        tone="bg-brand/15 text-brand-2"
        label={t('Services Online')}
        value={`${services.online} / ${services.total}`}
        sub={
          notOnline ? (
            <span className="text-amber">
              {services.warning ? t('{warning} service{v2} in warning', { warning: services.warning, v2: services.warning > 1 ? 's' : '' }) : ''}
              {services.warning && services.offline ? ', ' : ''}
              {services.offline ? t('{offline} offline', { offline: services.offline }) : ''}
            </span>
          ) : (
            <span className="text-green">{t('All services online')}</span>
          )
        }
      />
      <Kpi
        icon={TriangleAlert}
        tone="bg-red/20 text-red"
        alert={alerts.critical > 0}
        label={t('Alerts')}
        value={alerts.total}
        sub={
          <>
            <span className="text-red">{t('{critical} critical', { critical: alerts.critical })}</span>
            {sep}
            <span className="text-amber">{t('{warning} warning', { warning: alerts.warning })}</span>
          </>
        }
      />
      <Kpi
        icon={Clock3}
        tone="bg-green/12 text-green"
        label={t('Infrastructure Uptime')}
        value={`${uptime.pct}%`}
        sub={<span className="text-ink-2">{uptime.since ? t('Since {v1}', { v1: new Date(uptime.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }) : t('Collecting…')}</span>}
      />
    </div>
  );
}

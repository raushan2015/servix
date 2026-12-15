// Author: RAUSHAN KUMAR CHAUDHARY
import type { JobsOverview } from '@servix/types';
import { CalendarDays, Clock3, FileText, Play, TriangleAlert } from 'lucide-react';
import { StatTile } from '@/features/server/settings/components/stat-tile';
import { relative } from '@/features/server/settings/settings-format';
import { t } from '@/lib/i18n';

/** Totals across the top of Scheduled Jobs. `now` is when the data was read (same on the server and in the browser). */
export function JobStats({ o, now }: { o?: JobsOverview; now: number }) {
  const jobs = o?.jobs ?? [];
  const enabled = jobs.filter((j) => j.enabled).length;
  const runs = (o?.success24h ?? 0) + (o?.failed24h ?? 0);
  const next = jobs.filter((j) => j.enabled && j.nextRun).sort((a, b) => Date.parse(a.nextRun!) - Date.parse(b.nextRun!))[0];
  const max = Math.max(1, ...(o?.daily7d ?? [0]));
  return (
    <div className="grid lg:h-[5.3rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[12.2rem_12.6rem_12.4rem_14.5rem_minmax(0,1fr)] gap-[0.6rem]">
      <StatTile dense icon={CalendarDays} label={t('Total Jobs')} value={o ? jobs.length : '—'} sub={o ? <span className="text-[#4aa8ff]">{t('{enabled} enabled, {v2} disabled', { enabled, v2: jobs.length - enabled })}</span> : ''} />
      <StatTile dense icon={Play} tone="green" label={t('Successful Runs (24h)')} value={o?.success24h ?? '—'} sub={o ? (runs ? t('{v1}% success rate', { v1: ((o.success24h / runs) * 100).toFixed(1) }) : t('No runs yet')) : ''} />
      <StatTile dense icon={TriangleAlert} tone="amber" label={t('Failed Runs (24h)')} value={o?.failed24h ?? '—'} sub={o ? (runs ? t('{v1}% failure rate', { v1: ((o.failed24h / runs) * 100).toFixed(1) }) : t('No runs yet')) : ''} />
      <StatTile dense icon={Clock3} label={t('Next Run')} value={next ? relative(next.nextRun, now) : o ? 'None scheduled' : '—'} sub={next?.name ?? ''} />
      <StatTile
        dense
        icon={FileText}
        label={t('Total Executions (7d)')}
        value={o?.executions7d ?? '—'}
        extra={
          <span className="flex h-[2.6rem] w-[4.4rem] shrink-0 items-end gap-[0.18rem] self-end pb-[0.55rem]" role="img" aria-label={t('Runs per day, last 7 days')}>
            {(o?.daily7d ?? []).map((v, i) => (
              <span key={i} title={t('{v} runs', { v })} className="flex-1 rounded-t-[0.1rem] bg-gradient-to-t from-[#1446c9] to-[#2f84fc]" style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />
            ))}
          </span>
        }
      />
    </div>
  );
}

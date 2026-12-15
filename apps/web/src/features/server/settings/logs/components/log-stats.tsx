// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogStats as Stats } from '@servix/types';
import { CircleX, FileText, Info, Siren, TriangleAlert } from 'lucide-react';
import { StatTile } from '@/features/server/settings/components/stat-tile';
import { LogVolumeCard } from './log-volume-card';
import { t as tr } from '@/lib/i18n';

const pct = (n: number, t: number) => (t ? `${((n / t) * 100).toFixed(1)}%` : '0%');

/** Total and per-level counts over 24 hours, and the hourly volume chart. */
export function LogStats({ s }: { s?: Stats }) {
  const n = (v?: number) => (v == null ? '—' : v.toLocaleString('en-US'));
  const change = s && s.previousTotal ? Math.round(((s.total - s.previousTotal) / s.previousTotal) * 100) : null;
  return (
    <div className="grid lg:h-[6.3rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[11.6rem_9.25rem_9.25rem_9.25rem_9.6rem_minmax(0,1fr)] gap-[0.6rem]">
      <StatTile
        dense
        icon={FileText}
        label={tr('Total Log Entries')}
        className="items-start pt-[0.6rem]"
        value={n(s?.total)}
        sub={
          <>
            <span className="block">{tr('Last 24 hours')}</span>
            {change != null && (
              <span className="block">
                ({change >= 0 ? '+' : ''}
                {change}{tr('% vs yesterday)')}
              </span>
            )}
          </>
        }
      />
      <StatTile dense icon={Info} tone="blue" label={tr('Information')} value={n(s?.levels.info)} sub={s ? pct(s.levels.info, s.total) : ''} />
      <StatTile dense icon={TriangleAlert} tone="amber" label={tr('Warning')} value={n(s?.levels.warning)} sub={s ? pct(s.levels.warning, s.total) : ''} />
      <StatTile dense icon={CircleX} tone="red" label={tr('Error')} value={n(s?.levels.error)} sub={s ? pct(s.levels.error, s.total) : ''} />
      <StatTile dense icon={Siren} tone="red" label={tr('Critical')} value={n(s?.levels.critical)} sub={s ? pct(s.levels.critical, s.total) : ''} />
      <LogVolumeCard hourly={s?.hourly} at={s?.collectedAt} />
    </div>
  );
}

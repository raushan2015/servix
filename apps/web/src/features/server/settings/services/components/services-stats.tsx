// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServicesOverview } from '@servix/types';
import { CirclePlay, CircleStop, Layers, Power, TriangleAlert } from 'lucide-react';
import { StatTile } from '../../components/stat-tile';
import { t } from '@/lib/i18n';

/** Total, Running, Stopped, Enabled at Boot, Failed. */
export function ServicesStats({ o }: { o: ServicesOverview | undefined }) {
  const all = o?.services ?? [];
  const n = (f: (s: (typeof all)[number]) => boolean) => (o ? all.filter(f).length : '—');
  const enabled = all.filter((s) => s.startup === 'enabled').length;
  const disabled = all.filter((s) => s.startup === 'disabled').length;
  return (
    <div className="lg:col-span-2 grid min-w-0 grid-cols-1 lg:grid-cols-[10.3rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.04fr)_minmax(0,1.04fr)] gap-[0.55rem]">
      <StatTile
        icon={Layers}
        label={t('Total Services')}
        value={o ? all.length : '—'}
        sub={
          o && (
            <span className="flex flex-col leading-[1rem]">
              <span className="flex items-center gap-[0.3rem] text-green">
                <span className="h-[0.45rem] w-[0.45rem] rounded-full bg-green" />
                {enabled} {t('enabled')}
              </span>
              <span className="flex items-center gap-[0.3rem]">
                <span className="h-[0.45rem] w-[0.45rem] rounded-full bg-subtle" />
                {disabled} {t('disabled')}
              </span>
            </span>
          )
        }
        dense
      />
      <StatTile icon={CirclePlay} tone="green" label={t('Running Services')} value={n((s) => s.state === 'running')} sub={t('Active and running')} />
      <StatTile icon={CircleStop} tone="red" label={t('Stopped Services')} value={n((s) => s.state === 'stopped')} sub={t('Installed but stopped')} />
      <StatTile icon={Power} label={t('Enabled at Boot')} value={o ? enabled : '—'} sub={t('Start automatically')} />
      <StatTile icon={TriangleAlert} tone="red" label={t('Failed Services')} value={n((s) => s.state === 'failed')} sub={o && !all.some((s) => s.state === 'failed') ? t('None failing') : t('Require attention')} />
    </div>
  );
}

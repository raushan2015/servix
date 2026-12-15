// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostHistory, HostOverview, ProcessCounts } from '@servix/types';
import { Cpu, Database, List, MemoryStick, Waypoints } from 'lucide-react';
import { Sparkline } from '@/features/server/settings/components/sparkline';
import { StatTile } from '@/features/server/settings/components/stat-tile';
import { memSize } from '@/features/server/settings/settings-format';
import { t } from '@/lib/i18n';

const spark = 'absolute right-[0.7rem] bottom-[0.55rem] h-[2.1rem] w-[46%]';

/** CPU, memory, swap and load with last-hour sparklines; process totals. */
export function ProcessStats({ o, h, counts }: { o?: HostOverview; h?: HostHistory; counts?: ProcessCounts }) {
  const pts = h?.points ?? [];
  const m = o?.memory;
  const load = o?.cpu.load;
  return (
    <div className="grid lg:h-[6.3rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[13rem_13.5rem_13.7rem_13.4rem_minmax(0,1fr)] gap-[0.6rem]">
      <StatTile
        icon={Cpu}
        label={t('CPU Usage')}
        className="relative items-start pt-[0.6rem]"
        value={o ? `${Math.round(o.cpu.usagePct)}%` : '—'}
        sub={o ? t('{v1} / {threads} cores', { v1: ((o.cpu.usagePct / 100) * o.cpu.threads).toFixed(1), threads: o.cpu.threads }) : ''}
        extra={<Sparkline values={pts.map((p) => p.cpu)} max={100} className={spark} />}
      />
      <StatTile
        icon={MemoryStick}
        label={t('Memory Usage')}
        className="relative items-start pt-[0.6rem]"
        value={
          m ? (
            <>
              {memSize(m.used)} <span className="text-[0.86rem] font-normal text-ink">/ {memSize(m.total)}</span>
            </>
          ) : (
            '—'
          )
        }
        sub={m ? `${Math.round(m.usedPct)}%` : ''}
        extra={<Sparkline values={pts.map((p) => p.mem)} max={100} color="#a059fb" className={spark} />}
      />
      <StatTile
        icon={Database}
        label={t('Swap Usage')}
        className="relative items-start pt-[0.6rem]"
        value={
          m ? (
            m.swapTotal ? (
              <>
                {memSize(m.swapUsed)} <span className="text-[0.86rem] font-normal text-ink">/ {memSize(m.swapTotal)}</span>
              </>
            ) : (
              'No swap'
            )
          ) : (
            '—'
          )
        }
        sub={m?.swapTotal ? `${Math.round((m.swapUsed / m.swapTotal) * 100)}%` : ''}
        extra={<Sparkline values={pts.map((p) => p.swap ?? 0)} max={100} color="#a78bfa" className={spark} />}
      />
      <StatTile
        icon={Waypoints}
        label={t('Load Average')}
        className="relative items-start pt-[0.6rem]"
        value={
          load ? (
            <>
              {load[0].toFixed(2)} <span className="text-[0.95rem]">{load[1].toFixed(2)}</span> <span className="text-[0.86rem] font-normal">{load[2].toFixed(2)}</span>
            </>
          ) : (
            '—'
          )
        }
        sub="(1m 5m 15m)"
        extra={<Sparkline values={pts.map((p) => p.load ?? 0)} className={spark} />}
      />
      <StatTile
        icon={List}
        label={t('Total Processes')}
        className="items-start pt-[0.6rem]"
        value={counts?.total ?? '—'}
        sub={
          counts ? (
            <>
              <span className="block">{t('{running} running', { running: counts.running })}</span>
              <span className="block">{counts.sleeping + counts.idle} {t('sleeping')}</span>
            </>
          ) : (
            ''
          )
        }
      />
    </div>
  );
}

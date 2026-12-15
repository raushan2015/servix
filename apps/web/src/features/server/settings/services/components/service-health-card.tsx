// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServiceHealth } from '@servix/types';
import { ClipboardList, HeartPulse } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { STATE } from '../services-format';
import { t } from '@/lib/i18n';

const TONE = { green: 'bg-green text-green', red: 'bg-red text-red', blue: 'bg-blue text-blue', gray: 'bg-subtle text-muted', amber: 'bg-amber text-amber', purple: 'bg-purple text-purple' } as const;

/** System Service Health: the services that matter on this server, when installed. */
export function ServiceHealthCard({ health, loaded, onSelect, onAll }: { health: ServiceHealth[]; loaded: boolean; onSelect: (name: string) => void; onAll: () => void }) {
  return (
    <Panel
      icon={HeartPulse}
      title={t('System Service Health')}
      subtitle={t('Monitor critical services status.')}
      compact
      actions={
        <Btn size="sm" onClick={onAll} icon={<ClipboardList className="h-[0.85rem] w-[0.85rem]" />}>
          {t('View All Health Checks')}
        </Btn>
      }
    >
      <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 content-center gap-x-[0.45rem] gap-y-[0.3rem] px-[0.7rem] pb-[0.3rem]">
        {health.slice(0, 8).map((h) => {
          const [label, tone] = STATE[h.state];
          const [dot, text] = TONE[tone].split(' ');
          return (
            <button key={h.name} type="button" onClick={() => onSelect(h.name)} title={t('Show {name}', { name: h.name })} className="flex min-w-0 items-center gap-[0.3rem] text-left text-[0.68rem] hover:brightness-125">
              <span className={`h-[0.5rem] w-[0.5rem] shrink-0 rounded-full ${dot}`} />
              <span className="w-[3.3rem] shrink-0 truncate text-white">{h.label}</span>
              <span className={`truncate ${text}`}>{label}</span>
            </button>
          );
        })}
        {loaded && !health.length && <p className="lg:col-span-4 text-[0.72rem] text-ink-2">{t('None of the usual services (SSH, Docker, cron…) are installed.')}</p>}
      </div>
    </Panel>
  );
}

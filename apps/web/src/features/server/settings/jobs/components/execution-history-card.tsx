// Author: RAUSHAN KUMAR CHAUDHARY
import type { JobRun } from '@servix/types';
import { CalendarDays } from 'lucide-react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { StatusDot } from '@/features/server/settings/components/status-dot';
import { dateTime, duration } from '@/features/server/settings/settings-format';
import { t } from '@/lib/i18n';

export const RUN_TONE = { success: 'green', failed: 'red', running: 'amber' } as const;
export const RUN_LABEL = { get success() { return t('Success'); }, get failed() { return t('Failed'); }, get running() { return t('Running'); } } as const;

/** The last runs of the selected job; View opens a run's output. */
export function ExecutionHistoryCard({ runs, managed, loading, onView, onAll }: { runs: JobRun[]; managed: boolean; loading: boolean; onView: (r: JobRun) => void; onAll: () => void }) {
  return (
    <Panel
      icon={CalendarDays}
      title={t('Execution History')}
      subtitle={t('Recent execution history for this job.')}
      className="min-h-0"
      actions={
        <Btn size="md" disabled={!managed} onClick={onAll}>
          {t('View All Logs')}
        </Btn>
      }
    >
      <div className="mx-[0.6rem] mt-[0.4rem] mb-[0.5rem] flex min-h-0 flex-1 flex-col rounded-[0.35rem] border border-line-soft">
        <div className="grid h-[1.6rem] shrink-0 grid-cols-[minmax(0,1fr)_5.5rem_4.2rem_3.3rem] items-center px-[0.5rem] text-[0.74rem] text-ink">
          <span>{t('Date & Time')}</span>
          <span className="text-center">{t('Status')}</span>
          <span>{t('Duration')}</span>
          <span className="text-center">{t('Output')}</span>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          {!managed && <p className="px-[0.5rem] py-[0.4rem] text-[0.74rem] text-ink-2">{t('Runs are recorded for jobs created here. Duplicate this system job to track it.')}</p>}
          {managed && !loading && !runs.length && <p className="px-[0.5rem] py-[0.4rem] text-[0.74rem] text-ink-2">{t('No runs yet.')}</p>}
          {runs.map((r) => (
            <div key={r.id} className="grid h-[1.62rem] grid-cols-[minmax(0,1fr)_5.5rem_4.2rem_3.3rem] items-center px-[0.5rem] text-[0.74rem]">
              <span className="truncate text-ink">{dateTime(r.startedAt).slice(0, -3)}</span>
              <StatusDot tone={RUN_TONE[r.status]} className="justify-center">
                {RUN_LABEL[r.status]}
              </StatusDot>
              <span className="text-ink">{duration(r.durationSec)}</span>
              <span className="flex justify-center">
                <Btn size="xs" className="!h-[1.4rem]" onClick={() => onView(r)}>
                  {t('View')}
                </Btn>
              </span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { JobRun } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { StatusDot } from '@/features/server/settings/components/status-dot';
import { dateTime, duration } from '@/features/server/settings/settings-format';
import { useJobRuns } from '../../api/queries';
import { RUN_LABEL, RUN_TONE } from '../execution-history-card';
import { t } from '@/lib/i18n';

/** Every recorded run of a job (View All Logs). */
export function JobRunsDialog({ id, name, onView, onClose }: { id: string; name: string; onView: (r: JobRun) => void; onClose: () => void }) {
  const runs = useJobRuns(id, 200);
  return (
    <Dialog title={t('{name} — runs', { name })} subtitle={t('{v1} runs recorded (outputs of the last 50 are kept)', { v1: runs.data?.length ?? '…' })} width="40rem" onClose={onClose}>
      <div className="scrollbar-thin h-[24rem] overflow-y-auto rounded-[0.4rem] border border-line-strong">
        <table className="w-full text-[0.78rem]">
          <thead className="sticky top-0 bg-[#0a1a30] text-left text-ink-2">
            <tr>
              <th className="px-[0.7rem] py-[0.4rem] font-normal">{t('Started')}</th>
              <th className="font-normal">{t('Trigger')}</th>
              <th className="font-normal">{t('Status')}</th>
              <th className="font-normal">{t('Duration')}</th>
              <th>
                <span className="sr-only">{t('Output')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {runs.data?.map((r) => (
              <tr key={r.id} className="border-t border-line-soft">
                <td className="px-[0.7rem] py-[0.3rem] text-ink">{dateTime(r.startedAt)}</td>
                <td className="text-ink-2">{r.trigger === 'manual' ? t('Manual') : t('Schedule')}</td>
                <td>
                  <StatusDot tone={RUN_TONE[r.status]}>
                    {RUN_LABEL[r.status]}
                    {r.status === 'failed' && r.exitCode != null ? ` (${r.exitCode})` : ''}
                  </StatusDot>
                </td>
                <td className="text-ink">{duration(r.durationSec)}</td>
                <td className="pr-[0.5rem] text-right">
                  <Btn size="xs" onClick={() => onView(r)}>
                    {t('Output')}
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SystemCronJob } from '@servix/types';
import { Download, Lock, RefreshCw } from 'lucide-react';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { dateTime } from '@/features/server/settings/settings-format';
import { t } from '@/lib/i18n';

export function SystemJobsTab({
  jobs,
  loading,
  refreshing,
  canEdit,
  onRefresh,
  onImportAsDraft,
}: {
  jobs: SystemCronJob[];
  loading: boolean;
  refreshing: boolean;
  canEdit: boolean;
  onRefresh: () => void;
  onImportAsDraft: (job: SystemCronJob) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[0.65rem]">
      <div className="flex flex-wrap items-center justify-between gap-[0.5rem] rounded-[0.55rem] border border-line bg-panel px-[0.8rem] py-[0.55rem]">
        <div className="flex items-center gap-[0.45rem] text-[0.74rem] text-muted">
          <Lock className="h-[0.88rem] w-[0.88rem] text-amber" />
          <span>
            {t('External Linux cron entries discovered on this host are shown read-only. Servix never modifies unmanaged system crontabs — import a copy as a disabled draft if you want to manage it here.')}
          </span>
        </div>
        <Btn
          variant="outline"
          size="xs"
          icon={<RefreshCw className={`h-[0.78rem] w-[0.78rem] ${refreshing ? 'animate-spin' : ''}`} />}
          onClick={onRefresh}
        >
          {t('Refresh')}
        </Btn>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-[0.55rem] border border-line bg-panel">
        <table className="w-full border-collapse text-left text-[0.74rem]">
          <thead className="sticky top-0 border-b border-line bg-panel-2 text-[0.68rem] uppercase text-muted">
            <tr>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Name')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Source')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('User')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Schedule')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Command')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Next Run')}</th>
              <th className="px-[0.75rem] py-[0.5rem] text-right">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-[0.75rem] py-[2rem] text-center text-muted">
                  {loading ? t('Scanning system crontabs...') : t('No unmanaged system cron jobs were detected on this host.')}
                </td>
              </tr>
            ) : (
              jobs.map((j) => (
                <tr key={j.id} className="hover:bg-panel-2/60">
                  <td className="px-[0.75rem] py-[0.5rem] font-medium text-white">{j.name}</td>
                  <td className="px-[0.75rem] py-[0.5rem] font-mono text-[0.7rem] text-muted">{j.source}</td>
                  <td className="px-[0.75rem] py-[0.5rem]">
                    <Badge tone={j.user === 'root' ? 'amber' : 'gray'}>{j.user}</Badge>
                  </td>
                  <td className="px-[0.75rem] py-[0.5rem] font-mono text-brand-2">{j.schedule}</td>
                  <td className="max-w-[22rem] truncate px-[0.75rem] py-[0.5rem] font-mono text-[0.7rem] text-ink-2" title={j.command}>
                    {j.command}
                  </td>
                  <td className="px-[0.75rem] py-[0.5rem] text-muted">{j.nextRun ? dateTime(j.nextRun) : '—'}</td>
                  <td className="px-[0.75rem] py-[0.5rem] text-right">
                    {canEdit && (
                      <Btn
                        variant="outline"
                        size="xs"
                        icon={<Download className="h-[0.75rem] w-[0.75rem]" />}
                        onClick={() => onImportAsDraft(j)}
                      >
                        {t('Import as Draft')}
                      </Btn>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

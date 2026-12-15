// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { CalendarClock, Play } from 'lucide-react';
import Link from 'next/link';
import { useJobsOverview } from '@/features/server/settings/jobs/api/queries';
import { relative } from '@/features/server/settings/settings-format';
import { t } from '@/lib/i18n';

/** The host's real cron jobs — every scheduled command on this server (the same list as Settings › Scheduled Jobs). */
export function ScheduledCommandsTab({ onRun }: { onRun: (command: string) => void }) {
  const overview = useJobsOverview();
  const jobs = overview.data?.jobs ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-line bg-panel/40 p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <CalendarClock className="h-4 w-4 text-brand" />
        <h3 className="text-sm font-medium text-white">{t('Scheduled Commands')}</h3>
        <span className="text-xs text-ink-2">{t('— the real cron jobs on this server')}</span>
        <Link href="/server/settings/scheduled-jobs" className="ml-auto text-xs text-brand-2 hover:underline">
          {t('Manage in Scheduled Jobs')}
        </Link>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-line">
        <table className="w-full min-w-[40rem] text-left text-xs">
          <thead className="sticky top-0 bg-panel text-ink-2">
            <tr>
              <th className="px-3 py-2 font-medium">{t('Name')}</th>
              <th className="px-3 py-2 font-medium">{t('Schedule')}</th>
              <th className="px-3 py-2 font-medium">{t('Command')}</th>
              <th className="px-3 py-2 font-medium">{t('Next Run')}</th>
              <th className="px-3 py-2 text-right font-medium">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {!jobs.length && (
              <tr>
                <td colSpan={5} className="py-4 text-center text-ink-2">
                  {overview.isError ? t('The scheduled jobs could not be read.') : overview.isPending ? t('Loading…') : t('No scheduled jobs on this server.')}
                </td>
              </tr>
            )}
            {jobs.map((j) => (
              <tr key={j.id} className={`hover:bg-white/5 ${j.enabled ? '' : 'opacity-60'}`}>
                <td className="max-w-[12rem] px-3 py-2">
                  <span className="block truncate text-white" title={j.name}>
                    {j.name}
                  </span>
                  <span className="block truncate text-[0.66rem] text-ink-3">
                    {j.source} · {j.user}
                    {!j.enabled && ` · ${t('off')}`}
                  </span>
                </td>
                <td className="px-3 py-2 font-mono text-ink-2">{j.schedule}</td>
                <td className="max-w-[24rem] truncate px-3 py-2 font-mono text-white" title={j.command}>
                  {j.command}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-ink-2">{j.enabled && j.nextRun ? relative(j.nextRun) : j.schedule === '@reboot' ? t('At startup') : '—'}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    aria-label={t('Run now')}
                    title={t('Run this command once in the terminal')}
                    onClick={() => onRun(j.command)}
                    className="rounded border border-line bg-brand/10 p-1 text-brand hover:bg-brand/20"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

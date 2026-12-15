// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { FileText, Search, Calendar, RefreshCcw } from 'lucide-react';
import { useState } from 'react';
import { Panel } from '../../components/panel';
import { TextInput, SelectInput } from '@/components/form/fields';
import { Btn } from '../../components/btn';
import { useTimeOverview } from '../api/use-time-overview';
import type { TimeSyncLog } from '@servix/types';
import { t } from '@/lib/i18n';

export function SynchronizationLogs({ logs }: { logs: TimeSyncLog[] }) {
  const [q, setQ] = useState('');
  const [level, setLevel] = useState('All Levels');
  const { refetch, isFetching } = useTimeOverview();

  const rows = logs.filter((l) => (level === 'All Levels' || l.level === level) && (!q || l.message.toLowerCase().includes(q.toLowerCase())));

  return (
    <Panel
      icon={FileText}
      title={t('Synchronization Logs')}
      subtitle={t('View time sync logs and events.')}
    >
      <div className="flex flex-col p-[0.8rem] gap-[0.8rem]">
        {/* Controls */}
        <div className="flex items-center gap-[0.6rem]">
          <div className="relative flex-1">
            <Search className="absolute left-[0.6rem] top-1/2 h-[0.9rem] w-[0.9rem] -translate-y-1/2 text-ink-2" />
            <TextInput
              placeholder={t('Search logs (e.g. sync, ntp, time...)')}
              className="pl-[1.9rem]"
              value={q}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQ(e.target.value)}
            />
          </div>
          <SelectInput className="w-[8rem]" value={level} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setLevel(e.target.value)}>
            <option value="All Levels">{t('All Levels')}</option>
            <option value="INFO">{t('INFO')}</option>
            <option value="WARN">{t('WARN')}</option>
            <option value="ERROR">{t('ERROR')}</option>
          </SelectInput>
          <div className="relative">
            <SelectInput className="w-[10rem] pl-[1.9rem]" defaultValue="Most recent" disabled>
              <option value="Most recent">{t('Most recent')}</option>
            </SelectInput>
            <Calendar className="pointer-events-none absolute left-[0.6rem] top-1/2 h-[0.9rem] w-[0.9rem] -translate-y-1/2 text-ink-2" />
          </div>
          <Btn variant="primary" icon={<RefreshCcw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />} onClick={() => void refetch()}>
            {t('Refresh')}
          </Btn>
        </div>

        {/* Logs Table — fixed height, the list itself scrolls */}
        <div className="mt-2 max-h-[13.5rem] overflow-y-auto rounded-[0.4rem] border border-line bg-field">
          <table className="w-full text-left text-[0.75rem]">
            <thead className="sticky top-0 border-b border-line-soft bg-panel">
              <tr>
                <th className="px-3 py-2 font-medium text-ink">{t('Time')}</th>
                <th className="px-3 py-2 font-medium text-ink">{t('Level')}</th>
                <th className="px-3 py-2 font-medium text-ink">{t('Message')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft font-mono">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-4 text-center text-ink-2">{t('No logs found')}</td>
                </tr>
              ) : (
                rows.map((log, i) => (
                  <tr key={i} className="hover:bg-white/5">
                    <td className="px-3 py-2 whitespace-nowrap text-ink-2">{log.time}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={log.level === 'INFO' ? 'text-green' : log.level === 'WARN' ? 'text-amber' : 'text-red'}>
                        {log.level}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-ink">{log.message}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Panel>
  );
}

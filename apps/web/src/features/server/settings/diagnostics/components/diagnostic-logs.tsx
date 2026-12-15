// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { FileText, RefreshCcw, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { DiagnosticsOverview } from '@servix/types';
import { Button } from '@servix/ui';
import { t } from '@/lib/i18n';

/** The newest warnings and errors from the system log, filterable; the full log lives on the Logs page. */
export function DiagnosticLogs({ logs, refreshing, onRefresh }: { logs: DiagnosticsOverview['logs']; refreshing: boolean; onRefresh: () => void }) {
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<'ALL' | 'WARN' | 'ERROR'>('ALL');
  const needle = q.trim().toLowerCase();
  const shown = logs.filter((l) => (level === 'ALL' || l.level === level) && (!needle || `${l.component} ${l.message}`.toLowerCase().includes(needle)));
  return (
    <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-4">
        <div className="bg-blue-600/20 p-1.5 rounded-md text-blue-500">
          <FileText className="w-4 h-4" />
        </div>
        <h3 className="text-sm font-medium">{t('Diagnostic Logs')}</h3>
      </div>

      <div className="flex items-center gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input 
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('Search logs (e.g. diagnostic, error, test...)')} 
            className="pl-8 h-8 text-xs bg-black/20 border border-white/5 w-full rounded-md outline-none focus:border-blue-500/50 transition-colors"
          />
        </div>
        
        <select aria-label={t('Level')} value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="h-8 rounded-md border border-white/5 bg-black/20 px-2 text-xs text-ink-2 outline-none">
          <option value="ALL">{t('All Levels')}</option>
          <option value="WARN">{t('Warnings')}</option>
          <option value="ERROR">{t('Errors')}</option>
        </select>

        <Link href="/server/settings/logs" className="flex h-8 items-center rounded-md border border-white/5 bg-black/20 px-2.5 text-xs text-ink-2 transition-colors hover:bg-white/10 hover:text-white">
          {t('Full Logs')}
        </Link>

        <Button variant="primary" className="h-8 px-2.5 text-xs" onClick={onRefresh} disabled={refreshing}>
          <RefreshCcw className={`mr-1 h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} /> {t('Refresh')}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/5">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-black/20 text-ink-3 text-xs border-b border-white/5">
            <tr>
              <th className="font-medium px-4 py-2">{t('Time')}</th>
              <th className="font-medium px-4 py-2">{t('Level')}</th>
              <th className="font-medium px-4 py-2">{t('Component')}</th>
              <th className="font-medium px-4 py-2">{t('Message')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {shown.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-4 text-center font-sans text-xs text-ink-3">
                  {logs.length ? t('No log line matches.') : t('No warnings or errors in the system log.')}
                </td>
              </tr>
            )}
            {shown.map((log) => (
              <tr key={log.id} className="hover:bg-white/5 transition-colors text-xs font-mono">
                <td className="px-4 py-2 text-ink-2">{log.time}</td>
                <td className="px-4 py-2">
                  <span className={`${
                    log.level === 'INFO' ? 'text-emerald-500' :
                    log.level === 'WARN' ? 'text-amber-500' : 'text-red-500'
                  }`}>
                    {log.level}
                  </span>
                </td>
                <td className="px-4 py-2 text-ink-2">{log.component}</td>
                <td className="px-4 py-2 text-white">{log.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

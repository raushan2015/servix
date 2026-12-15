// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { History, Play, Trash2 } from 'lucide-react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { t } from '@/lib/i18n';

type Entry = { at: string; command: string; cwd: string };

/** Every command run through this page's shell, recorded on the host. */
export function CommandHistoryTab({ onRun }: { onRun: (command: string) => void }) {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const key = qk.scoped(activeId, ['server', 'terminal', 'history']);
  const { data: history } = useQuery({
    queryKey: key,
    queryFn: () => serverAwareApi<Entry[]>(activeId, '/server/terminal/history'),
    refetchInterval: 15_000,
  });

  const clear = async () => {
    // The log lives on the host; clearing means clearing the agent's record.
    await serverAwareApi(activeId, '/server/terminal/history', { method: 'DELETE' }).catch(() => undefined);
    void qc.invalidateQueries({ queryKey: key });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-line bg-panel/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-brand" />
          <h3 className="text-sm font-medium text-white">{t('Command History')}</h3>
        </div>
        <button
          onClick={() => void qc.invalidateQueries({ queryKey: key })}
          className="rounded border border-line bg-white/5 px-2 py-1 text-xs text-ink-2 hover:bg-white/10"
        >
          {t('Refresh')}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-line">
        {(history ?? []).length === 0 ? (
          <p className="p-4 text-center text-sm text-ink-2">{t('No commands yet — run something in the terminal and it will appear here.')}</p>
        ) : (
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-line-soft">
              {(history ?? []).map((h, i) => (
                <tr key={i} className="hover:bg-white/5">
                  <td className="whitespace-nowrap px-3 py-2 text-ink-2">{h.at ? new Date(h.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }) : '—'}</td>
                  <td className="max-w-[36rem] truncate px-3 py-2 font-mono text-white" title={`${h.cwd} $ ${h.command}`}>
                    {h.command}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      aria-label={t('Run again')}
                      onClick={() => onRun(h.command)}
                      className="rounded border border-line bg-brand/10 p-1 text-brand hover:bg-brand/20"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-2 text-[0.65rem] text-ink-3">{t("History is the record kept by this page's shell (server-side, newest first).")}</p>
      <button onClick={() => void clear()} className="sr-only">{t('Clear history')}</button>
    </div>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { useServerApi } from '@/lib/use-server-api';
import { t } from '@/lib/i18n';

type Backup = { path: string; at: string; sizeBytes: number };

/**
 * The agent's pre-edit copies (<file>.servix-bak): every time a file was
 * saved from this page, the previous version landed here. Restore is real.
 */
export function HistoryTab({ onOpen }: { onOpen: (path: string) => void }) {
  const { activeId, api: serverApi } = useServerApi();
  const [backups, setBackups] = useState<Backup[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    void serverApi<Backup[]>('/server/config-files/backups')
      .then(setBackups)
      .catch((e: Error) => {
        setBackups([]);
        setError(e.message || t('Could not read the backup list'));
      });
  };

  useEffect(load, [activeId]);

  const restore = async (path: string) => {
    setBusy(path);
    setError('');
    try {
      await serverApi('/server/config-files/restore', {
        method: 'POST',
        body: JSON.stringify({ path }),
        requiresStepUp: true,
        targetResource: path,
        remoteActionLabel: `Restore config backup ${path}`,
      });
      onOpen(path);
    } catch (e) {
      if ((e as Error).message !== 'Cancelled') setError((e as Error).message || t('Restore failed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-line bg-panel/40 p-4">
      <div className="mb-3 flex items-center gap-2">
        <History className="h-4 w-4 text-brand" />
        <h3 className="text-sm font-medium text-white">{t('File History')}</h3>
        <span className="text-xs text-ink-2">{t('— saved before every change made from this page')}</span>
        <button onClick={load} className="ml-auto rounded border border-line bg-white/5 px-2 py-1 text-xs text-ink-2 hover:bg-white/10">
          {t('Refresh')}
        </button>
      </div>
      {error && <p className="mb-2 rounded border border-red/30 bg-red/10 p-2 text-xs text-red">{error}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-line">
        {backups === null ? (
          <p className="p-4 text-center text-sm text-ink-2">{t('Loading…')}</p>
        ) : backups.length === 0 ? (
          <p className="p-4 text-center text-sm text-ink-2">{t('No edits have been made from this page yet — each save keeps a copy of the previous version.')}</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-panel text-ink-2">
              <tr>
                <th className="px-3 py-2 font-medium">{t('File')}</th>
                <th className="px-3 py-2 font-medium">{t('Backup taken')}</th>
                <th className="px-3 py-2 font-medium">{t('Size')}</th>
                <th className="px-3 py-2 text-right font-medium">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {backups.map((b) => (
                <tr key={b.path} className="hover:bg-white/5">
                  <td className="px-3 py-2 font-mono text-white">{b.path}</td>
                  <td className="px-3 py-2 text-ink-2">{b.at ? new Date(b.at).toLocaleString('en-US') : '—'}</td>
                  <td className="px-3 py-2 text-ink-2">{b.sizeBytes} B</td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => onOpen(b.path)} className="rounded border border-line bg-white/5 px-2 py-1 text-xs text-ink-2 hover:bg-white/10">
                        {t('Open current')}
                      </button>
                      <button
                        disabled={busy === b.path}
                        onClick={() => void restore(b.path)}
                        className="flex items-center gap-1 rounded border border-brand/40 bg-brand/10 px-2 py-1 text-xs text-brand hover:bg-brand/20 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" /> {busy === b.path ? t('Restoring…') : t('Restore backup')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

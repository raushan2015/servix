// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Terminal } from 'lucide-react';
import type { EnvironmentSettings } from '@servix/types';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { t } from '@/lib/i18n';

/** The host's real environment variables (owner-gated on the API). */
export function EnvironmentTab() {
  const { activeId } = useActiveServer();
  const [q, setQ] = useState('');
  const { data, error } = useQuery({
    queryKey: qk.scoped(activeId, ['server', 'system', 'environment']),
    queryFn: () => serverAwareApi<EnvironmentSettings>(activeId, '/server/system/environment'),
    retry: false,
  });

  // What a root login shell sees; values that look like secrets arrive masked.
  const needle = q.toLowerCase();
  const vars = (data?.login ?? []).filter((v) => !q || v.key.toLowerCase().includes(needle) || (!v.masked && v.value.toLowerCase().includes(needle)));

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-line bg-panel/40 p-4">
      <div className="mb-3 flex items-center gap-2">
        <Terminal className="h-4 w-4 text-brand" />
        <h3 className="text-sm font-medium text-white">{t('Environment')}</h3>
        <div className="relative ml-auto w-[16rem] max-lg:max-w-full">
          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Filter variables…')} className="h-[2rem] w-full rounded border border-line bg-panel-2 pl-7 pr-2 text-xs text-white" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-line bg-black/20">
        {error ? (
          <p className="p-4 text-center text-sm text-ink-2">{(error as Error).message || t('Only the server owner can view environment variables.')}</p>
        ) : vars.length === 0 ? (
          <p className="p-4 text-center text-sm text-ink-2">{data ? t('No variables match.') : t('Loading…')}</p>
        ) : (
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-line-soft">
              {vars.map((v) => (
                <tr key={v.key} className="hover:bg-white/5">
                  <td className="w-[16rem] max-lg:max-w-full px-3 py-2 font-mono text-brand-2">{v.key}</td>
                  <td className="max-w-[40rem] truncate px-3 py-2 font-mono text-white" title={v.masked ? t('Hidden') : v.value}>
                    {v.masked ? '••••••••' : v.value}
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

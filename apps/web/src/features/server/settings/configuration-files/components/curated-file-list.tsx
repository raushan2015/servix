// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { useServerApi } from '@/lib/use-server-api';
import { t } from '@/lib/i18n';

export interface CandidateFile {
  path: string;
  note: string;
}

/** A curated list of /etc paths, filtered to the files that really exist on this host. */
export function useExisting(candidates: CandidateFile[]) {
  const { activeId, api: serverApi } = useServerApi();
  const key = candidates.map((c) => c.path).join('|');
  const [known, setKnown] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void (async () => {
      const out: Record<string, boolean> = {};
      await Promise.all(
        candidates.map(async (c) => {
          try {
            const f = await serverApi<{ exists: boolean }>(`/server/config-files?path=${encodeURIComponent(c.path)}`);
            out[c.path] = f.exists;
          } catch {
            out[c.path] = false;
          }
        }),
      );
      if (alive) {
        setKnown(out);
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, activeId]);

  return { known, loading };
}

/** One row per existing config file; click opens it in the editor. */
export function CuratedFileList({ candidates, title, hint, onSelect }: { candidates: CandidateFile[]; title: string; hint?: string; onSelect: (path: string) => void }) {
  const { known, loading } = useExisting(candidates);
  const present = candidates.filter((c) => known[c.path]);

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-line bg-panel/40 p-4">
      <div className="mb-3 flex items-center gap-2">
        <FileText className="h-4 w-4 text-brand" />
        <h3 className="text-sm font-medium text-white">{title}</h3>
        {hint && <span className="text-xs text-ink-2">— {hint}</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading && <p className="p-4 text-center text-sm text-ink-2">{t('Checking which files exist…')}</p>}
        {!loading && present.length === 0 && <p className="p-4 text-center text-sm text-ink-2">{t('None of these configuration files exist on this server.')}</p>}
        <div className="space-y-1">
          {present.map((c) => (
            <button
              key={c.path}
              onClick={() => onSelect(c.path)}
              className="flex w-full items-center gap-3 rounded-lg border border-line bg-panel px-3 py-2 text-left hover:border-brand/40 hover:bg-white/5"
            >
              <FileText className="h-4 w-4 shrink-0 text-ink-2" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-xs text-white">{c.path}</div>
                <div className="truncate text-[0.7rem] text-ink-2">{c.note}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

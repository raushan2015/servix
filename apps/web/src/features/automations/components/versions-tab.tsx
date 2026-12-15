// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationVersion } from '@servix/types';
import { GitCompare, History, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { dateTime } from '@/features/server/settings/settings-format';
import { t } from '@/lib/i18n';

function diffLines(older: string, newer: string): { kind: 'same' | 'add' | 'del'; text: string }[] {
  const a = older.split('\n');
  const b = newer.split('\n');
  const out: { kind: 'same' | 'add' | 'del'; text: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i]! });
      i++;
      j++;
    } else if (j < b.length && (i >= a.length || !a.slice(i, i + 4).includes(b[j]!))) {
      out.push({ kind: 'add', text: b[j]! });
      j++;
    } else {
      out.push({ kind: 'del', text: a[i]! });
      i++;
    }
  }
  return out;
}

export function VersionsTab({
  versions,
  currentSource,
  currentVersionId,
  canEdit,
  canReadSource,
  restoring,
  onRestore,
}: {
  versions: AutomationVersion[];
  currentSource: string;
  currentVersionId: string | null;
  canEdit: boolean;
  canReadSource: boolean;
  restoring: boolean;
  onRestore: (versionId: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(versions[0]?.id ?? null);
  const selected = versions.find((v) => v.id === selectedId) ?? versions[0] ?? null;

  const diff = useMemo(() => {
    if (!selected?.source || !canReadSource) return [];
    return diffLines(selected.source, currentSource);
  }, [selected, currentSource, canReadSource]);

  if (versions.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-[2rem] text-center text-[0.78rem] text-muted">
        <History className="mb-[0.5rem] h-[1.5rem] w-[1.5rem] text-subtle" />
        <p>{t('No published versions yet. Publish this draft to create v1.')}</p>
      </div>
    );
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-[0.7rem] overflow-hidden p-[0.8rem] lg:grid-cols-[17rem_minmax(0,1fr)]">
      {/* Version list */}
      <div className="min-h-0 space-y-[0.35rem] overflow-y-auto rounded-[0.5rem] border border-line bg-panel-2/60 p-[0.55rem]">
        {versions.map((v) => {
          const active = selected?.id === v.id;
          const isCurrent = v.id === currentVersionId;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedId(v.id)}
              className={`w-full rounded-[0.42rem] border p-[0.55rem] text-left transition-colors ${
                active ? 'border-purple bg-purple/15' : 'border-line-soft bg-panel hover:border-line-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-[0.35rem]">
                <span className="font-mono text-[0.76rem] font-semibold text-white">v{v.version}</span>
                {isCurrent && <Badge tone="green">{t('Active')}</Badge>}
              </div>
              <p className="mt-[0.15rem] truncate text-[0.68rem] text-muted">
                {v.authoredByName ?? t('System')} · {dateTime(v.publishedAt)}
              </p>
              <p className="mt-[0.1rem] truncate font-mono text-[0.62rem] text-subtle">
                {v.sourceHash.slice(0, 12)} {v.note ? `· ${v.note}` : ''}
              </p>
            </button>
          );
        })}
      </div>

      {/* Diff viewer */}
      <div className="flex min-h-0 flex-col overflow-hidden rounded-[0.5rem] border border-line bg-[#020b18]">
        {selected && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-[0.5rem] border-b border-line bg-panel-2 px-[0.75rem] py-[0.5rem]">
              <div className="flex items-center gap-[0.45rem] text-[0.74rem]">
                <GitCompare className="h-[0.9rem] w-[0.9rem] text-purple" />
                <span className="font-semibold text-white">
                  {t('Comparing v{v} → Current editor', { v: selected.version })}
                </span>
                <span className="font-mono text-[0.68rem] text-subtle">{selected.id}</span>
              </div>
              {canEdit && (
                <Btn
                  variant="outline"
                  size="xs"
                  disabled={restoring}
                  icon={<RotateCcw className="h-[0.75rem] w-[0.75rem]" />}
                  onClick={() => onRestore(selected.id)}
                >
                  {restoring ? t('Restoring...') : t('Restore as Draft')}
                </Btn>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-[0.6rem] font-mono text-[0.72rem] leading-[1.55]">
              {!canReadSource ? (
                <p className="text-muted">{t('Viewing source diffs requires automation:read_logs.')}</p>
              ) : (
                diff.map((line, i) => (
                  <div
                    key={i}
                    className={`whitespace-pre-wrap px-[0.45rem] ${
                      line.kind === 'add'
                        ? 'bg-green/12 text-green'
                        : line.kind === 'del'
                          ? 'bg-red/12 text-red'
                          : 'text-ink-2'
                    }`}
                  >
                    <span className="mr-[0.6rem] inline-block w-[0.8rem] select-none opacity-60">
                      {line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}
                    </span>
                    {line.text || ' '}
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

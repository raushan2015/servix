// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FileVersion } from '@servix/types';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useRestoreVersion } from '../../api/actions/use-restore-version';
import { bytes, modified } from '../../files-format';
import { t } from '@/lib/i18n';

/** Copies kept before each overwrite or delete (last 10). */
export function VersionsList({ path, versions }: { path: string; versions: FileVersion[] }) {
  const restore = useRestoreVersion();
  const [confirming, setConfirming] = useState<FileVersion | null>(null);
  if (!versions.length) return <p className="text-[0.76rem] text-ink-2">{t('No earlier versions. A copy is kept each time the file is saved, replaced or deleted here.')}</p>;
  return (
    <>
      <ul className="space-y-[0.35rem]">
        {versions.map((v) => (
          <li key={v.id} className="flex items-center gap-[0.5rem] rounded-[0.35rem] border border-line bg-panel-2/60 px-[0.5rem] py-[0.35rem] text-[0.72rem]">
            <span className="min-w-0 flex-1">
              <span className="block text-ink">{modified(v.at)}</span>
              <span className="block text-ink-2">
                {t('{v1} · before {reason}', { v1: bytes(v.size), reason: v.reason })}
              </span>
            </span>
            <button
              type="button"
              disabled={restore.isPending}
              onClick={() => setConfirming(v)}
              className="flex items-center gap-[0.25rem] rounded-[0.3rem] border border-line-strong px-[0.45rem] py-[0.2rem] text-ink hover:border-brand/60"
            >
              <RotateCcw className="h-[0.75rem] w-[0.75rem]" /> {t('Restore')}
            </button>
          </li>
        ))}
      </ul>
      {confirming && (
        <ConfirmDialog
          title={t('Restore')}
          body={t('Restore this version? The current content is kept as a version too.')}
          confirm={t('Restore')}
          onConfirm={() => restore.mutateAsync({ path, version: confirming.id })}
          onClose={() => setConfirming(null)}
        />
      )}
    </>
  );
}

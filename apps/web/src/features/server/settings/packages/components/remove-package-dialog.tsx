// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useEffect, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { usePreviewRemove } from '../api/actions/use-preview-remove';
import { t } from '@/lib/i18n';

/** Shows what the package manager would remove (dependents included) before anything is touched. */
export function RemovePackageDialog({ name, onRemove, onClose }: { name: string; onRemove: (purge: boolean) => void; onClose: () => void }) {
  const [purge, setPurge] = useState(false);
  const preview = usePreviewRemove();
  const { mutate } = preview;
  useEffect(() => mutate({ names: [name], purge }), [mutate, name, purge]);
  const removes = preview.data?.removes ?? [];

  return (
    <Dialog
      title={t('Remove {name}', { name })}
      subtitle={t('Simulated first: this is what the package manager would remove.')}
      width="38rem"
      onClose={onClose}
      footer={
        <>
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn size="md" variant="danger" disabled={preview.isPending || !!preview.error} onClick={() => onRemove(purge)}>
            {t('Remove')} {removes.length > 1 ? t('{length} packages', { length: removes.length }) : 'package'}
          </Btn>
        </>
      }
    >
      {preview.isPending && <p className="text-[0.82rem] text-ink-2">{t('Simulating…')}</p>}
      {preview.error && <p className="text-[0.82rem] text-red">{preview.error.message}</p>}
      {preview.data && (
        <>
          <p className="text-[0.82rem] text-ink">
            {removes.length > 1 ? t('{length} packages would be removed, because others depend on {name}:', { length: removes.length, name }) : t('Only this package would be removed:')}
          </p>
          <div className="mt-[0.5rem] flex max-h-[9rem] flex-wrap gap-[0.3rem] overflow-y-auto">
            {removes.map((r) => (
              <span key={r} className={`rounded-[0.3rem] border px-[0.4rem] py-[0.1rem] font-mono text-[0.7rem] ${r === name ? 'border-red/50 text-red' : 'border-line-strong text-ink'}`}>
                {r}
              </span>
            ))}
          </div>
        </>
      )}
      <label className="mt-[0.9rem] flex items-center gap-[0.5rem] text-[0.8rem] text-ink">
        <input type="checkbox" checked={purge} onChange={(e) => setPurge(e.target.checked)} />
        {t('Also delete its configuration files (purge)')}
      </label>
    </Dialog>
  );
}

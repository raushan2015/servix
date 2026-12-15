// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { useState, type ReactNode } from 'react';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';

/** Destructive confirmation with an optional checkbox (e.g. "also remove volumes"). */
export function ConfirmDialog({
  title,
  body,
  confirm,
  option,
  onConfirm,
  onClose,
}: {
  title: string;
  body: ReactNode;
  confirm: string;
  option?: string;
  onConfirm: (option: boolean) => Promise<unknown>;
  onClose: () => void;
}) {
  const [opt, setOpt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Dialog
      title={title}
      width="30rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(undefined);
              try {
                await onConfirm(opt);
                onClose();
              } catch (e) {
                if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
            className="h-[2.3rem] rounded-[0.45rem] bg-red px-[1.2rem] text-[0.85rem] font-medium text-white hover:brightness-110 disabled:opacity-60"
          >
            {busy ? t('Working…') : confirm}
          </button>
        </>
      }
    >
      <div className="text-[0.86rem] text-ink-2">{body}</div>
      {option && (
        <label className="mt-[0.8rem] flex items-center gap-[0.5rem] text-[0.84rem] text-ink">
          <input type="checkbox" checked={opt} onChange={(e) => setOpt(e.target.checked)} /> {option}
        </label>
      )}
      {error && <p className="mt-[0.7rem] text-[0.8rem] text-red">{error}</p>}
    </Dialog>
  );
}

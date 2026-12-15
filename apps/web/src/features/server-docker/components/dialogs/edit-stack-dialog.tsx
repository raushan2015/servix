// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { CircleCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { TextArea } from '@/components/form/fields';
import { useUpdateStack } from '../../api/actions/use-update-stack';
import { useStackFile } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Edit a stack's compose file and apply it (docker compose up -d). */
export function EditStackDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const file = useStackFile(name);
  const update = useUpdateStack();
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const [output, setOutput] = useState<string>();
  const content = draft ?? file.data?.content ?? '';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    setOutput(undefined);
    try {
      setOutput((await update.mutateAsync({ name, content })).output || 'Applied.');
    } catch (err) {
      if (err instanceof Error && err.message !== 'Cancelled') setError(err.message);
    }
  }

  return (
    <Dialog
      title={t('Edit stack {name}', { name })}
      subtitle={file.data ? t('{path} — saving runs docker compose up -d; only services that changed are recreated.', { path: file.data.path }) : t('Loading the compose file…')}
      width="46rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {output ? t('Done') : t('Cancel')}
          </Button>
          <Button type="submit" form="edit-stack" variant="solid" disabled={update.isPending || !file.data || content === file.data.content} className="h-[2.3rem] px-[1.2rem]">
            {update.isPending ? t('Applying… (pulling images)') : t('Save & apply')}
          </Button>
        </>
      }
    >
      <form id="edit-stack" onSubmit={onSubmit}>
        {file.error ? (
          <p className="text-[0.84rem] text-red">{file.error.message}</p>
        ) : (
          <TextArea aria-label={t('Compose file')} rows={18} value={content} disabled={!file.data} onChange={(e) => setDraft(e.target.value)} className="min-h-[20rem] font-mono text-[0.76rem]" spellCheck={false} autoCapitalize="none" autoCorrect="off" />
        )}
        {output && (
          <>
            <p className="mt-[0.7rem] flex items-center gap-[0.4rem] text-[0.82rem] text-green">
              <CircleCheck className="h-[0.9rem] w-[0.9rem]" /> {t('Saved and applied.')}
            </p>
            <pre className="scrollbar-thin mt-[0.4rem] max-h-[8rem] overflow-auto rounded-[0.4rem] bg-[#020b18] p-[0.5rem] text-[0.66rem] text-ink-2">{output}</pre>
          </>
        )}
        {error && <pre className="mt-[0.7rem] max-h-[10rem] overflow-auto text-[0.76rem] whitespace-pre-wrap text-red">{error}</pre>}
      </form>
    </Dialog>
  );
}

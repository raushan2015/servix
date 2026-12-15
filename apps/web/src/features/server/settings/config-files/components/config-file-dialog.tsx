// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { RotateCcw, Save } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { dateTime } from '../../settings-format';
import { useRestoreConfigFile } from '../api/actions/use-restore-config-file';
import { useWriteConfigFile } from '../api/actions/use-write-config-file';
import { useConfigFile } from '../api/queries';
import { t } from '@/lib/i18n';

/**
 * Edit one file under /etc. Saving keeps the previous version (Restore
 * Previous) and refuses when the file changed on the server meanwhile.
 */
export function ConfigFileDialog({ path, onSaved, onClose }: { path: string; onSaved: (msg: string) => void; onClose: () => void }) {
  const file = useConfigFile(path);
  const write = useWriteConfigFile();
  const restore = useRestoreConfigFile();
  const [edit, setEdit] = useState<{ base: string; text: string } | null>(null);
  const [error, setError] = useState<string>();
  const f = file.data;
  const text = edit && f && edit.base === f.modifiedAt ? edit.text : (f?.content ?? '');
  const dirty = !!f && text !== f.content;
  const run = async (p: Promise<unknown>, msg: string) => {
    setError(undefined);
    try {
      await p;
      onSaved(msg);
      onClose();
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
    }
  };
  return (
    <Dialog
      title={path}
      subtitle={f ? (f.exists ? t('{size} bytes · changed {v2}', { size: f.size, v2: dateTime(f.modifiedAt) }) : t('New file — saved when you press Save')) : undefined}
      width="54rem"
      onClose={onClose}
      footer={
        <>
          {(error || file.error) && <p className="mr-auto max-w-[26rem] truncate text-[0.78rem] text-red">{error ?? file.error?.message}</p>}
          {f?.hasBackup && (
            <Btn size="md" disabled={restore.isPending || write.isPending} onClick={() => void run(restore.mutateAsync({ path }), `Restored the previous version of ${path}.`)} icon={<RotateCcw className="h-[0.9rem] w-[0.9rem]" />}>
              {t('Restore Previous')}
            </Btn>
          )}
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn variant="primary" size="md" disabled={!dirty || write.isPending} onClick={() => void run(write.mutateAsync({ path, content: text, expectedModifiedAt: f?.modifiedAt ?? undefined }), `Saved ${path}.`)} icon={<Save className="h-[0.9rem] w-[0.9rem]" />}>
            {write.isPending ? t('Saving…') : t('Save')}
          </Btn>
        </>
      }
    >
      {file.isLoading ? (
        <p className="h-[26rem] text-[0.84rem] text-ink-2">{t('Loading…')}</p>
      ) : (
        <textarea value={text} disabled={!f} onChange={(e) => setEdit({ base: f?.modifiedAt ?? '', text: e.target.value })} spellCheck={false} aria-label={path} className="scrollbar-thin h-[26rem] w-full resize-none rounded-[0.4rem] border border-line-strong bg-[#030c19] p-[0.8rem] font-mono text-[0.76rem] leading-[1.15rem] text-ink outline-none focus:border-brand" />
      )}
    </Dialog>
  );
}

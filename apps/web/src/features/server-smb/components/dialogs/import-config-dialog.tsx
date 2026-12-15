// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Field, TextArea } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { useImportSmbConfig } from '../../api/actions/use-import-smb-config';
import { t } from '@/lib/i18n';

/** Replace smb.conf with a pasted or uploaded file; Samba validates it first and the old file is kept as a backup. */
export function ImportConfigDialog({ onClose }: { onClose: () => void }) {
  const imp = useImportSmbConfig();
  const [text, setText] = useState('');
  return (
    <FormDialog id="smb-import" title={t('Import smb.conf')} subtitle={t('Replaces the server’s Samba configuration. It is checked with testparm first; the current file is kept as smb.conf.servix.bak.')} submit={t('Import')} danger disabled={text.trim().length < 10} width="42rem" onSubmit={() => imp.mutateAsync({ text })} onClose={onClose}>
      <input
        type="file"
        accept=".conf,.txt,text/plain"
        aria-label={t('smb.conf file')}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setText(await f.text());
        }}
        className="text-[0.82rem] text-ink file:mr-[0.8rem] file:rounded-[0.35rem] file:border file:border-line-strong file:bg-panel file:px-[0.8rem] file:py-[0.35rem] file:text-ink"
      />
      <Field label={t('Configuration')}>
        <TextArea value={text} onChange={(e) => setText(e.target.value)} placeholder="[global]&#10;   workgroup = WORKGROUP" className="!min-h-[16rem] font-mono !text-[0.76rem]" spellCheck={false} />
      </Field>
    </FormDialog>
  );
}

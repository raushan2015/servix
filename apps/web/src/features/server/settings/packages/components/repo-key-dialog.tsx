// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Field, TextArea, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { t } from '@/lib/i18n';

/** Trust a signing key: paste it, or let the server download it from an https URL. */
export function RepoKeyDialog({ onSave, onClose }: { onSave: (k: { name?: string; url?: string; text?: string }) => Promise<unknown>; onClose: () => void }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  return (
    <FormDialog id="repo-key" title={t('Add Repository Key')} subtitle={t('Packages signed with this key will be trusted.')} submit={t('Add Key')} disabled={!url.trim() && !text.trim()} onSubmit={() => onSave({ name: name.trim() || undefined, url: url.trim() || undefined, text: text.trim() || undefined })} onClose={onClose}>
      <Field label={t('Name')} hint={t('Names the key file, e.g. docker')}>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
      <Field label={t('Key URL')} hint={t('An https:// link; the server downloads it.')}>
        <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t('https://download.docker.com/linux/ubuntu/gpg')} disabled={!!text.trim()} />
      </Field>
      <Field label={t('…or paste the key')}>
        <TextArea value={text} onChange={(e) => setText(e.target.value)} placeholder={t('-----BEGIN PGP PUBLIC KEY BLOCK-----')} className="h-[8rem] font-mono text-[0.72rem]" />
      </Field>
    </FormDialog>
  );
}

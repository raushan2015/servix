// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConfigFile } from '@servix/types';
import { useState } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { t } from '@/lib/i18n';

/** chmod / chown for one file under /etc. */
export function PermissionsDialog({ file, onSave, onClose }: { file: ConfigFile; onSave: (v: { mode?: string; owner?: string; group?: string }) => Promise<unknown>; onClose: () => void }) {
  const [mode, setMode] = useState(file.mode ?? '644');
  const [owner, setOwner] = useState(file.owner ?? 'root');
  const [group, setGroup] = useState(file.group ?? 'root');
  const ok = /^[0-7]{3,4}$/.test(mode);
  const bits = ok ? [...mode.slice(-3)].map((d) => ['r', 'w', 'x'].map((c, i) => (Number(d) & (4 >> i) ? c : '-')).join('')).join('') : '';
  return (
    <FormDialog
      id="config-mode"
      title={t('Edit Permissions')}
      subtitle={file.path}
      submit={t('Apply')}
      disabled={!ok || !owner.trim() || !group.trim()}
      onSubmit={() => onSave({ mode: mode !== file.mode ? mode : undefined, owner: owner.trim() !== file.owner || group.trim() !== file.group ? owner.trim() : undefined, group: owner.trim() !== file.owner || group.trim() !== file.group ? group.trim() : undefined })}
      onClose={onClose}
    >
      <Field label={t('Permissions (octal)')} hint={ok ? t('-{bits}  ·  owner / group / everyone', { bits }) : t('Three or four digits 0–7, e.g. 644')} error={ok ? undefined : 'Not a valid mode'}>
        <TextInput value={mode} onChange={(e) => setMode(e.target.value.trim())} maxLength={4} className="font-mono" autoFocus />
      </Field>
      <Field label={t('Owner')}>
        <TextInput value={owner} onChange={(e) => setOwner(e.target.value)} />
      </Field>
      <Field label={t('Group')}>
        <TextInput value={group} onChange={(e) => setGroup(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostFileEntry } from '@servix/types';
import { useState } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { t } from '@/lib/i18n';

/** Add or edit one /etc/hosts mapping. */
export function HostEntryDialog({ entry, onSave, onClose }: { entry?: HostFileEntry; onSave: (e: HostFileEntry) => Promise<unknown>; onClose: () => void }) {
  const [ip, setIp] = useState(entry?.ip ?? '');
  const [hostname, setHostname] = useState(entry?.hostname ?? '');
  const [aliases, setAliases] = useState(entry?.aliases.join(' ') ?? '');
  const [comment, setComment] = useState(entry?.comment ?? '');
  return (
    <FormDialog
      id="host-entry"
      title={entry ? t('Edit Host Entry') : t('Add Host Entry')}
      subtitle={t('Written to /etc/hosts on this server.')}
      submit={entry ? t('Save Entry') : t('Add Entry')}
      disabled={!ip.trim() || !hostname.trim()}
      onSubmit={() => onSave({ ip: ip.trim(), hostname: hostname.trim(), aliases: aliases.split(/[\s,]+/).filter(Boolean), comment: comment.trim() })}
      onClose={onClose}
    >
      <Field label={t('IP Address')} required>
        <TextInput value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.1.50" autoFocus />
      </Field>
      <Field label={t('Hostname')} required>
        <TextInput value={hostname} onChange={(e) => setHostname(e.target.value)} placeholder={t('nas.lan')} />
      </Field>
      <Field label={t('Aliases')} hint={t('Other names for the same address, separated by spaces.')}>
        <TextInput value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder={t('nas storage')} />
      </Field>
      <Field label={t('Comment')}>
        <TextInput value={comment} onChange={(e) => setComment(e.target.value)} maxLength={200} />
      </Field>
    </FormDialog>
  );
}

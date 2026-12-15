// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { SimpleInputDialog } from '@/components/form/simple-input-dialog';
import { t } from '@/lib/i18n';

/** New Folder / New File / Rename. */
export function NameDialog({ title, initial, submit, onSubmit, onClose }: { title: string; initial?: string; submit: string; onSubmit: (name: string) => Promise<unknown>; onClose: () => void }) {
  return <SimpleInputDialog title={title} label={t('Name')} placeholder={t('name')} initial={initial} submit={submit} pending={t('Working…')} onSubmit={onSubmit} onClose={onClose} />;
}

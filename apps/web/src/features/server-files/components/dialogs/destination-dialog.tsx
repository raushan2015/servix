// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { SimpleInputDialog } from '@/components/form/simple-input-dialog';
import { t } from '@/lib/i18n';

/** Move / Copy: destination folder (absolute path inside the allowed folders). */
export function DestinationDialog({ verb, name, from, onSubmit, onClose }: { verb: 'Move' | 'Copy'; name: string; from: string; onSubmit: (to: string) => Promise<unknown>; onClose: () => void }) {
  return <SimpleInputDialog title={`${verb} ${name}`} subtitle={t('From {from}', { from })} label={t('To folder')} placeholder={from} initial={from} submit={verb} pending={`${verb === 'Move' ? 'Moving' : 'Copying'}…`} onSubmit={onSubmit} onClose={onClose} />;
}

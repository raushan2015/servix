// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextArea } from '@/components/form/fields';
import { useCreateUser } from '../../api/actions/use-create-user';
import { parseCsv } from '../../users-csv';
import { t } from '@/lib/i18n';

/**
 * Create several accounts from CSV lines. New accounts have no password
 * (locked) until one is set or a key is added.
 */
export function ImportUsersDialog({ onDone, onClose }: { onDone: (msg: string) => void; onClose: () => void }) {
  const create = useCreateUser();
  const [text, setText] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { rows, bad } = parseCsv(text);
  const run = async () => {
    setBusy(true);
    const out: string[] = [];
    let ok = 0;
    for (const r of rows) {
      try {
        await create.mutateAsync({ name: r.name, fullName: r.fullName, groups: r.groups });
        out.push(`✓ ${r.name}`);
        ok++;
      } catch (e) {
        if (e instanceof Error && e.message === 'Cancelled') break;
        out.push(`✗ ${r.name}: ${e instanceof Error ? e.message : 'failed'}`);
      }
      setLog([...out]);
    }
    setBusy(false);
    onDone(`Imported ${ok} of ${rows.length} users.`);
  };
  return (
    <Dialog
      title={t('Import Users (CSV)')}
      subtitle={t('One user per line: username, full name, groups (space-separated). Accounts start without a password.')}
      width="38rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Close')}
          </Button>
          <Button variant="solid" disabled={busy || !rows.length || bad.length > 0} onClick={() => void run()} className="h-[2.3rem] px-[1.2rem]">
            {busy ? t('Importing…') : t('Create {length} user{v2}', { length: rows.length, v2: rows.length === 1 ? '' : 's' })}
          </Button>
        </>
      }
    >
      <Field label={t('CSV')} error={bad.length ? `Check line${bad.length > 1 ? 's' : ''} ${bad.join(', ')}` : undefined}>
        <TextArea data-autofocus value={text} onChange={(e) => setText(e.target.value)} className="min-h-[9rem] font-mono text-[0.75rem]" placeholder={'username,full name,groups\nalice,Alice Smith,developers docker\nbob,Bob Jones,'} />
      </Field>
      {log.length > 0 && <pre className="mt-[0.6rem] max-h-[8rem] overflow-auto rounded-[0.4rem] border border-line bg-[#040d1d] p-[0.6rem] text-[0.72rem] text-ink">{log.join('\n')}</pre>}
    </Dialog>
  );
}

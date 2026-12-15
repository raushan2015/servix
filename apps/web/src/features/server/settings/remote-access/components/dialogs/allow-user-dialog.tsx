// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshUser } from '@servix/types';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';

/**
 * Add User: give an existing account SSH access, full or SFTP-only.
 * (New accounts are created in Users & Groups.)
 */
export function AllowUserDialog({ users, onSubmit, onClose }: { users: SshUser[]; onSubmit: (user: string, mode: 'ssh' | 'sftp') => Promise<unknown>; onClose: () => void }) {
  const candidates = users.filter((u) => u.access === 'disabled' || u.uid !== 0);
  const [user, setUser] = useState(candidates.find((u) => u.access === 'disabled')?.name ?? candidates[0]?.name ?? '');
  const [mode, setMode] = useState<'ssh' | 'sftp'>('ssh');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(user, mode);
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={t('Add SSH User')}
      subtitle={t('Give an existing account SSH access. Create new accounts in Users & Groups.')}
      width="32rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="allow-user" variant="solid" disabled={busy || !user} className="h-[2.3rem] px-[1.2rem]">
            {busy ? t('Saving…') : t('Add')}
          </Button>
        </>
      }
    >
      <form id="allow-user" onSubmit={go} className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('Account')}>
          <SelectInput value={user} onChange={(e) => setUser(e.target.value)}>
            {candidates.map((u) => (
              <option key={u.name} value={u.name}>
                {u.name} ({u.access === 'disabled' ? t('no SSH') : u.access === 'sftp' ? t('SFTP only') : 'SSH'})
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Access')}>
          <SelectInput value={mode} onChange={(e) => setMode(e.target.value as 'ssh' | 'sftp')}>
            <option value="ssh">{t('Full SSH')}</option>
            <option value="sftp">{t('SFTP only')}</option>
          </SelectInput>
        </Field>
        {error && <p className="lg:col-span-2 text-[0.78rem] text-red">{error}</p>}
      </form>
    </Dialog>
  );
}

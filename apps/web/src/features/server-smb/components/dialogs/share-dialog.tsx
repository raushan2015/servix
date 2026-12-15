// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbGrant, SmbGroup, SmbShare, SmbUser } from '@servix/types';
import { useState } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { useCreateShare } from '../../api/actions/use-create-share';
import { useUpdateShare } from '../../api/actions/use-update-share';
import { GrantsEditor } from '../grants-editor';
import { t } from '@/lib/i18n';

const check = (label: string, on: boolean, set: (v: boolean) => void, hint?: string) => (
  <label className="flex items-start gap-[0.5rem] text-[0.84rem] text-ink">
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-[0.2rem]" />
    <span>
      {label}
      {hint && <span className="block text-[0.74rem] text-muted">{hint}</span>}
    </span>
  </label>
);

/** Create or edit a share: name, folder, description, who has access, options. */
export function ShareDialog({ share, users, groups, onClose }: { share?: SmbShare; users: SmbUser[]; groups: SmbGroup[]; onClose: () => void }) {
  const create = useCreateShare();
  const update = useUpdateShare();
  const [name, setName] = useState(share?.name ?? '');
  const [path, setPath] = useState<string | null>(share?.path ?? null);
  const [comment, setComment] = useState(share?.comment ?? '');
  const [grants, setGrants] = useState<SmbGrant[]>(share?.grants ?? [{ kind: 'users', name: '', level: 'write' }]);
  const [browseable, setBrowseable] = useState(share?.browseable ?? true);
  const [hide, setHide] = useState(share?.hideUnreadable ?? false);
  const [recycle, setRecycle] = useState(share?.recycleBin ?? true);
  const [audit, setAudit] = useState(share?.audit ?? true);
  const [vfs, setVfs] = useState(share?.customVfs ?? '');
  const [allow, setAllow] = useState(share?.hostsAllow ?? '');
  const [deny, setDeny] = useState(share?.hostsDeny ?? '');
  const [perms, setPerms] = useState(!share);
  const folder = path ?? (name ? `/mnt/user/${name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-')}` : '');
  const body = { name: share?.name ?? name, newName: share && name !== share.name ? name : undefined, path: folder, comment, grants, browseable, hideUnreadable: hide, recycleBin: recycle, audit, customVfs: vfs, hostsAllow: allow, hostsDeny: deny, enabled: share?.enabled ?? true, applyPermissions: perms };
  return (
    <FormDialog id="smb-share" title={share ? t('Edit {name}', { name: share.name }) : t('Create Share')} subtitle={t('Shares a folder over SMB (Windows, macOS, Linux).')} submit={share ? t('Save') : t('Create Share')} width="38rem" disabled={!name || !folder || !grants.length} onSubmit={() => (share ? update : create).mutateAsync(body)} onClose={onClose}>
      <div className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('Share name')} hint={t('What people see on the network.')}>
          <TextInput data-autofocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t('Public')} />
        </Field>
        <Field label={t('Folder')} hint={share ? undefined : t('Created when it does not exist.')}>
          <TextInput value={folder} onChange={(e) => setPath(e.target.value)} placeholder={t('/mnt/user/public')} spellCheck={false} />
        </Field>
      </div>
      <Field label={t('Description')}>
        <TextInput value={comment} maxLength={200} onChange={(e) => setComment(e.target.value)} placeholder={t('Public files and sharing')} />
      </Field>
      <div>
        <p className="mb-[0.4rem] text-[0.8rem] text-ink-2">{t('Access')}</p>
        <GrantsEditor grants={grants} onChange={setGrants} users={users} groups={groups} />
      </div>
      <div className="grid grid-cols-2 gap-[0.55rem]">
        {check('Browsable', browseable, setBrowseable, 'Listed when people browse the server.')}
        {check('Hide from people without access', hide, setHide, 'Access-based share listing.')}
        {check('Recycle bin', recycle, setRecycle, 'Deleted files go to .recycle/<user>.')}
        {check('Activity log', audit, setAudit, 'Records created, changed and deleted files.')}
      </div>
      <details className="rounded-[0.4rem] border border-line px-[0.8rem] py-[0.5rem]">
        <summary className="cursor-pointer text-[0.82rem] text-ink">{t('Advanced')}</summary>
        <div className="mt-[0.7rem] space-y-[0.7rem]">
          <Field label={t('Custom VFS modules')} hint={t('e.g. fruit streams_xattr for macOS clients.')}>
            <TextInput value={vfs} onChange={(e) => setVfs(e.target.value)} placeholder={t('None')} />
          </Field>
          <div className="grid grid-cols-2 gap-[0.8rem]">
            <Field label={t('Hosts allow')} hint={t('Only these may connect (IPs, networks).')}>
              <TextInput value={allow} onChange={(e) => setAllow(e.target.value)} placeholder="192.168.1.0/24" />
            </Field>
            <Field label={t('Hosts deny')}>
              <TextInput value={deny} onChange={(e) => setDeny(e.target.value)} placeholder={t('None')} />
            </Field>
          </div>
        </div>
      </details>
      {check('Set folder permissions to match', perms, setPerms, 'Lets the people above read/write the folder on the server (ACLs or group ownership).')}
    </FormDialog>
  );
}

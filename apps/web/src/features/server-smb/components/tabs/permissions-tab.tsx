// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbGrant, SmbGroup, SmbShare, SmbUser } from '@servix/types';
import { useState } from 'react';
import { SelectInput } from '@/components/form/fields';
import { useFixSharePermissions } from '../../api/actions/use-fix-share-permissions';
import { useUpdateShare } from '../../api/actions/use-update-share';
import { GrantsEditor } from '../grants-editor';
import { t } from '@/lib/i18n';

/** Who can open the selected share and how; saving rewrites smb.conf (and optionally the folder's permissions). */
export function PermissionsTab({ shares, selected, users, groups, onSelect }: { shares: SmbShare[]; selected: SmbShare | null; users: SmbUser[]; groups: SmbGroup[]; onSelect: (name: string) => void }) {
  const update = useUpdateShare();
  const fix = useFixSharePermissions();
  const [draft, setDraft] = useState<{ share: string; grants: SmbGrant[] } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const dirty = !!draft && draft.share === selected?.name;
  const grants = dirty ? draft.grants : (selected?.grants ?? []);
  const run = async (p: Promise<unknown>, ok: string) => {
    setMsg(undefined);
    try {
      const r = await p;
      setMsg({ ok: true, text: (r as { result?: string }).result ?? ok });
      setDraft(null);
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setMsg({ ok: false, text: e.message });
    }
  };
  if (!selected) return <p className="px-[0.95rem] text-[0.84rem] text-ink-2">{t('Create a share first.')}</p>;
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-[0.95rem] pb-[0.8rem]">
      <div className="flex items-center gap-[0.7rem]">
        <SelectInput aria-label={t('Share')} value={selected.name} onChange={(e) => onSelect(e.target.value)} className="w-[14rem] max-lg:max-w-full">
          {shares.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name} — {s.path}
            </option>
          ))}
        </SelectInput>
        <button type="button" disabled={!dirty || update.isPending} onClick={() => void run(update.mutateAsync({ ...selected, grants, applyPermissions: false }), 'Saved')} className="h-[2.35rem] rounded-[0.4rem] bg-brand-deep px-[1rem] text-[0.84rem] text-white hover:bg-brand disabled:opacity-40">
          {update.isPending ? t('Saving…') : t('Save access')}
        </button>
        <button type="button" disabled={fix.isPending} onClick={() => void run(fix.mutateAsync({ name: selected.name }), 'Done')} className="h-[2.35rem] rounded-[0.4rem] border border-line-strong px-[1rem] text-[0.84rem] text-ink hover:border-brand/60 disabled:opacity-40">
          {fix.isPending ? t('Applying…') : t('Set folder permissions to match')}
        </button>
      </div>
      {msg && <p className={`mt-[0.5rem] text-[0.8rem] ${msg.ok ? 'text-green' : 'text-red'}`}>{msg.text}</p>}
      <div className="mt-[0.8rem] max-w-[42rem]">
        <GrantsEditor grants={grants} onChange={(g) => setDraft({ share: selected.name, grants: g })} users={users} groups={groups} />
      </div>
    </div>
  );
}

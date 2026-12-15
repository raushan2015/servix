// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbGrant, SmbGroup, SmbUser } from '@servix/types';
import { Plus, X } from 'lucide-react';
import { SelectInput } from '@/components/form/fields';
import { LEVEL_LABEL } from '../smb-format';
import { t } from '@/lib/i18n';

const WHO = (g: SmbGrant) => (g.kind === 'everyone' ? 'everyone:' : g.kind === 'users' ? 'users:' : `${g.kind}:${g.name}`);

/** Who may use a share and how: rows of (everyone / all users / user / group) × level. */
export function GrantsEditor({ grants, onChange, users, groups }: { grants: SmbGrant[]; onChange: (g: SmbGrant[]) => void; users: SmbUser[]; groups: SmbGroup[] }) {
  const options = [
    ['everyone:', 'Everyone (guests, no password)'],
    ['users:', 'All Samba users'],
    ...groups.map((g) => [`group:${g.name}`, `Group · ${g.name}`]),
    ...users.map((u) => [`user:${u.name}`, `User · ${u.name}${u.fullName ? ` (${u.fullName})` : ''}`]),
  ] as const;
  const used = new Set(grants.map(WHO));
  const set = (i: number, g: SmbGrant) => onChange(grants.map((x, j) => (j === i ? g : x)));
  const parse = (v: string, level: SmbGrant['level']): SmbGrant => {
    const [kind, name = ''] = v.split(':');
    return { kind: kind as SmbGrant['kind'], name, level };
  };
  const next = options.find(([v]) => !used.has(v));
  return (
    <div className="space-y-[0.45rem]">
      {grants.map((g, i) => (
        <div key={`${WHO(g)}${i}`} className="grid grid-cols-[minmax(0,1fr)_9.5rem_2rem] gap-[0.45rem]">
          <SelectInput aria-label={t('Who')} value={WHO(g)} onChange={(e) => set(i, parse(e.target.value, g.level))}>
            {options
              .filter(([v]) => v === WHO(g) || !used.has(v))
              .map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
          </SelectInput>
          <SelectInput aria-label={t('Access')} value={g.level} onChange={(e) => set(i, { ...g, level: e.target.value as SmbGrant['level'] })}>
            {(g.kind === 'everyone' || g.kind === 'users' ? (['write', 'read'] as const) : (['full', 'write', 'read', 'none'] as const)).map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </SelectInput>
          <button type="button" aria-label={t('Remove')} onClick={() => onChange(grants.filter((_, j) => j !== i))} className="flex h-[2.35rem] items-center justify-center rounded-[0.4rem] border border-line-strong text-ink-2 hover:text-red">
            <X className="h-[0.9rem] w-[0.9rem]" />
          </button>
        </div>
      ))}
      {next && (
        <button type="button" onClick={() => onChange([...grants, parse(next[0], 'read')])} className="flex items-center gap-[0.4rem] text-[0.82rem] text-link hover:underline">
          <Plus className="h-[0.85rem] w-[0.85rem]" /> {t('Add access')}
        </button>
      )}
      <p className="text-[0.74rem] text-muted">{t('Full Control = admin on the share (acts as root there). Guests use the server’s guest account and need no password.')}</p>
    </div>
  );
}

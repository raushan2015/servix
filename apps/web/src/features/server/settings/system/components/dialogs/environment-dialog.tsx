// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { EnvVar } from '@servix/types';
import { envVarSchema } from '@servix/validation';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../../components/btn';
import { useSetEnvironment } from '../../api/actions/use-set-environment';
import { t as tr } from '@/lib/i18n';

type Tab = 'file' | 'login';

/** /etc/environment (editable; applies to new logins) and what a root login shell sees (read-only). */
export function EnvironmentDialog({ file, login, initialTab, onSaved, onClose }: { file: EnvVar[]; login: EnvVar[]; initialTab: Tab; onSaved: () => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [rows, setRows] = useState(file.map((v) => ({ key: v.key, value: v.value, masked: v.masked })));
  const [error, setError] = useState<string>();
  const save = useSetEnvironment();
  const invalid = rows.map((r) => envVarSchema.safeParse(r)).findIndex((r) => !r.success);
  const dup = rows.map((r) => r.key).find((k, i, a) => k && a.indexOf(k) !== i);
  const set = (i: number, p: Partial<(typeof rows)[number]>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p, masked: p.value != null ? false : r.masked } : r)));
  return (
    <Dialog
      title={tr('Environment Variables')}
      subtitle={tab === 'file' ? '/etc/environment — read by PAM at every login (services pick changes up after a restart).' : tr('What a root login shell sees (/etc/environment, profile scripts and PAM).')}
      width="44rem"
      onClose={onClose}
      footer={
        tab === 'file' ? (
          <>
            {(error || dup || invalid >= 0) && <p className="mr-auto max-w-[24rem] truncate text-[0.78rem] text-red">{error ?? (dup ? tr('{dup} is listed twice', { dup }) : tr('Row {v1}: {message}', { v1: invalid + 1, message: envVarSchema.safeParse(rows[invalid]).error?.issues[0]?.message }))}</p>}
            <Btn size="md" onClick={onClose}>
              {tr('Cancel')}
            </Btn>
            <Btn
              variant="primary"
              size="md"
              disabled={save.isPending || invalid >= 0 || !!dup}
              onClick={async () => {
                setError(undefined);
                try {
                  await save.mutateAsync({ vars: rows.map(({ key, value }) => ({ key: key.trim(), value })) });
                  onSaved();
                  onClose();
                } catch (e) {
                  if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
                }
              }}
            >
              {save.isPending ? tr('Saving…') : tr('Save')}
            </Btn>
          </>
        ) : undefined
      }
    >
      <div role="tablist" className="mb-[0.7rem] grid h-[2rem] grid-cols-2 overflow-hidden rounded-[0.35rem] border border-line-strong text-[0.8rem]">
        {(['file', 'login'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={tab === t ? 'bg-brand-deep text-white' : 'bg-[#071d39] text-ink'}>
            {t === 'file' ? '/etc/environment' : tr('Login shell ({length})', { length: login.length })}
          </button>
        ))}
      </div>
      {tab === 'file' ? (
        <div className="scrollbar-thin max-h-[22rem] space-y-[0.35rem] overflow-y-auto">
          {rows.map((r, i) => (
            <div key={i} className="flex gap-[0.4rem]">
              <input aria-label={tr('Name')} value={r.key} onChange={(e) => set(i, { key: e.target.value })} placeholder={tr('NAME')} className="h-[2rem] w-[12rem] max-lg:max-w-full rounded-[0.35rem] border border-line-strong bg-field px-[0.6rem] font-mono text-[0.78rem] text-white" />
              <input aria-label={tr('Value of {key}', { key: r.key })} value={r.value} onChange={(e) => set(i, { value: e.target.value })} onFocus={() => r.masked && set(i, { value: '' })} placeholder={tr('value')} className={`h-[2rem] min-w-0 flex-1 rounded-[0.35rem] border border-line-strong bg-field px-[0.6rem] font-mono text-[0.78rem] ${r.masked ? 'text-ink-2' : 'text-white'}`} title={r.masked ? tr('Hidden secret — click to replace it') : undefined} />
              <Btn size="md" variant="ghost" aria-label={tr('Remove {key}', { key: r.key })} className="!h-[2rem]" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} icon={<Trash2 className="h-[0.9rem] w-[0.9rem] text-red" />} />
            </div>
          ))}
          <Btn size="sm" onClick={() => setRows((rs) => [...rs, { key: '', value: '', masked: false }])} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
            {tr('Add Variable')}
          </Btn>
        </div>
      ) : (
        <dl className="scrollbar-thin max-h-[24rem] overflow-y-auto rounded-[0.4rem] border border-line-strong">
          {login.map((v) => (
            <div key={v.key} className="grid grid-cols-1 lg:grid-cols-[11rem_minmax(0,1fr)] border-b border-line-soft px-[0.6rem] py-[0.25rem] text-[0.76rem] last:border-0">
              <dt className="truncate font-mono text-brand-2">{v.key}</dt>
              <dd className={`font-mono break-all ${v.masked ? 'text-ink-2' : 'text-ink'}`}>{v.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Dialog>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LoginPolicy } from '@servix/types';
import { Lock, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t as tr } from '@/lib/i18n';

export type PolicyDraft = { minLength?: number; complexity?: boolean; maxDays?: number | null; lockoutAttempts?: number | null; lockoutMinutes?: number; allowEmpty?: boolean; showLastLogin?: boolean };
const input = 'h-[1.3rem] w-[4.4rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.45rem] text-[0.7rem] text-white placeholder:text-subtle disabled:opacity-50';

/** Login & Authentication policy. Mount with a key per loaded state. */
export function LoginPolicyCard({ p, canManage, busy, onApply }: { p: LoginPolicy | undefined; canManage: boolean; busy: boolean; onApply: (d: PolicyDraft) => void }) {
  const [v, setV] = useState({ minLength: p?.minLength ? String(p.minLength) : '', maxDays: p?.maxDays ? String(p.maxDays) : '', attempts: p?.lockoutAttempts ? String(p.lockoutAttempts) : '', minutes: String(p?.lockoutMinutes ?? 15) });
  const [t, setT] = useState({ allowEmpty: p?.allowEmpty ?? false, complexity: p?.complexity ?? false, showLastLogin: p?.showLastLogin ?? false });
  const locked = !canManage || busy || !p;
  const d: PolicyDraft = {};
  if (p) {
    if (v.minLength && Number(v.minLength) !== p.minLength) d.minLength = Number(v.minLength);
    if ((v.maxDays ? Number(v.maxDays) : null) !== p.maxDays) d.maxDays = v.maxDays ? Number(v.maxDays) : null;
    if ((v.attempts ? Number(v.attempts) : null) !== p.lockoutAttempts) d.lockoutAttempts = v.attempts ? Number(v.attempts) : null;
    if (v.attempts && Number(v.minutes) !== p.lockoutMinutes) d.lockoutMinutes = Number(v.minutes);
    if (t.allowEmpty !== p.allowEmpty) d.allowEmpty = t.allowEmpty;
    if (t.complexity !== p.complexity) d.complexity = t.complexity;
    if (p.showLastLogin != null && t.showLastLogin !== p.showLastLogin) d.showLastLogin = t.showLastLogin;
  }
  const valid = (!v.minLength || (Number(v.minLength) >= 6 && Number(v.minLength) <= 64)) && (!v.maxDays || Number(v.maxDays) <= 3650) && (!v.attempts || Number(v.attempts) <= 100) && Number(v.minutes) >= 1;
  const num = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value.replace(/\D/g, '') });
  const warn = p && ((!p.qualityEnforced && (v.minLength || t.complexity)) || (!p.lockoutEnforced && v.attempts));
  return (
    <Panel icon={Lock} title={tr('Login & Authentication')} subtitle={tr('Configure user login policies and authentication settings.')} tight>
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[13.6rem_minmax(0,1fr)] gap-x-[1.1rem] px-[0.8rem] pt-[0.2rem] pb-[0.4rem] text-[0.66rem] text-ink">
        <div className="grid grid-cols-[minmax(0,1fr)_4.4rem] items-center gap-y-[0.1rem] whitespace-nowrap">
          <span>{tr('Minimum Password Length')}</span>
          <input aria-label={tr('Minimum password length')} className={input} value={v.minLength} placeholder="—" disabled={locked} onChange={num('minLength')} />
          <span>{tr('Password Expiration (days)')}</span>
          <input aria-label={tr('Password expiration days')} className={input} value={v.maxDays} placeholder={tr('Never')} disabled={locked} onChange={num('maxDays')} />
          <span>{tr('Lockout After (attempts)')}</span>
          <input aria-label={tr('Lockout after attempts')} className={input} value={v.attempts} placeholder={tr('Off')} disabled={locked} onChange={num('attempts')} />
          <span>{tr('Lockout Duration (minutes)')}</span>
          <input aria-label={tr('Lockout duration minutes')} className={input} value={v.minutes} disabled={locked || !v.attempts} onChange={num('minutes')} />
        </div>
        <div className="flex flex-col gap-[0.05rem]">
          {(
            [
              ['allowEmpty', 'Allow Empty Passwords'],
              ['complexity', 'Password Complexity'],
              ['showLastLogin', 'Display Last Login'],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="flex min-h-[1.3rem] items-center justify-between">
              <span>{label}</span>
              <Toggle label={label} checked={t[k]} disabled={locked || (k === 'showLastLogin' && p?.showLastLogin == null)} onChange={(on) => setT({ ...t, [k]: on })} />
            </div>
          ))}
          <div className="mt-auto flex items-center justify-end gap-[0.5rem]">
            {warn && <span className="truncate text-[0.62rem] text-amber" title={tr('Saved, but PAM on this server does not load the module that enforces it')}>{tr('Not enforced by PAM')}</span>}
            <Btn size="xs" variant="primary" disabled={locked || !valid || !Object.keys(d).length} onClick={() => onApply(d)} icon={<Wand2 className="h-[0.75rem] w-[0.75rem]" />}>
              {busy ? tr('Applying…') : tr('Apply Policy')}
            </Btn>
          </div>
        </div>
      </div>
    </Panel>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LoginPolicy, SshConfig } from '@servix/types';
import { Lock, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t as tr } from '@/lib/i18n';

export interface LoginChanges {
  ssh: { permitRootLogin?: 'no' | 'prohibit-password'; passwordAuthentication?: boolean; pubkeyAuthentication?: boolean; permitEmptyPasswords?: boolean; maxAuthTries?: number };
  policy: { lockoutAttempts?: number | null; lockoutMinutes?: number };
}

const input = 'h-[1.45rem] w-[8.9rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.5rem] text-[0.72rem] text-white disabled:opacity-50';

/** Login Security: SSH login rules plus account lockout, in one place. Mount with a key per loaded state. */
export function LoginSecurityCard({ ssh, policy, canManage, busy, onApply }: { ssh: SshConfig | null | undefined; policy: LoginPolicy | undefined; canManage: boolean; busy: boolean; onApply: (c: LoginChanges) => void }) {
  const [t, setT] = useState({ noRoot: ssh?.permitRootLogin === 'no', pw: ssh?.passwordAuthentication ?? true, key: ssh?.pubkeyAuthentication ?? true, empty: ssh?.permitEmptyPasswords ?? false });
  const [n, setN] = useState({ attempts: policy?.lockoutAttempts ? String(policy.lockoutAttempts) : '', minutes: String(policy?.lockoutMinutes ?? 15), tries: String(ssh?.maxAuthTries ?? 6) });
  const locked = !canManage || busy;
  const c: LoginChanges = { ssh: {}, policy: {} };
  if (ssh) {
    if (t.noRoot !== (ssh.permitRootLogin === 'no')) c.ssh.permitRootLogin = t.noRoot ? 'no' : 'prohibit-password';
    if (t.pw !== ssh.passwordAuthentication) c.ssh.passwordAuthentication = t.pw;
    if (t.key !== ssh.pubkeyAuthentication) c.ssh.pubkeyAuthentication = t.key;
    if (t.empty !== ssh.permitEmptyPasswords) c.ssh.permitEmptyPasswords = t.empty;
    if (Number(n.tries) !== ssh.maxAuthTries && Number(n.tries) >= 1) c.ssh.maxAuthTries = Number(n.tries);
  }
  if (policy) {
    if ((n.attempts ? Number(n.attempts) : null) !== policy.lockoutAttempts) c.policy.lockoutAttempts = n.attempts ? Number(n.attempts) : null;
    if (n.attempts && Number(n.minutes) !== policy.lockoutMinutes) c.policy.lockoutMinutes = Number(n.minutes);
  }
  const dirty = Object.keys(c.ssh).length + Object.keys(c.policy).length > 0;
  const none = !t.pw && !t.key;
  const row = (label: string, el: React.ReactNode) => (
    <div className="flex min-h-[1.62rem] items-center justify-between gap-[0.6rem] text-[0.72rem] text-ink">
      <span>{label}</span>
      {el}
    </div>
  );
  return (
    <Panel icon={Lock} title={tr('Login Security')} subtitle={tr('Configure authentication and access security.')} tight>
      <div className="flex flex-1 flex-col px-[0.8rem] pt-[0.2rem] pb-[0.45rem]">
        {!ssh && <p className="mb-[0.3rem] text-[0.7rem] text-amber">{tr('No SSH server: only the lockout settings apply.')}</p>}
        {row(tr('Disable Root Login'), <Toggle label={tr('Disable root login over SSH')} checked={t.noRoot} disabled={locked || !ssh} onChange={(v) => setT({ ...t, noRoot: v })} />)}
        {row(tr('Password Authentication'), <Toggle label={tr('SSH password authentication')} checked={t.pw} disabled={locked || !ssh} onChange={(v) => setT({ ...t, pw: v })} />)}
        {row(tr('Public Key Authentication'), <Toggle label={tr('SSH public key authentication')} checked={t.key} disabled={locked || !ssh} onChange={(v) => setT({ ...t, key: v })} />)}
        {row(tr('Allow Empty Passwords'), <Toggle label={tr('Allow empty passwords over SSH')} checked={t.empty} disabled={locked || !ssh} onChange={(v) => setT({ ...t, empty: v })} />)}
        {row(tr('Login Attempt Limit'), <input aria-label={tr('Login attempt limit')} className={input} value={n.attempts} placeholder={tr('Off')} disabled={locked} onChange={(e) => setN({ ...n, attempts: e.target.value.replace(/\D/g, '') })} />)}
        {row(tr('Account Lockout Duration'), <select aria-label={tr('Account lockout duration')} className={input} value={n.minutes} disabled={locked || !n.attempts} onChange={(e) => setN({ ...n, minutes: e.target.value })}>{['5', '10', '15', '30', '60', '240', '1440'].concat(n.minutes && !['5', '10', '15', '30', '60', '240', '1440'].includes(n.minutes) ? [n.minutes] : []).map((m) => <option key={m} value={m}>{Number(m) >= 60 ? tr('{v1} hour{v2}', { v1: Number(m) / 60, v2: m === '60' ? '' : 's' }) : tr('{m} minutes', { m })}</option>)}</select>)}
        {row(tr('Max Authentication Tries'), <input aria-label={tr('Max authentication tries')} className={input} value={n.tries} disabled={locked || !ssh} onChange={(e) => setN({ ...n, tries: e.target.value.replace(/\D/g, '') })} />)}
        <div className="mt-auto flex items-center justify-end gap-[0.5rem] pt-[0.3rem]">
          {none && <span className="text-[0.66rem] text-red">{tr('Keep a way to log in')}</span>}
          {policy && n.attempts && !policy.lockoutEnforced && <span className="truncate text-[0.64rem] text-amber" title={tr('Saved in faillock.conf, but PAM does not load pam_faillock on this server')}>{tr('Lockout not enforced by PAM')}</span>}
          <Btn variant="primary" disabled={locked || !dirty || none} onClick={() => onApply(c)} icon={<RefreshCw className="h-[0.85rem] w-[0.85rem]" />}>
            {busy ? tr('Applying…') : tr('Apply Changes')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}

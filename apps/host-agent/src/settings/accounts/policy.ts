// Author: RAUSHAN KUMAR CHAUDHARY
import type { LoginPolicy } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { bad } from '../../http.js';
import { changeSshdConfig } from '../ssh/apply.js';
import { effectiveConfig } from '../ssh/effective.js';
import { setDirectives } from '../ssh/sshd-config.js';
import { sshdBinary, sshdRun } from '../ssh/status.js';
import { parsePasswd, uidMin } from './passwd.js';

const LOGIN_DEFS = '/etc/login.defs';
const PWQUALITY = '/etc/security/pwquality.conf';
const FAILLOCK = '/etc/security/faillock.conf';
/** PAM files with the password/auth stack on the common families (Debian, RHEL/Fedora/SUSE/Arch, Alpine). */
const PAM_AUTH = ['/etc/pam.d/common-auth', '/etc/pam.d/system-auth', '/etc/pam.d/password-auth', '/etc/pam.d/base-auth', '/etc/pam.d/common-password', '/etc/pam.d/system-login'];

/** "key = value" config (pwquality.conf, faillock.conf). Pure. */
const confValue = (text: string, key: string) => new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*(\\S+)`, 'm').exec(text)?.[1] ?? null;
/** Set or drop "key = value", keeping comments. Pure (tested). */
export function setConf(text: string, key: string, value: string | null): string {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => new RegExp(`^\\s*${key}\\s*=`).test(l));
  const commented = lines.findIndex((l) => new RegExp(`^\\s*#\\s*${key}\\s*=`).test(l));
  if (value == null) {
    if (i >= 0) lines.splice(i, 1);
    return lines.join('\n');
  }
  const line = `${key} = ${value}`;
  if (i >= 0) lines[i] = line;
  else if (commented >= 0) lines.splice(commented + 1, 0, line);
  else {
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    lines.push(line, '');
  }
  return lines.join('\n');
}

/** Set an active "KEY value" line in login.defs (appended when absent), one line only. Pure (tested). */
export function setLoginDef(text: string, key: string, value: number): string {
  const re = new RegExp(`^${key}[ \\t]+\\S+[ \\t]*$`, 'm');
  if (re.test(text)) return text.replace(re, `${key}\t${value}`);
  return `${text.replace(/\n*$/, '\n')}${key}\t${value}\n`;
}

/** Add or remove "nullok" on pam_unix auth lines. Pure (tested). */
export function setNullok(text: string, on: boolean): string {
  return text
    .split('\n')
    .map((l) => {
      if (!/^\s*auth\s.*pam_unix\.so/.test(l)) return l;
      const has = /\snullok(\s|$)/.test(l);
      if (on && !has) return l.replace(/pam_unix\.so/, 'pam_unix.so nullok');
      if (!on && has) return l.replace(/\s+nullok(?=\s|$)/, '');
      return l;
    })
    .join('\n');
}

async function pamText(): Promise<string> {
  return (await Promise.all(PAM_AUTH.map(hostRead))).filter(Boolean).join('\n');
}

export async function loginPolicy(): Promise<LoginPolicy> {
  const [defs, pwq, fl, pam, sshd] = await Promise.all([hostRead(LOGIN_DEFS), hostRead(PWQUALITY), hostRead(FAILLOCK), pamText(), sshdBinary()]);
  const quality = /pam_(pwquality|cracklib)\.so/.test(pam);
  const minlen = confValue(pwq ?? '', 'minlen') ?? /^PASS_MIN_LEN[ \t]+(\d+)/m.exec(defs ?? '')?.[1] ?? null;
  const maxDays = Number(/^PASS_MAX_DAYS[ \t]+(\d+)/m.exec(defs ?? '')?.[1] ?? 99999);
  const deny = confValue(fl ?? '', 'deny');
  const unlock = confValue(fl ?? '', 'unlock_time');
  const sshCfg = sshd ? await sshdRun(sshd, '-T') : null;
  const printLastLog = sshCfg?.code === 0 ? /^printlastlog yes/m.test(sshCfg.out) : null;
  return {
    minLength: minlen ? Number(minlen) : null,
    complexity: Number(confValue(pwq ?? '', 'minclass') ?? 0) >= 3,
    qualityEnforced: quality,
    maxDays: maxDays >= 99999 ? null : maxDays,
    lockoutAttempts: deny && Number(deny) > 0 ? Number(deny) : null,
    lockoutMinutes: unlock ? Math.round(Number(unlock) / 60) : null,
    lockoutEnforced: /pam_faillock\.so/.test(pam),
    allowEmpty: /^\s*auth\s.*pam_unix\.so.*\bnullok\b/m.test(pam),
    showLastLogin: printLastLog,
  };
}

const int = (v: unknown, min: number, max: number, what: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad('INVALID_INPUT', `${what}: ${min}–${max}`);
  return n;
};

/**
 * Password length/complexity (pwquality.conf + login.defs), expiry
 * (login.defs, and existing regular accounts via chage), lockout
 * (faillock.conf; turned on with authselect where available), empty
 * passwords (pam_unix nullok) and the last-login line (sshd PrintLastLog).
 */
export async function setLoginPolicy(b: Record<string, unknown>): Promise<LoginPolicy> {
  if (b.minLength !== undefined || b.complexity !== undefined) {
    let pwq = (await hostRead(PWQUALITY)) ?? '# Managed by Servix (My Server › Settings › Users & Groups)\n';
    if (b.minLength !== undefined) pwq = setConf(pwq, 'minlen', String(int(b.minLength, 6, 64, 'Minimum password length')));
    if (b.complexity !== undefined) pwq = setConf(pwq, 'minclass', b.complexity ? '3' : null);
    await hostCmd(['mkdir', '-p', '/etc/security']);
    await hostWrite(PWQUALITY, pwq);
    if (b.minLength !== undefined) {
      // Only an active PASS_MIN_LEN line (most distros leave it to PAM); comments are never touched.
      const defs = (await hostRead(LOGIN_DEFS)) ?? '';
      if (/^PASS_MIN_LEN[ \t]+\d+/m.test(defs)) await hostWrite(LOGIN_DEFS, setLoginDef(defs, 'PASS_MIN_LEN', int(b.minLength, 6, 64, 'Minimum password length')));
    }
  }
  if (b.maxDays !== undefined) {
    const days = b.maxDays === null || b.maxDays === 0 ? 99999 : int(b.maxDays, 1, 3650, 'Password expiration (days)');
    const defs = (await hostRead(LOGIN_DEFS)) ?? '';
    await hostWrite(LOGIN_DEFS, setLoginDef(defs, 'PASS_MAX_DAYS', days));
    // Existing regular accounts get the same limit.
    const min = uidMin(defs);
    for (const u of parsePasswd((await hostRead('/etc/passwd')) ?? '', []).filter((x) => x.uid >= min && x.uid < 60000)) await hostCmd(['chage', '-M', String(days), u.name]);
  }
  if (b.lockoutAttempts !== undefined || b.lockoutMinutes !== undefined) {
    let fl = (await hostRead(FAILLOCK)) ?? '# Managed by Servix (My Server › Settings › Users & Groups)\n';
    if (b.lockoutAttempts !== undefined) fl = setConf(fl, 'deny', b.lockoutAttempts === null ? '0' : String(int(b.lockoutAttempts, 1, 100, 'Lockout after (attempts)')));
    if (b.lockoutMinutes !== undefined) fl = setConf(fl, 'unlock_time', String(int(b.lockoutMinutes, 1, 10_080, 'Lockout duration (minutes)') * 60));
    await hostCmd(['mkdir', '-p', '/etc/security']);
    await hostWrite(FAILLOCK, fl);
    // RHEL/Fedora: switch pam_faillock on through authselect.
    if (!/pam_faillock\.so/.test(await pamText()) && b.lockoutAttempts !== null && (await hostCmd(['sh', '-c', 'command -v authselect'])).code === 0) await hostCmd(['authselect', 'enable-feature', 'with-faillock'], 60_000);
  }
  if (typeof b.allowEmpty === 'boolean') {
    if ((await hostCmd(['sh', '-c', 'command -v authselect && authselect current'])).code === 0) await hostCmd(['authselect', b.allowEmpty ? 'disable-feature' : 'enable-feature', 'without-nullok'], 60_000);
    else for (const f of PAM_AUTH) {
      const t = await hostRead(f);
      if (t == null || !(await hostStat(f))) continue;
      const n = setNullok(t, b.allowEmpty);
      if (n !== t) await hostWrite(f, n);
    }
  }
  if (typeof b.showLastLogin === 'boolean' && (await effectiveConfig())) await changeSshdConfig((t) => setDirectives(t, { PrintLastLog: b.showLastLogin ? 'yes' : 'no' }));
  return loginPolicy();
}

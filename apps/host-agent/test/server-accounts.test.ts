// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { parseLast, parseLastlog, parseWho } from '../src/settings/accounts/logins.js';
import { parseShadow } from '../src/settings/accounts/passwd.js';
import { setConf, setLoginDef, setNullok } from '../src/settings/accounts/policy.js';
import { parseSudoers } from '../src/settings/accounts/sudoers.js';

describe('shadow', () => {
  it('keeps status, never the hash', () => {
    const now = Date.parse('2026-09-26T00:00:00Z');
    const s = parseShadow('root:*:20500:0:99999:7:::\nalice:$y$j9T$abc$def:0:0:90:7:::\nbob:!$6$x$y:20000:0:99999:7::20400:\nnopw::20500:0:99999:7:::\n', now);
    expect(s.get('root')).toMatchObject({ locked: false, noPassword: true, maxDays: null });
    expect(s.get('alice')).toMatchObject({ locked: false, mustChange: true, maxDays: 90, changedAt: null });
    // Locked with a real hash: the password exists, it is switched off.
    expect(s.get('bob')).toMatchObject({ locked: true, expired: true, noPassword: false });
    expect(parseShadow('svc:!:20500::::::\nsvc2:!!:20500::::::\n', now).get('svc')?.noPassword).toBe(true);
    expect(s.get('nopw')?.noPassword).toBe(true);
    expect(JSON.stringify([...s.values()])).not.toContain('$');
  });
});

describe('logins', () => {
  it('reads last -F, lastlog and who in the host zone', () => {
    const last = parseLast('root     pts/0        192.0.2.2        Sat Sep 26 09:43:22 2026   gone - no logout\nroot     tty1                          Fri Sep 25 08:00:00 2026 - Fri Sep 25 09:00:00 2026  (01:00)\nreboot   system boot  6.8.0            Fri Sep 25 07:59:00 2026   still running\nalice    tty1                          Thu Sep 24 10:00:00 2026 - down\n\nwtmp begins Sat Sep 19 09:43:22 2026\n', 'Asia/Tokyo');
    expect(last.get('root')).toEqual({ at: '2026-09-26T00:43:22.000Z', from: '192.0.2.2' });
    expect(last.get('alice')).toEqual({ at: '2026-09-24T01:00:00.000Z', from: 'tty1' });
    expect(last.has('reboot')).toBe(false);
    const ll = parseLastlog('Username         Port     From             Latest\nroot             pts/0    10.0.0.5         Sat Sep 26 09:43:22 +0000 2026\nbin                                        **Never logged in**\n');
    expect(ll.get('root')).toEqual({ at: '2026-09-26T09:43:22.000Z', from: '10.0.0.5' });
    expect(ll.has('bin')).toBe(false);
    const who = parseWho('root     pts/0        2026-09-26 09:43 (192.0.2.2)\nalice    tty1         2026-09-26 08:00\nbob      :0           2026-09-26 07:00 (:0)\n', 'UTC');
    expect(who.map((w) => [w.user, w.kind, w.from])).toEqual([
      ['root', 'ssh', '192.0.2.2'],
      ['alice', 'console', null],
      ['bob', 'graphical', null],
    ]);
    expect(who[0]!.since).toBe('2026-09-26T09:43:00.000Z');
  });
});

describe('sudoers', () => {
  it('finds sudo groups, users, NOPASSWD and Defaults', () => {
    const r = parseSudoers('Defaults\tenv_reset\nDefaults\ttimestamp_timeout=5, logfile="/var/log/sudo.log"\nroot\tALL=(ALL:ALL) ALL\n%admin ALL=(ALL) ALL\n%sudo\tALL=(ALL:ALL) ALL\n# %wheel ALL=(ALL) ALL\n@includedir /etc/sudoers.d\ndeploy ALL=(ALL) NOPASSWD: ALL\n%ops ALL=(ALL) NOPASSWD: ALL\nUser_Alias ADMINS = a, b\n%backup ALL=(root) /usr/bin/rsync\n');
    expect(r).toEqual({ groups: ['admin', 'sudo', 'ops'], users: ['root', 'deploy'], nopasswdGroups: ['ops'], timeout: 5, logFile: '/var/log/sudo.log' });
  });
});

describe('policy files', () => {
  it('sets key = value lines and never touches comments in login.defs', () => {
    expect(setConf('# minlen = 8\n', 'minlen', '12')).toBe('# minlen = 8\nminlen = 12\n');
    expect(setConf('minlen = 8\nminclass = 3\n', 'minclass', null)).toBe('minlen = 8\n');
    const defs = '#PASS_MIN_LEN\n#PASS_MAX_LEN\nPASS_MAX_DAYS\t99999\nPASS_MIN_DAYS\t0\n';
    expect(setLoginDef(defs, 'PASS_MAX_DAYS', 90)).toBe('#PASS_MIN_LEN\n#PASS_MAX_LEN\nPASS_MAX_DAYS\t90\nPASS_MIN_DAYS\t0\n');
    expect(setLoginDef('#PASS_MIN_LEN\n', 'PASS_MIN_LEN', 12)).toBe('#PASS_MIN_LEN\nPASS_MIN_LEN\t12\n');
  });
  it('toggles nullok on pam_unix auth lines only', () => {
    const pam = 'auth\t[success=1 default=ignore]\tpam_unix.so nullok\npassword\t[success=1 default=ignore]\tpam_unix.so obscure yescrypt\n';
    const off = setNullok(pam, false);
    expect(off).toBe('auth\t[success=1 default=ignore]\tpam_unix.so\npassword\t[success=1 default=ignore]\tpam_unix.so obscure yescrypt\n');
    expect(setNullok(off, true)).toBe(pam);
  });
});

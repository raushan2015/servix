// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { parseJailStatus } from '../src/settings/security/fail2ban.js';
import { accessOf, patternMatch } from '../src/settings/ssh/access.js';
import { parseSshdT } from '../src/settings/ssh/effective.js';
import { countFailed } from '../src/settings/ssh/failed-logins.js';
import { validRange } from '../src/settings/ssh/ip-rules.js';
import { keysPath, parseKeyLine } from '../src/settings/ssh/keys.js';
import { parseGroups, parsePasswd, uidMin } from '../src/settings/accounts/passwd.js';
import { parseSsPeers } from '../src/settings/ssh/sessions.js';
import { BEGIN, includes, managedValues, OFF, readMatchBlock, setDirectives, setSubsystem, toggleAdditive, writeMatchBlock } from '../src/settings/ssh/sshd-config.js';
import { prettyVersion } from '../src/settings/ssh/status.js';

const ED = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPf6BSY4fIJo0+GztsPdy3T/9CHmK0u5Zhrvpo7SKFzy test@servix';
const RSA = 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABgQCfPAfWowv4KY7NAZAmd0+mgLbmInPT4u1sp1WD37qKktJxmauF7mjG4FAjNdqEG/jX/luMVcXngolCH+APxtdzzhB7MaE5CmMYj1Y11CPK6b1+FLNr1a+wovDjLa+qV8ioBIjOCzlN/rtORyPCCmQDl50R/WY3C5p1HvFKMaDliNQcCduswhDt7aCXciPUk7UQ9hqWdkqsP+bykCMSHuA6ZiuK/Y7ty3tMV+lPkVA+nQ2l+V3T0SU5vWXf4wBQft7PZgZzWnH2fXc/WlvVByyMqScnMDvLz8tLpEXAadirrwaFAUSUHF7cc7G2o2IQLnD9TKU8inhGzKCHCmK+r2SetMhg8Wu+MkJsIHYB8BnbhaNKa4/p5Q7kwC7oDeREDfpx31DuoLupIUF05oFtO6ewWUcAFlNsuGK6ySQ1ZhLEeoBQVIJDlrAumNcJlUNah2LaMQ7WTqWld86RuFIVSn/RXupWTxqYzBLgqVEir0qv4EoyKx65nZWTDeeG2c/euZU= rsa@test';

const UBUNTU = `# This is the sshd server system-wide configuration file.

Include /etc/ssh/sshd_config.d/*.conf

#Port 22
Port 22
KbdInteractiveAuthentication no
UsePAM yes
Subsystem\tsftp\t/usr/lib/openssh/sftp-server

Match User backup
    Port 2200
    X11Forwarding no
`;

describe('sshd_config editing', () => {
  it('puts Servix settings first and switches off other Port lines outside Match', () => {
    const out = setDirectives(UBUNTU, { Port: '2222', PasswordAuthentication: 'no' });
    const lines = out.split('\n');
    expect(lines[0]).toBe('# This is the sshd server system-wide configuration file.');
    expect(lines.indexOf(BEGIN)).toBeLessThan(lines.findIndex((l) => l.startsWith('Include')));
    expect(out).toContain(`${OFF}Port 22`);
    expect(out).toContain('    Port 2200');
    expect([...managedValues(out)]).toEqual([
      ['port', ['2222']],
      ['passwordauthentication', ['no']],
    ]);
    // Changing again replaces the block; removing Port brings the old line back.
    const again = setDirectives(out, { Port: null });
    expect(again.split(BEGIN).length).toBe(2);
    expect(again).toContain('\nPort 22\n');
    expect(again).not.toContain(OFF);
    expect(setDirectives(again, { PasswordAuthentication: null })).toBe(UBUNTU);
  });
  it('writes one line per value and handles files without a header', () => {
    expect(setDirectives('Port 22\n', { ListenAddress: ['10.0.0.1', '10.0.0.2'] })).toBe(`${BEGIN}\nListenAddress 10.0.0.1\nListenAddress 10.0.0.2\n# END SERVIX\n\nPort 22\n`);
  });
  it('round-trips the Match block (SFTP, allow list, block list)', () => {
    const state = { sftp: { group: 'sftponly', chroot: '/srv/sftp/%u', allowWrite: false, maxSessions: 5 }, allowed: [{ address: '192.168.1.0/24', description: 'Local Network' }], blocked: [{ address: '203.0.113.9', description: '' }] };
    const out = writeMatchBlock(UBUNTU, state);
    expect(out).toContain('Match Address *,!192.168.1.0/24,!127.0.0.1,!::1\n    DenyUsers *');
    expect(out).toContain('Match Address 203.0.113.9\n    DenyUsers *');
    expect(out).toContain('    ForceCommand internal-sftp -R');
    expect(readMatchBlock(out)).toEqual(state);
    expect(writeMatchBlock(out, { sftp: null, allowed: [], blocked: [] })).toBe(UBUNTU);
  });
  it('turns the sftp subsystem off and on', () => {
    const off = setSubsystem(UBUNTU, false);
    expect(off).toContain(`${OFF}Subsystem`);
    expect(setSubsystem(off, true)).toBe(UBUNTU);
    const none = setSubsystem('Port 22\nMatch User x\n  X11Forwarding no\n', true);
    expect(none).toBe('Port 22\nSubsystem sftp internal-sftp\nMatch User x\n  X11Forwarding no\n');
  });
  it('handles included files', () => {
    expect(includes(UBUNTU)).toEqual(['/etc/ssh/sshd_config.d/*.conf']);
    const t = toggleAdditive('Port 2022\nPasswordAuthentication yes\n', new Set(['port']));
    expect(t).toBe(`${OFF}Port 2022\nPasswordAuthentication yes\n`);
    expect(toggleAdditive(t, new Set())).toBe('Port 2022\nPasswordAuthentication yes\n');
  });
});

describe('sshd -T and status', () => {
  it('parses the effective configuration', () => {
    const c = parseSshdT('port 2222\nport 22\nlistenaddress [::]:22\nlistenaddress 0.0.0.0:22\npasswordauthentication no\npubkeyauthentication yes\npermitrootlogin without-password\nkbdinteractiveauthentication no\nusepam yes\nmaxauthtries 4\nmaxsessions 10\ndenyusers bob\ndenyusers eve@10.*\nauthorizedkeysfile .ssh/authorized_keys .ssh/authorized_keys2\n');
    expect(c).toMatchObject({ ports: [2222, 22], listenAddresses: ['::', '0.0.0.0'], passwordAuthentication: false, permitRootLogin: 'prohibit-password', usePam: true, maxAuthTries: 4, denyUsers: ['bob', 'eve@10.*'], authorizedKeysFile: '.ssh/authorized_keys' });
    expect(parseSshdT('usepam yes').usePam).toBe(true);
    expect(parseSshdT('port 22').usePam).toBeNull();
    expect(prettyVersion('OpenSSH_9.6p1 Ubuntu-3ubuntu13.19, OpenSSL 3.0.13 30 Jan 2024')).toBe('OpenSSH 9.6p1 (Ubuntu)');
    expect(prettyVersion('OpenSSH_9.9p1, OpenSSL 3.3.2 3 Sep 2024')).toBe('OpenSSH 9.9p1');
  });
});

describe('authorized keys', () => {
  it('fingerprints like ssh-keygen -l', () => {
    expect(parseKeyLine(ED)).toMatchObject({ type: 'ssh-ed25519', label: 'ED25519', fingerprint: 'SHA256:t/CuFWbUfbYTLhG4ISK2aPI1vWxcwl2ApMiw6JXPSJg', comment: 'test@servix', options: null });
    expect(parseKeyLine(RSA)).toMatchObject({ label: 'RSA 3072', fingerprint: 'SHA256:A6Igl56fBhjL+7MpWHTobG//z/JnmDhIkSjPwcnemK0' });
    expect(parseKeyLine(`from="10.0.0.0/8",no-pty ${ED}`)).toMatchObject({ options: 'from="10.0.0.0/8",no-pty', comment: 'test@servix' });
    expect(parseKeyLine('command="echo a b",no-pty ' + ED)?.options).toBe('command="echo a b",no-pty');
    expect(parseKeyLine('# comment')).toBeNull();
    expect(parseKeyLine('ssh-ed25519 AAAAB3NzaC1yc2EAAAADAQAB bad')).toBeNull();
  });
  it('expands AuthorizedKeysFile', () => {
    const u = { name: 'bob', home: '/home/bob', uid: 1001 };
    expect(keysPath('.ssh/authorized_keys', u)).toBe('/home/bob/.ssh/authorized_keys');
    expect(keysPath('/etc/ssh/keys/%u', u)).toBe('/etc/ssh/keys/bob');
    expect(keysPath('%h/.ssh/k_%U', u)).toBe('/home/bob/.ssh/k_1001');
    expect(keysPath('none', u)).toBeNull();
  });
});

describe('users, access and sessions', () => {
  const groups = parseGroups('root:x:0:\nsudo:x:27:alice\nsftponly:x:998:carol\nalice:x:1000:\ncarol:x:1002:\n');
  const users = parsePasswd('root:x:0:0:root:/root:/bin/bash\nalice:x:1000:1000::/home/alice:/bin/bash\ncarol:x:1002:1002::/home/carol:/usr/sbin/nologin\nsvc:x:997:997::/var/lib/svc:/usr/sbin/nologin\n', groups);
  const cfg = parseSshdT('port 22\npasswordauthentication yes\npubkeyauthentication yes\npermitrootlogin prohibit-password\n');
  it('reads passwd and group', () => {
    expect(users.find((u) => u.name === 'alice')?.groups).toEqual(['alice', 'sudo']);
    expect(uidMin('UID_MIN 500\n')).toBe(500);
    expect(uidMin('')).toBe(1000);
  });
  it('works out SSH access', () => {
    const sftp = { group: 'sftponly', enabled: true };
    const a = (name: string, c = cfg) => accessOf(users.find((u) => u.name === name)!, c, sftp, 0);
    expect([a('root').access, a('root').reason]).toEqual(['enabled', 'Keys only']);
    expect(a('alice').access).toBe('enabled');
    expect(a('carol').access).toBe('sftp');
    expect(a('svc').reason).toBe('No login shell');
    expect(a('alice', { ...cfg, denyUsers: ['al*'] }).reason).toBe('Denied (DenyUsers)');
    expect(a('alice', { ...cfg, allowGroups: ['admins'] }).reason).toBe('Not in AllowGroups');
    expect(a('root', { ...cfg, permitRootLogin: 'no' }).access).toBe('disabled');
    expect(patternMatch('ali?e@10.*', 'alice')).toBe(true);
  });
  it('maps ss peers to pids', () => {
    const m = parseSsPeers('0      0      192.168.1.10:22       192.168.1.50:58478 users:(("sshd",pid=877,fd=3),("sshd",pid=880,fd=3))\n0 0 [::ffff:10.0.0.1]:22 [::ffff:10.0.0.9]:5000 users:(("sshd",pid=9,fd=4))\n');
    expect(m.get(877)).toEqual({ ip: '192.168.1.50', port: 58478 });
    expect(m.get(880)?.ip).toBe('192.168.1.50');
    expect(m.get(9)).toEqual({ ip: '10.0.0.9', port: 5000 });
  });
  it('validates ranges', () => {
    expect(validRange('192.168.1.0/24')).toBe(true);
    expect(validRange('2001:db8::/32')).toBe(true);
    expect(validRange('192.168.1.0/33')).toBe(false);
    expect(validRange('*')).toBe(false);
  });
});

describe('logs and Fail2ban', () => {
  it('counts failed logins once across journal and syslog copies', () => {
    const now = Date.parse('2026-09-22T12:00:00Z');
    const text = [
      '2026-09-22T10:00:00+0000 host sshd[1]: Failed password for root from 1.2.3.4 port 5 ssh2',
      '2026-09-22T10:00:00+0000 host sshd[1]: Failed password for root from 1.2.3.4 port 5 ssh2',
      '2026-09-22T11:00:00+0000 host sshd[2]: Invalid user admin from 5.6.7.8 port 9',
      '2026-09-22T11:00:00+0000 host sshd[3]: Accepted publickey for root from 1.2.3.4 port 7 ssh2',
      '2026-09-20T11:00:00+0000 host sshd[4]: Failed password for root from 1.2.3.4 port 5 ssh2',
    ].join('\n');
    expect(countFailed(text, now - 86_400_000)).toBe(2);
  });
  it('parses jail status', () => {
    const s = 'Status for the jail: sshd\n|- Filter\n|  |- Currently failed:\t1\n|  |- Total failed:\t9\n`- Actions\n   |- Currently banned:\t2\n   |- Total banned:\t7\n   `- Banned IP list:\t203.0.113.7 198.51.100.2\n';
    expect(parseJailStatus(s)).toEqual({ failed: 1, banned: ['203.0.113.7', '198.51.100.2'], totalBanned: 7 });
  });
});

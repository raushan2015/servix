// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { securityChecks } from '../src/settings/security/audit.js';
import { parseRichRule, parseZone, richRule } from '../src/settings/security/firewall/firewalld.js';
import { parseServices, serviceLabel } from '../src/settings/security/firewall/services.js';
import { parseUfwRule, parseUfwStatus, ufwArgs } from '../src/settings/security/firewall/ufw.js';
import { jailSections, parseBanTimes } from '../src/settings/security/jails.js';
import { parseAaFiles, parseAaProfiles } from '../src/settings/security/mac.js';
import { parseListening } from '../src/settings/security/ports.js';

const names = parseServices('ssh\t\t22/tcp\t\t\t# SSH Remote Login Protocol\nhttp\t\t80/tcp\t\twww\nhttps\t\t443/tcp\nhttps\t\t443/udp\ndomain\t\t53/udp\n');

describe('ufw', () => {
  it('parses show-added rules', () => {
    expect(parseUfwRule("ufw allow 22/tcp comment 'SSH Access'", names)).toMatchObject({ id: 'allow 22/tcp', action: 'allow', direction: 'in', protocol: 'tcp', port: '22', service: 'SSH', source: null, description: 'SSH Access' });
    expect(parseUfwRule('ufw allow from 192.168.1.0/24 to any port 32400', names)).toMatchObject({ action: 'allow', port: '32400', protocol: 'any', source: '192.168.1.0/24' });
    expect(parseUfwRule('ufw deny from 203.0.113.10', names)).toMatchObject({ action: 'deny', port: null, source: '203.0.113.10' });
    expect(parseUfwRule('ufw allow out on eth0', names)).toMatchObject({ direction: 'out', description: 'on eth0' });
    expect(parseUfwRule('ufw limit 22/tcp', names)?.action).toBe('limit');
    expect(parseUfwRule("ufw allow 80 comment 'it''s web'", names)?.service).toBe('HTTP');
    expect(parseUfwRule('Added user rules (see ...):', names)).toBeNull();
  });
  it('builds rule arguments that parse back', () => {
    const r = { action: 'deny' as const, direction: 'in' as const, protocol: 'tcp' as const, port: '8000:8100', source: '10.0.0.0/8', description: "Bob's lab" };
    const args = ufwArgs(r);
    expect(args).toBe("deny in from 10.0.0.0/8 to any port 8000:8100 proto tcp comment 'Bob'\\''s lab'");
    expect(parseUfwRule(`ufw ${args}`, names)).toMatchObject({ action: 'deny', port: '8000:8100', source: '10.0.0.0/8', protocol: 'tcp' });
    expect(parseUfwStatus('Status: active\nLogging: on (low)\nDefault: deny (incoming), allow (outgoing), disabled (routed)\n')).toEqual({ active: true, incoming: 'deny', outgoing: 'allow' });
  });
});

describe('firewalld', () => {
  it('parses a zone and rich rules', () => {
    const z = parseZone('public (active)\n  target: default\n  interfaces: eth0\n  services: cockpit dhcpv6-client ssh\n  ports: 32400/tcp 8080/tcp\n  rich rules: \n\trule family="ipv4" source address="203.0.113.10" drop\n\trule family="ipv4" source address="10.0.0.0/8" port port="5432" protocol="tcp" accept\n');
    expect(z).toMatchObject({ zone: 'public', target: 'default', services: ['cockpit', 'dhcpv6-client', 'ssh'], ports: ['32400/tcp', '8080/tcp'] });
    expect(z.richRules).toHaveLength(2);
    expect(parseRichRule(z.richRules[0]!, names)).toMatchObject({ action: 'deny', source: '203.0.113.10', port: null });
    expect(parseRichRule(z.richRules[1]!, names)).toMatchObject({ action: 'allow', source: '10.0.0.0/8', port: '5432', protocol: 'tcp' });
    expect(richRule({ action: 'reject', protocol: 'udp', port: '53', source: '2001:db8::/32' })).toBe('rule family="ipv6" source address="2001:db8::/32" port port="53" protocol="udp" reject');
  });

  it('keeps an empty field empty (the next line is not its value)', () => {
    const z = parseZone('public (default, active)\n  target: default\n  services: \n  ports: \n  protocols: \n  forward: yes\n  rich rules: \n');
    expect(z).toMatchObject({ services: [], ports: [], richRules: [] });
  });
});

describe('services, ports, fail2ban, apparmor', () => {
  it('names ports from /etc/services', () => {
    expect(serviceLabel(names, '443', 'tcp')).toBe('HTTPS');
    expect(serviceLabel(names, '53', 'tcp')).toBe('domain');
    expect(serviceLabel(names, '32400', 'tcp')).toBeNull();
  });
  it('reads listening sockets', () => {
    const p = parseListening('tcp   LISTEN 0      4096         0.0.0.0:22        0.0.0.0:*    users:(("sshd",pid=1,fd=3))\ntcp   LISTEN 0      511        127.0.0.1:5432      0.0.0.0:*    users:(("postgres",pid=2,fd=5))\ntcp   LISTEN 0      4096            [::]:22           [::]:*    users:(("sshd",pid=1,fd=4))\nudp   UNCONN 0      0      127.0.0.53%lo:53        0.0.0.0:*    users:(("systemd-resolve",pid=3,fd=13))\n');
    expect(p.map((x) => [x.protocol, x.port, x.public, x.process])).toEqual([
      ['tcp', 22, true, 'sshd'],
      ['udp', 53, false, 'systemd-resolve'],
      ['tcp', 5432, false, 'postgres'],
    ]);
  });
  it('reads jails and ban times', () => {
    expect(jailSections('[INCLUDES]\nbefore = paths.conf\n[DEFAULT]\nx=1\n[sshd]\nport=ssh\n[nginx-http-auth]\n')).toEqual(['sshd', 'nginx-http-auth']);
    const t = parseBanTimes('203.0.113.50 \t2026-09-26 10:25:54 + 3600 = 2026-09-26 11:25:54\n198.51.100.2 \t2026-09-26 09:00:00 + -1 = 9999-12-31 23:59:59\n', 'UTC');
    expect(t.get('203.0.113.50')).toEqual({ at: '2026-09-26T10:25:54.000Z', until: '2026-09-26T11:25:54.000Z' });
  });
  it('reads AppArmor profiles and their files', () => {
    expect([...parseAaProfiles('docker-default (enforce)\n/usr/sbin/smbd (complain)\nunconfined-thing (unconfined)\n')]).toEqual([
      ['docker-default', 'enforce'],
      ['/usr/sbin/smbd', 'complain'],
      ['unconfined-thing', 'unconfined'],
    ]);
    expect(parseAaFiles('/etc/apparmor.d/usr.sbin.smbd:/usr/sbin/smbd flags=(complain) {\n/etc/apparmor.d/lsb_release:profile lsb_release {\n').get('lsb_release')).toBe('/etc/apparmor.d/lsb_release');
  });
});

describe('security audit', () => {
  it('rates each area', () => {
    const checks = securityChecks({
      firewall: { backend: 'ufw', installed: true, active: false, manageable: true, defaultIncoming: 'deny', defaultOutgoing: 'allow', rules: [], raw: null, dockerBypass: false, packageManager: null },
      fail2ban: { installed: true, running: true, jails: [{ name: 'sshd', enabled: true, banned: 0, totalBanned: 0, failed: 0, maxRetry: 5, banTimeMin: 60, findTimeMin: 10 }], available: [], banned: [], defaults: { banTimeMin: null, findTimeMin: null, maxRetry: null, ignoreIp: [] }, packageManager: null },
      mac: { kind: 'apparmor', enabled: true, mode: 'enforce', profiles: [{ name: 'x', mode: 'enforce', description: '', file: null }], tools: true, policy: null },
      ssh: { ports: [22], listenAddresses: [], passwordAuthentication: false, pubkeyAuthentication: true, permitRootLogin: 'no', permitEmptyPasswords: false, challengeResponse: false, usePam: true, maxAuthTries: 3, maxSessions: 10, allowUsers: [], denyUsers: [], allowGroups: [], denyGroups: [], authorizedKeysFile: '' },
      policy: { minLength: 12, complexity: true, qualityEnforced: true, maxDays: 90, lockoutAttempts: 5, lockoutMinutes: 15, lockoutEnforced: true, allowEmpty: false, showLastLogin: true },
      ports: [{ protocol: 'tcp', address: '0.0.0.0', port: 22, process: 'sshd', public: true }],
      updates: 0,
    });
    expect(Object.fromEntries(checks.map((c) => [c.id, `${c.status}:${c.value}`]))).toEqual({ firewall: 'bad:Inactive', fail2ban: 'good:Active', mac: 'good:Enforcing', ssh: 'good:Secure', root: 'good:Disabled', password: 'good:Strong', ports: 'warn:1 open', updates: 'good:Up to date' });
  });
});

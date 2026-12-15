// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { unitFile } from '../src/settings/services/custom.js';
import { isProtected } from '../src/settings/services/init.js';
import { parseRcStatus, scriptPidfile, statusFromCode } from '../src/settings/services/scripts.js';
import { parseShow, parseSystemdServices, stateOf } from '../src/settings/services/systemd.js';
import { checkOverride } from '../src/settings/services/override.js';
import { parseStat } from '../src/settings/services/proc.js';

describe('systemd', () => {
  it('merges loaded units, unit files and descriptions', () => {
    const units = 'ssh.service              loaded    active   running OpenBSD Secure Shell server\ncron.service             loaded    active   running Regular background program processing daemon\nnginx.service            loaded    failed   failed  A high performance web server\nsnapd.seeded.service     loaded    active   exited  Wait until snapd is fully seeded\nfoo.service              not-found inactive dead    foo.service\ngetty@tty1.service       loaded    active   running Getty on tty1\n';
    const files = 'ssh.service                  enabled         enabled\ncron.service                 enabled         enabled\nnginx.service                disabled        enabled\nsnapd.seeded.service         enabled         enabled\nmysql.service                disabled        enabled\ngetty@.service               enabled         enabled\nsystemd-journald.service     static          -\n';
    const descs = 'Id=mysql.service\nDescription=MySQL Community Server\n\nId=systemd-journald.service\nDescription=Journal Service\n';
    const s = parseSystemdServices(units, files, descs);
    expect(s.map((x) => [x.name, x.state, x.startup])).toEqual([
      ['cron', 'running', 'enabled'],
      ['getty@tty1', 'running', 'indirect'],
      ['mysql', 'stopped', 'disabled'],
      ['nginx', 'failed', 'disabled'],
      ['snapd.seeded', 'exited', 'enabled'],
      ['ssh', 'running', 'enabled'],
      ['systemd-journald', 'stopped', 'static'],
    ]);
    expect(s.find((x) => x.name === 'mysql')?.description).toBe('MySQL Community Server');
    expect(stateOf('activating', 'start')).toBe('running');
    expect(parseShow('MainPID=1234\nExecStart={ path=/usr/sbin/sshd ; argv[]=/usr/sbin/sshd -D ; }\n')).toMatchObject({ MainPID: '1234' });
  });
});

describe('init scripts', () => {
  it('maps LSB codes and rc-status', () => {
    expect([0, 1, 3, 4].map(statusFromCode)).toEqual(['running', 'failed', 'stopped', 'unknown']);
    const m = parseRcStatus(' sshd                                     [  started  ]\n crond                                    [  stopped  ]\n nginx                                    [  crashed  ]\nRunlevel: default\n');
    expect([...m]).toEqual([
      ['sshd', 'running'],
      ['crond', 'stopped'],
      ['nginx', 'failed'],
    ]);
  });
  it('protects what Servix and the server need', () => {
    expect(['docker', 'dbus', 'systemd-journald', 'getty@tty1', 'NetworkManager'].every(isProtected)).toBe(true);
    expect(['ssh', 'nginx', 'cron'].some(isProtected)).toBe(false);
  });
});

describe('custom services', () => {
  it('writes a complete unit', () => {
    const u = unitFile({ description: 'My API', execStart: '/usr/bin/node /srv/api/index.js', workingDirectory: '/srv/api', user: 'app', environment: ['NODE_ENV=production', 'GREETING=hello world'], restart: 'on-failure', after: '' });
    expect(u).toContain('ExecStart=/usr/bin/node /srv/api/index.js\n');
    expect(u).toContain('Environment="GREETING=hello world"\n');
    expect(u).toContain('After=network-online.target\n');
    expect(u).toContain('WantedBy=multi-user.target');
    expect(u.split('\n')[0]).toMatch(/^# Managed by Servix/);
  });
});

describe('overrides', () => {
  it('accepts drop-ins and rejects stray lines', () => {
    expect(checkOverride('[Service]\nEnvironment=A=1\n# note\nExecStart=\nExecStart=/usr/bin/x \\\n  --flag\n')).toBeNull();
    expect(checkOverride('Environment=A=1')).toMatch(/Section/);
    expect(checkOverride('[Service]\nrm -rf /')).toMatch(/Line 2/);
  });
});

describe('/proc', () => {
  it('reads CPU ticks, threads and start time from stat (names with spaces and parens)', () => {
    const stat = '1234 (my (odd) name) S 1 1234 1234 0 -1 4194560 100 0 0 0 250 50 0 0 20 0 7 0 98765 1000000 200 18446744073709551615';
    expect(parseStat(stat)).toEqual({ ticks: 300, threads: 7, start: 98765 });
  });
});

describe('init script pid files', () => {
  it('fills in the variables a script defines', () => {
    expect(scriptPidfile('NAME=redis-server\nRUNDIR=/run/redis\nPIDFILE=$RUNDIR/${NAME}.pid\n')).toBe('/run/redis/redis-server.pid');
    expect(scriptPidfile('pidfile="/run/sshd.pid"')).toBe('/run/sshd.pid');
    expect(scriptPidfile('PIDFILE=$(cat /etc/x)')).toBe('');
  });
});

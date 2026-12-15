// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { removeShellVar, setShellVar, shellVars } from '../src/settings/shell-vars.js';
import { rewriteHosts } from '../src/settings/system/identity.js';
import { readServerLines, serverDirectives, silencedDefaults, writeServerLines } from '../src/settings/time/ntp.js';
import { chronySources, ntpqPeers, timesyncdServer } from '../src/settings/time/sync-overview.js';

describe('system settings parsers', () => {
  it('renames the host in /etc/hosts and adds the Debian 127.0.1.1 line when missing', () => {
    const hosts = '127.0.0.1\tlocalhost\n127.0.1.1\told.lan old # keep\n192.168.1.100 old nas\n';
    expect(rewriteHosts(hosts, 'old', 'new', 'home.lan')).toBe('127.0.0.1\tlocalhost\n127.0.1.1\tnew.home.lan new # keep\n192.168.1.100\tnew.home.lan new nas\n');
    expect(rewriteHosts('127.0.0.1 localhost\n', 'old', 'new', '')).toBe('127.0.0.1 localhost\n127.0.1.1\tnew\n');
  });

  it('edits KEY=value files in place', () => {
    const t = '# comment\nLANG=C.UTF-8\nexport LANGUAGE="en:de"\n';
    expect(shellVars(t)).toEqual({ LANG: 'C.UTF-8', LANGUAGE: 'en:de' });
    expect(setShellVar(t, 'LANG', 'en_US.UTF-8')).toBe('# comment\nLANG="en_US.UTF-8"\nexport LANGUAGE="en:de"\n');
    expect(removeShellVar(t, 'LANGUAGE')).toBe('# comment\nLANG=C.UTF-8\n');
    expect(shellVars(setShellVar('', 'X', 'a "b" $c'))).toEqual({ X: 'a "b" $c' });
  });

  it('keeps NTP servers in a marked block and silences other server lines', () => {
    const conf = 'driftfile /var/lib/chrony/drift\npool 2.debian.pool.ntp.org iburst\nmakestep 1 3\n';
    const next = writeServerLines(conf, ['server', 'pool'], [{ address: 'pool.ntp.org', enabled: true }, { address: 'ntp.nict.jp', enabled: false }], (s) => `server ${s} iburst`);
    expect(next).toContain('#servix-off pool 2.debian.pool.ntp.org iburst');
    expect(next).toContain('server pool.ntp.org iburst');
    expect(next).toContain('#servix-off server ntp.nict.jp iburst');
    expect(readServerLines(next, ['server', 'pool'])).toEqual([
      { address: 'pool.ntp.org', enabled: true },
      { address: 'ntp.nict.jp', enabled: false },
    ]);
    // Writing again replaces the block instead of adding a second one.
    expect(writeServerLines(next, ['server', 'pool'], [{ address: 'time.google.com', enabled: true }], (s) => `server ${s} iburst`).match(/BEGIN SERVIX NTP/g)).toHaveLength(1);
  });

  it('keeps the options of servers it already knows (NTS, maxsources) and offers the shipped ones as defaults', () => {
    const kw = ['server', 'pool'];
    const shipped = 'pool 1.ntp.ubuntu.com iburst maxsources 1 nts prefer\n#pool ntp.ubuntu.com        iburst maxsources 4\n';
    const conf = 'pool 2.debian.pool.ntp.org iburst maxsources 2\nmakestep 1 3\n';
    const fromShipped = serverDirectives(shipped, kw);
    expect([...fromShipped.keys()]).toEqual(['1.ntp.ubuntu.com']);
    const list = [{ address: '2.debian.pool.ntp.org', enabled: true }, { address: '1.ntp.ubuntu.com', enabled: false }, { address: 'time.google.com', enabled: true }];
    const next = writeServerLines(conf, kw, list, (a) => fromShipped.get(a) ?? `server ${a} iburst`);
    const block = next.slice(next.indexOf('# BEGIN SERVIX NTP'));
    expect(block).toContain('\npool 2.debian.pool.ntp.org iburst maxsources 2\n');
    expect(block).toContain('\n#servix-off pool 1.ntp.ubuntu.com iburst maxsources 1 nts prefer\n');
    expect(block).toContain('\nserver time.google.com iburst\n');
    expect(silencedDefaults(conf, kw)).toEqual([]);
    // Only what was silenced outside the block is a default: the block's own disabled entry is not.
    expect(silencedDefaults(next, kw)).toEqual(['2.debian.pool.ntp.org']);
    // Writing the defaults back restores the shipped line as it was.
    expect(writeServerLines(next, kw, [{ address: '2.debian.pool.ntp.org', enabled: true }], (a) => `server ${a}`)).toContain('\npool 2.debian.pool.ntp.org iburst maxsources 2\n# END SERVIX NTP');
  });

  it('reads chrony, ntpq and timesyncd server tables', () => {
    const chrony = [
      'MS Name/IP address         Stratum Poll Reach LastRx Last sample               ',
      '===============================================================================',
      '^+ 1.ntp.ubuntu.com              2  10   377   853  +3519us[+3343us] +/-  111ms',
      '^* 3.ntp.ubuntu.com              2   9   377    41  -1140us[-1317us] +/-  106ms',
      '^- ntp-bootstrap.ubuntu.com      2  10   377   14m  +1976us[+1800us] +/-  110ms',
      '^? down.example.com              0   6     0     -     +0ns[   +0ns] +/-    0ns',
    ].join('\n');
    const src = chronySources(chrony);
    expect(src.get('3.ntp.ubuntu.com')).toEqual({ state: '^*', stratum: 2, lastRx: '41 seconds ago', offsetMs: -1.317, nextS: 471, reachable: true });
    expect(src.get('1.ntp.ubuntu.com')).toMatchObject({ lastRx: '14 minutes ago', offsetMs: 3.343, nextS: 171 });
    expect(src.get('ntp-bootstrap.ubuntu.com')).toMatchObject({ state: '^-', lastRx: '14 minutes ago', nextS: null });
    expect(src.get('down.example.com')).toMatchObject({ state: '^?', lastRx: '—', offsetMs: 0, reachable: false });

    const ntpq = [
      '     remote           refid      st t when poll reach   delay   offset  jitter',
      '==============================================================================',
      '*162.159.200.1   10.50.9.6        3 u   33   64  377    2.154    0.000   0.210',
      '+133.243.238.164 .NICT.           1 u    -   64    1    9.716   -1.045   1.209',
    ].join('\n');
    const peers = ntpqPeers(ntpq);
    expect(peers.get('162.159.200.1')).toEqual({ state: '*', stratum: 3, lastRx: '33 seconds ago', offsetMs: 0, nextS: 31, reachable: true });
    expect(peers.get('133.243.238.164')).toMatchObject({ state: '+', lastRx: '—', offsetMs: -1.045, nextS: null });

    const ts = '       Server: 185.125.190.56 (ntp.ubuntu.com)\nPoll interval: 34min 8s (min: 32s; max 34min 8s)\n         Leap: normal\n      Version: 4\n      Stratum: 2\n    Reference: 11FD227B\n    Precision: 1us (-25)\nRoot distance: 762us (max: 5s)\n       Offset: +1.045ms\n        Delay: 9.716ms\n       Jitter: 1.209ms\n';
    expect(timesyncdServer(ts)).toEqual({ name: 'ntp.ubuntu.com', address: '185.125.190.56', stratum: 2, offsetMs: 1.045, delayMs: 9.716 });
    expect(timesyncdServer('       Server: n/a\n')).toMatchObject({ name: 'n/a' });
    expect(timesyncdServer('')).toBeNull();
  });
});

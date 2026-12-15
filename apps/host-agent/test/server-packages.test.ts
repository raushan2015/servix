// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { splitApk } from '../src/settings/packages/drivers/apk.js';
import { parseAptHistory, parseAptSim } from '../src/settings/packages/drivers/apt.js';
import { parseCheckUpdate, parseRpmLog } from '../src/settings/packages/drivers/dnf.js';
import { parsePacmanLog, parsePacmanSearch } from '../src/settings/packages/drivers/pacman.js';
import { isKernel } from '../src/settings/packages/drivers/types.js';
import { parseZyppHistory, zypperTable } from '../src/settings/packages/drivers/zypper.js';

describe('apt', () => {
  it('reads a simulated upgrade', () => {
    const u = parseAptSim('Reading package lists...\nInst libssl3t64 [3.0.13-0ubuntu3.4] (3.0.13-0ubuntu3.5 Ubuntu:24.04/noble-updates, Ubuntu:24.04/noble-security [amd64])\nInst linux-image-generic [6.8.0.45] (6.8.0.47 Ubuntu:24.04/noble-updates [amd64])\nInst newpkg (1.0 Debian:12/stable [all])\nConf libssl3t64 (3.0.13)');
    expect(u).toEqual([
      { name: 'libssl3t64', from: '3.0.13-0ubuntu3.4', to: '3.0.13-0ubuntu3.5', security: true, kernel: false },
      { name: 'linux-image-generic', from: '6.8.0.45', to: '6.8.0.47', security: false, kernel: true },
      { name: 'newpkg', from: null, to: '1.0', security: false, kernel: false },
    ]);
  });
  it('reads history.log, skipping automatic dependencies and collapsing big upgrades', () => {
    const log = `Start-Date: 2026-09-20  14:22:01
Commandline: apt-get install nginx
Install: nginx-common:amd64 (1.24.0-2, automatic), nginx:amd64 (1.24.0-2)
End-Date: 2026-09-20  14:22:09

Start-Date: 2026-09-21  03:14:00
Upgrade: a:amd64 (1, 2), b:amd64 (1, 2), c:amd64 (1, 2), d:all (1, 2)
Remove: old-kernel:amd64 (5.15.0)
End-Date: 2026-09-21  03:15:00`;
    const h = parseAptHistory(log, 'UTC');
    expect(h[0]).toMatchObject({ action: 'upgrade', package: '4 packages', version: null });
    expect(h[1]).toMatchObject({ action: 'remove', package: 'old-kernel', version: '5.15.0' });
    expect(h[2]).toEqual({ action: 'install', package: 'nginx', version: '1.24.0-2', ok: true, at: '2026-09-20T14:22:01.000Z' });
    expect(h).toHaveLength(3);
  });
});

describe('dnf / yum', () => {
  it('reads check-update rows and stops at obsoletes', () => {
    expect(parseCheckUpdate('\nkernel-core.x86_64    6.10.3-200.fc40   updates\nnginx.x86_64  1:1.26.1-1.fc40  updates\nObsoleting Packages\nfoo.noarch 1 updates')).toEqual([
      { name: 'kernel-core', to: '6.10.3-200.fc40', repo: 'updates' },
      { name: 'nginx', to: '1:1.26.1-1.fc40', repo: 'updates' },
    ]);
  });
  it('groups dnf.rpm.log lines per minute', () => {
    const h = parseRpmLog('2026-05-01T10:20:31+0000 SUBDEBUG Installed: nginx-1:1.26.1-1.fc40.x86_64\n2026-05-01T10:20:32+0000 SUBDEBUG Installed: nginx-core-1:1.26.1-1.fc40.x86_64\n2026-05-02T09:00:00+0000 SUBDEBUG Erase: htop-3.3.0-1.fc40.x86_64');
    expect(h[0]).toMatchObject({ action: 'remove', package: 'htop', version: '3.3.0-1.fc40' });
    expect(h.slice(1).map((o) => o.package)).toEqual(['nginx', 'nginx-core']);
  });
});

describe('zypper', () => {
  it('reads tables and history', () => {
    expect(zypperTable('S | Name  | Type    | Version\n--+-------+---------+--------\ni | nginx | package | 1.24\n')).toEqual([['i', 'nginx', 'package', '1.24']]);
    const h = parseZyppHistory('# 2026-05-01 10:20:31 nginx installed ok\n2026-05-01 10:20:31|install|nginx|1.24.0-1.1|x86_64|root@h|repo-oss|abc|\n2026-05-02 08:00:00|remove |htop|3.3.0|x86_64|root@h');
    expect(h.map((o) => [o.action, o.package])).toEqual([['remove', 'htop'], ['install', 'nginx']]);
  });
});

describe('pacman', () => {
  it('reads search results and the log', () => {
    expect(parsePacmanSearch('extra/nginx 1.26.1-1 [installed]\n    Lightweight HTTP server\nextra/nginx-mainline 1.27.0-1\n    Mainline')).toEqual([
      { name: 'nginx', version: '1.26.1-1', summary: 'Lightweight HTTP server', installed: true, installedVersion: '1.26.1-1' },
      { name: 'nginx-mainline', version: '1.27.0-1', summary: 'Mainline', installed: false, installedVersion: null },
    ]);
    const h = parsePacmanLog('[2026-05-01T10:20:31+0000] [ALPM] upgraded nginx (1.24-1 -> 1.26-1)\n[2026-05-01T10:20:31+0000] [PACMAN] Running pacman -Syu');
    expect(h).toEqual([{ action: 'upgrade', package: 'nginx', version: '1.26-1', ok: true, at: '2026-05-01T10:20:31.000Z' }]);
  });
});

describe('apk and kernels', () => {
  it('splits apk names with dashes', () => {
    expect(splitApk('py3-cryptography-42.0.5-r0')).toEqual({ name: 'py3-cryptography', version: '42.0.5-r0' });
  });
  it('knows kernel packages on each distro', () => {
    for (const k of ['linux-image-6.8.0-45-generic', 'linux-generic', 'kernel-core', 'kernel-default', 'linux', 'linux-lts', 'linux-virt']) expect(isKernel(k), k).toBe(true);
    for (const k of ['linux-base', 'kernelshark', 'util-linux']) expect(isKernel(k), k).toBe(false);
  });
});

import { aptKind, parseAptSources } from '../src/settings/packages/repos/apt.js';
import { parseApkRepos } from '../src/settings/packages/repos/apk.js';
import { parsePacmanConf } from '../src/settings/packages/repos/pacman.js';
import { parseRepoIni } from '../src/settings/packages/repos/rpm.js';

describe('apt repositories', () => {
  it('reads deb822 stanzas (multi-line inline keys, several URIs, Enabled: no)', () => {
    const text = `## comment
Types: deb
URIs: http://archive.ubuntu.com/ubuntu/
Suites: noble noble-updates
Components: main universe
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: http://security.ubuntu.com/ubuntu/
Suites: noble-security
Components: main
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: https://ppa.launchpadcontent.net/deadsnakes/ppa/ubuntu/
Suites: noble
Components: main
Enabled: no
Signed-By:
 -----BEGIN PGP PUBLIC KEY BLOCK-----
 .
 abc
 -----END PGP PUBLIC KEY BLOCK-----
`;
    const r = parseAptSources('/etc/apt/sources.list.d/ubuntu.sources', text);
    expect(r.map((e) => [e.repo.kind, e.repo.enabled, e.repo.suites.join(' '), e.repo.key, e.lines])).toEqual([
      ['official', true, 'noble noble-updates', '/usr/share/keyrings/ubuntu-archive-keyring.gpg', [1, 5]],
      ['security', true, 'noble-security', '/usr/share/keyrings/ubuntu-archive-keyring.gpg', [7, 11]],
      ['ppa', false, 'noble', 'inline', [13, 22]],
    ]);
  });
  it('reads one-line entries, commented ones as switched off', () => {
    const r = parseAptSources('/etc/apt/sources.list', '# Comment line\ndeb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu   noble stable\n# deb-src http://deb.debian.org/debian bookworm main\n');
    expect(r.map((e) => [e.repo.type, e.repo.kind, e.repo.enabled, e.repo.url, e.repo.key])).toEqual([
      ['deb', 'custom', true, 'https://download.docker.com/linux/ubuntu', '/etc/apt/keyrings/docker.asc'],
      ['deb-src', 'official', false, 'http://deb.debian.org/debian', null],
    ]);
    expect(aptKind('http://deb.debian.org/debian-security', ['bookworm-security'], null)).toBe('security');
  });
});

describe('other repositories', () => {
  it('reads .repo files (continued baseurl lines, enabled=0)', () => {
    const r = parseRepoIni('/etc/yum.repos.d/fedora.repo', '[fedora]\nname=Fedora $releasever\nmetalink=https://mirrors.fedoraproject.org/metalink?repo=fedora-$releasever\nenabled=1\n\n[my-app]\nname=My app\nbaseurl=https://repo.example.com/el9\n  https://mirror.example.com/el9\nenabled=0\ngpgkey=https://repo.example.com/key.asc\n');
    expect(r.map((e) => [e.repo.type, e.repo.kind, e.repo.enabled, e.repo.url, e.repo.key, e.lines])).toEqual([
      ['fedora', 'official', true, 'https://mirrors.fedoraproject.org/metalink?repo=fedora-$releasever', null, [0, 3]],
      ['my-app', 'official', false, 'https://repo.example.com/el9', 'https://repo.example.com/key.asc', [5, 10]],
    ]);
  });
  it('reads pacman.conf sections including commented ones, and apk lines', () => {
    const p = parsePacmanConf('[options]\nHoldPkg = pacman\n\n[core]\nInclude = /etc/pacman.d/mirrorlist\n\n#[multilib]\n#Include = /etc/pacman.d/mirrorlist\n\n# An example of a custom package repository.\n#[custom]\n#SigLevel = Optional TrustAll\n#Server = file:///home/custompkgs\n\n[mine]\nServer = https://repo.example.com/$arch\n');
    expect(p.map((e) => [e.repo.type, e.repo.kind, e.repo.enabled, e.repo.url])).toEqual([
      ['core', 'official', true, '/etc/pacman.d/mirrorlist'],
      ['multilib', 'official', false, '/etc/pacman.d/mirrorlist'],
      ['custom', 'custom', false, 'file:///home/custompkgs'],
      ['mine', 'custom', true, 'https://repo.example.com/$arch'],
    ]);
    const a = parseApkRepos('https://dl-cdn.alpinelinux.org/alpine/v3.20/main\n#https://dl-cdn.alpinelinux.org/alpine/v3.20/community\n@edge https://dl-cdn.alpinelinux.org/alpine/edge/testing\n');
    expect(a.map((e) => [e.repo.name, e.repo.enabled, e.repo.type])).toEqual([['main', true, 'apk'], ['community', false, 'apk'], ['testing', true, '@edge']]);
  });
});

import { aptAutoConf, readAptAuto } from '../src/settings/packages/auto/apt.js';
import { cronCommand } from '../src/settings/packages/auto/cron.js';
import { iniGet, iniSet } from '../src/settings/packages/auto/dnf.js';
import { cronFields, onCalendar, timeFromCalendar } from '../src/settings/packages/auto/schedule.js';
import { parseGpgColons } from '../src/settings/packages/keys.js';

describe('automatic updates', () => {
  it("reads Ubuntu's default unattended-upgrades as security-only", () => {
    const dump = `APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Allowed-Origins "";
Unattended-Upgrade::Allowed-Origins:: "\${distro_id}:\${distro_codename}";
Unattended-Upgrade::Allowed-Origins:: "\${distro_id}:\${distro_codename}-security";
Unattended-Upgrade::Allowed-Origins:: "\${distro_id}ESMApps:\${distro_codename}-apps-security";`;
    expect(readAptAuto(dump, true)).toMatchObject({ enabled: true, security: true, regular: false, kernel: true, schedule: 'daily', onBattery: 'run', notify: false });
    expect(readAptAuto(dump, false).enabled).toBe(false);
    expect(readAptAuto('APT::Periodic::Enable "0";\nAPT::Periodic::Unattended-Upgrade "1";', true).enabled).toBe(false);
  });
  it('writes a config that round-trips', () => {
    const conf = aptAutoConf({ tool: 'unattended-upgrades', installed: true, package: null, enabled: true, security: true, regular: true, kernel: false, removeUnused: true, download: true, schedule: 'weekly', time: '03:00', onBattery: 'skip', notify: false, supports: {} as never });
    expect(conf).toContain('#clear Unattended-Upgrade::Origins-Pattern;');
    // What apt-config dump prints for our file.
    const dump = conf
      .split('\n')
      .flatMap((l) => {
        const list = /^([\w:-]+) \{ (.*) \};$/.exec(l);
        if (list) return [...list[2]!.matchAll(/"([^"]*)"/g)].map((m) => `${list[1]}:: "${m[1]}";`);
        return /^[A-Z]/.test(l) ? [l] : [];
      })
      .join('\n');
    expect(readAptAuto(dump, true)).toMatchObject({ enabled: true, security: true, regular: true, kernel: false, removeUnused: true, schedule: 'weekly', onBattery: 'skip' });
  });
  it('edits ini files in place', () => {
    const t = '[commands]\n# upgrade_type = default\nupgrade_type = default\napply_updates = no\n\n[emitters]\nemit_via = stdio\n';
    const n = iniSet(iniSet(iniSet(t, 'commands', 'upgrade_type', 'security'), 'commands', 'apply_updates', 'yes'), 'base', 'excludepkgs', 'kernel*');
    expect(iniGet(n, 'commands', 'upgrade_type')).toBe('security');
    expect(iniGet(n, 'commands', 'apply_updates')).toBe('yes');
    expect(iniGet(n, 'base', 'excludepkgs')).toBe('kernel*');
    expect(n).toContain('# upgrade_type = default');
    expect(iniGet(iniSet(n, 'base', 'excludepkgs', null), 'base', 'excludepkgs')).toBeNull();
  });
  it('schedules and cron commands', () => {
    expect(onCalendar('03:30', true)).toBe('Mon *-*-* 03:30:00');
    expect(cronFields('03:30', false)).toBe('30 3 * * *');
    expect(timeFromCalendar('*-*-* 6,18:00')).toBe('06:00');
    expect(cronCommand('pacman', { security: false, regular: true, kernel: false })).toBe('pacman -Syu --noconfirm --ignore linux,linux-lts,linux-zen,linux-hardened');
    expect(cronCommand('zypper', { security: true, regular: false, kernel: true })).toContain('patch --category security');
  });
});

describe('keys', () => {
  it('reads gpg colon output', () => {
    const out = 'pub:-:4096:1:BA6932366A755776:1501330817:1893456000::-:::scSC::::::23::0:\nfpr:::::::::F23C5A6CF475977595C89F51BA6932366A755776:\nuid:-::::1501330817::ABC::Launchpad PPA for deadsnakes::::::::::0:\nsub:-:4096:1:AAAA:1501330817::::::e::::::23:\nfpr:::::::::SUBKEYFPR:\n';
    expect(parseGpgColons(out, '/etc/apt/keyrings/x.asc', true)).toEqual([{ id: '/etc/apt/keyrings/x.asc#BA6932366A755776', source: '/etc/apt/keyrings/x.asc', uids: ['Launchpad PPA for deadsnakes'], fingerprint: 'F23C5A6CF475977595C89F51BA6932366A755776', created: '2017-07-29T12:20:17.000Z', expires: '2030-01-01T00:00:00.000Z', removable: true }]);
  });
});

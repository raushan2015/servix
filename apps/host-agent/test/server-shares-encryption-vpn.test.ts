// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { ownSnapshots, snapshotPrefix, snapshotTargets } from '../src/settings/backup/snapshot-schedules.js';
import { tailscaleOverview } from '../src/settings/network/tailscale/parse.js';
import { nextAddress, parseWgConf, parseWgDump, renderWgConf, v4Net, wgValues } from '../src/settings/network/wireguard/parse.js';
import { mapperMount, parseLuksDump, withCrypttab, withMapperMount } from '../src/storage/encryption.js';
import { exportLine, parseExports } from '../src/storage/nfs-exports.js';

describe('NFS exports file', () => {
  const FILE = ['# /etc/exports', '/srv/media 192.168.1.0/24(rw,sync,no_subtree_check) 10.0.0.5(ro,sync)', '"/srv/my docs" *(ro,all_squash)', '/srv/spaced\\040dir nas.lan(rw,no_root_squash) # trusted', '/srv/defaults -rw,sync host1 host2(ro)', '/srv/world', 'not-a-path *(rw)', '/srv/long 10.0.0.1(rw) \\', '  10.0.0.2(ro)'].join('\n');
  it('reads folders, who may mount them and how', () => {
    expect(parseExports(FILE)).toEqual([
      { path: '/srv/media', clients: [{ host: '192.168.1.0/24', readOnly: false }, { host: '10.0.0.5', readOnly: true }], squash: 'root' },
      { path: '/srv/my docs', clients: [{ host: '*', readOnly: true }], squash: 'all' },
      { path: '/srv/spaced dir', clients: [{ host: 'nas.lan', readOnly: false }], squash: 'none' },
      { path: '/srv/defaults', clients: [{ host: 'host1', readOnly: false }, { host: 'host2', readOnly: true }], squash: 'root' },
      { path: '/srv/world', clients: [{ host: '*', readOnly: true }], squash: 'root' },
      { path: '/srv/long', clients: [{ host: '10.0.0.1', readOnly: false }, { host: '10.0.0.2', readOnly: true }], squash: 'root' },
    ]);
  });
  it('writes a line that reads back the same, spaces included', () => {
    const e = { path: '/mnt/disks/my share', clients: [{ host: '192.168.1.0/24', readOnly: false }, { host: '*', readOnly: true }], squash: 'all' as const };
    expect(exportLine(e)).toBe('/mnt/disks/my\\040share 192.168.1.0/24(rw,sync,no_subtree_check,all_squash) *(ro,sync,no_subtree_check,all_squash)');
    expect(parseExports(exportLine(e))).toEqual([e]);
  });
});

describe('encrypted drives', () => {
  it('reads the version and the number of keys of LUKS2 and LUKS1 headers', () => {
    const luks2 = ['LUKS header information', 'Version:       \t2', 'Keyslots:', '  0: luks2', '\tKey:        512 bits', '  1: luks2', 'Tokens:', 'Digests:', '  0: pbkdf2', 'Data segments:', '  0: crypt'].join('\n');
    expect(parseLuksDump(luks2)).toEqual({ version: 'LUKS2', keySlots: 2 });
    expect(parseLuksDump('Version:       \t1\nKey Slot 0: ENABLED\nKey Slot 1: DISABLED\nKey Slot 2: ENABLED\n')).toEqual({ version: 'LUKS1', keySlots: 2 });
    expect(parseLuksDump('')).toEqual({ version: null, keySlots: 0 });
  });
  const M = '/dev/mapper/luks-1111';
  const FSTAB = `UUID=abc / ext4 defaults 0 1\n${M} /mnt/disks/vault ext4 noauto,nofail 0 0 # added by Servix\n/dev/mapper/other /mnt/x xfs defaults 0 2\n`;
  it('finds where an unlocked drive is mounted and whether at start-up', () => {
    expect(mapperMount(FSTAB, M)).toEqual({ mountPoint: '/mnt/disks/vault', auto: false, ours: true });
    expect(mapperMount(FSTAB, '/dev/mapper/other')).toEqual({ mountPoint: '/mnt/x', auto: true, ours: false });
    expect(mapperMount(FSTAB, '/dev/mapper/none')).toBeNull();
  });
  it('replaces only its own fstab line', () => {
    const auto = withMapperMount(FSTAB, M, { mountPoint: '/mnt/disks/vault', fsType: 'ext4', auto: true });
    expect(auto).toBe(`UUID=abc / ext4 defaults 0 1\n/dev/mapper/other /mnt/x xfs defaults 0 2\n${M} /mnt/disks/vault ext4 defaults,nofail 0 2 # added by Servix\n`);
    expect(withMapperMount(FSTAB, M, null)).toBe('UUID=abc / ext4 defaults 0 1\n/dev/mapper/other /mnt/x xfs defaults 0 2\n');
    expect(withMapperMount(FSTAB, '/dev/mapper/other', null)).toBe(FSTAB);
  });
  it('adds and removes its crypttab line, leaving lines of other origin', () => {
    const tab = 'cryptswap UUID=9 /dev/urandom swap\nluks-1111 UUID=1111 none luks\n';
    const added = withCrypttab(tab, '2222', '/etc/servix/luks-keys/2222.key');
    expect(added).toBe(`${tab}luks-2222 UUID=2222 /etc/servix/luks-keys/2222.key luks,nofail\n`);
    expect(withCrypttab(added, '2222', null)).toBe(tab);
    // A line someone wrote for the same drive with a passphrase prompt is not ours to remove.
    expect(withCrypttab(tab, '1111', null)).toBe(tab);
    expect(withCrypttab('', '2222', null)).toBe('');
  });
});

describe('WireGuard files', () => {
  const CONF = ['# Managed by Servix', '[Interface]', 'PrivateKey = aaa=', 'Address = 10.8.0.1/24, fd00::1/64', 'ListenPort = 51820', 'PostUp = iptables -I FORWARD -i %i -j ACCEPT; iptables -t nat -A POSTROUTING -s 10.8.0.0/24 ! -o %i -j MASQUERADE', '', '[Peer]', '# Name = Phone', 'PublicKey = bbb=', 'AllowedIPs = 10.8.0.2/32', '', '[peer]', 'PublicKey = ccc= # laptop', 'AllowedIPs = 10.8.0.3/32', 'AllowedIPs = 192.168.5.0/24'].join('\n');
  it('reads blocks, names and repeated keys', () => {
    const c = parseWgConf(CONF);
    expect(c.managed).toBe(true);
    expect(c.sections.map((s) => [s.kind, s.name])).toEqual([['Interface', null], ['Peer', 'Phone'], ['Peer', null]]);
    expect(wgValues(c.sections[0], 'address')).toEqual(['10.8.0.1/24', 'fd00::1/64']);
    expect(wgValues(c.sections[2], 'PublicKey')).toEqual(['ccc=']);
    expect(wgValues(c.sections[2], 'AllowedIPs')).toEqual(['10.8.0.3/32', '192.168.5.0/24']);
  });
  it('writes a file that reads back the same', () => {
    const c = parseWgConf(CONF);
    expect(parseWgConf(renderWgConf(c))).toEqual(c);
    expect(parseWgConf('[Interface]\nPrivateKey = x=\n').managed).toBe(false);
  });
  it('reads what running tunnels report and drops private keys', () => {
    const dump = ['wg0\tPRIVATE\tPUB=\t51820\toff', 'wg0\tbbb=\tPSK\t203.0.113.9:4444\t10.8.0.2/32\t1760000000\t1024\t2048\t25', 'wg0\tccc=\t(none)\t(none)\t10.8.0.3/32\t0\t0\t0\toff'].join('\n');
    const live = parseWgDump(dump);
    expect(JSON.stringify([...live.values()])).not.toContain('PRIVATE');
    expect(live.get('wg0')).toMatchObject({ publicKey: 'PUB=', listenPort: 51820 });
    expect(live.get('wg0')!.peers.get('bbb=')).toEqual({ endpoint: '203.0.113.9:4444', latestHandshake: new Date(1760000000 * 1000).toISOString(), rxBytes: 1024, txBytes: 2048 });
    expect(live.get('wg0')!.peers.get('ccc=')).toEqual({ endpoint: null, latestHandshake: null, rxBytes: 0, txBytes: 0 });
  });
  it('works out the network and the next free address', () => {
    expect(v4Net('10.8.0.1/24')).toMatchObject({ ip: '10.8.0.1', prefix: 24, network: '10.8.0.0/24' });
    expect(v4Net('10.8.0.300/24')).toBeNull();
    expect(v4Net('fd00::1/64')).toBeNull();
    expect(nextAddress('10.8.0.1/24', ['10.8.0.1', '10.8.0.2/32', '10.8.0.4/32'])).toBe('10.8.0.3');
    expect(nextAddress('10.8.0.1/30', ['10.8.0.1', '10.8.0.2/32'])).toBeNull();
  });
});

describe('scheduled snapshots', () => {
  const pools = {
    zfs: [{ name: 'tank', datasets: [{ name: 'tank' }, { name: 'tank/photos' }], snapshots: [{ name: 'tank/photos@auto-daily-20261005-000000', dataset: 'tank/photos' }, { name: 'tank/photos@manual-1', dataset: 'tank/photos' }, { name: 'tank/photos@auto-hourly-20261005-010000', dataset: 'tank/photos' }, { name: 'tank/photos@auto-daily-20261004-000000', dataset: 'tank/photos' }] }],
    btrfs: [
      { uuid: 'u1', label: 'data', mountPoint: '/mnt/data', subvolumes: [{ path: 'photos', snapshot: false }, { path: 'snapshots/photos-auto-daily-20261005-000000', snapshot: true }, { path: 'snapshots/volume-auto-daily-20261005-000000', snapshot: true }] },
      { uuid: 'u2', label: null, mountPoint: null, subvolumes: [] },
    ],
    lvm: [{ name: 'vg0', volumes: [{ name: 'data', snapshotOf: null, mountPoint: '/mnt/d', fsType: 'ext4' }, { name: 'swap', snapshotOf: null, mountPoint: 'swap', fsType: 'swap' }, { name: 'data-auto-weekly-20261001-000000', snapshotOf: 'data', mountPoint: null, fsType: 'ext4' }, { name: 'data-snap-x', snapshotOf: 'data', mountPoint: null, fsType: 'ext4' }] }],
  } as unknown as Parameters<typeof snapshotTargets>[0];
  it('offers datasets, subvolumes of mounted volumes and logical volumes — never snapshots or swap', () => {
    expect(snapshotTargets(pools).map((t) => `${t.kind} ${t.target}`)).toEqual(['zfs tank', 'zfs tank/photos', 'btrfs u1:', 'btrfs u1:photos', 'lvm vg0/data']);
  });
  it('knows its own snapshots from manual ones and from other schedules', () => {
    expect(snapshotPrefix({ kind: 'btrfs', target: 'u1:a/b', schedule: 'hourly' })).toBe('snapshots/a-b-auto-hourly-');
    expect(ownSnapshots({ kind: 'zfs', target: 'tank/photos', schedule: 'daily' }, pools)).toEqual(['tank/photos@auto-daily-20261004-000000', 'tank/photos@auto-daily-20261005-000000']);
    expect(ownSnapshots({ kind: 'btrfs', target: 'u1:photos', schedule: 'daily' }, pools)).toEqual(['snapshots/photos-auto-daily-20261005-000000']);
    expect(ownSnapshots({ kind: 'btrfs', target: 'u1:', schedule: 'daily' }, pools)).toEqual(['snapshots/volume-auto-daily-20261005-000000']);
    expect(ownSnapshots({ kind: 'lvm', target: 'vg0/data', schedule: 'weekly' }, pools)).toEqual(['data-auto-weekly-20261001-000000']);
    expect(ownSnapshots({ kind: 'lvm', target: 'vg0/gone', schedule: 'weekly' }, pools)).toBeNull();
    expect(ownSnapshots({ kind: 'btrfs', target: 'u2:', schedule: 'daily' }, pools)).toBeNull();
  });
});

describe('Tailscale status', () => {
  it('reads state, settings and devices', () => {
    const t = tailscaleOverview(
      {
        Version: '1.102.4-t3caf-g084',
        BackendState: 'Running',
        AuthURL: '',
        Self: { HostName: 'ubuntu', DNSName: 'ubuntu.tail1.ts.net.', TailscaleIPs: ['100.1.2.3'] },
        CurrentTailnet: { Name: 'me@example.com' },
        Health: [],
        Peer: {
          a: { ID: 'n1', HostName: 'iPad', DNSName: 'ipad.tail1.ts.net.', TailscaleIPs: ['100.9.9.9'], OS: 'iOS', Online: false, LastSeen: '2026-09-30T17:52:21Z', ExitNodeOption: false, CurAddr: '', Relay: 'tok', Active: false },
          b: { ID: 'n2', HostName: 'nas', DNSName: 'nas.tail1.ts.net.', TailscaleIPs: ['100.8.8.8'], OS: 'linux', Online: true, LastSeen: '0001-01-01T00:00:00Z', ExitNode: true, ExitNodeOption: true, CurAddr: '10.0.0.9:41641', Relay: 'tok', Active: true },
        },
      },
      { RouteAll: true, AdvertiseRoutes: ['0.0.0.0/0', '::/0', '192.168.1.0/24'], RunSSH: true, ShieldsUp: false },
    );
    expect(t).toMatchObject({ state: 'running', authUrl: null, version: '1.102.4', tailnet: 'me@example.com', self: { name: 'ubuntu', dnsName: 'ubuntu.tail1.ts.net', addresses: ['100.1.2.3'] }, acceptRoutes: true, advertiseExitNode: true, advertisedRoutes: ['192.168.1.0/24'], ssh: true, shieldsUp: false });
    expect(t.peers.map((p) => [p.name, p.online, p.lastSeen, p.exitNode, p.direct])).toEqual([['nas', true, null, true, true], ['iPad', false, '2026-09-30T17:52:21Z', false, null]]);
  });
  it('tells a server that is not signed in, and a service that does not run', () => {
    expect(tailscaleOverview({ BackendState: 'NeedsLogin', AuthURL: 'https://login.tailscale.com/a/abc' }, {})).toMatchObject({ state: 'needs-login', authUrl: 'https://login.tailscale.com/a/abc', self: null, peers: [] });
    expect(tailscaleOverview(null, null)).toMatchObject({ state: 'no-service', advertiseExitNode: false });
  });
});

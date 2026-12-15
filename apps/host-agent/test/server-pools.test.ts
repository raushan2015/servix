// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { parseBtrfsProfiles, parseBtrfsScrub, parseBtrfsShow, parseBtrfsStats, parseBtrfsSubvolumes } from '../src/settings/backup/btrfs/parse.js';
import { buildGroups, lvmRows } from '../src/settings/backup/lvm/parse.js';
import { heldBy } from '../src/settings/backup/pool-members.js';
import { diskOf } from '../src/settings/backup/redundancy.js';
import { fstabDrives, fstabLine, withoutDrive } from '../src/storage/network-drives.js';
import { fstabSwaps, parseSwaps, withoutSwapLine } from '../src/storage/swap.js';
import { parseZfsList, parseZfsSnapshots, parseZpoolImport, parseZpoolList, parseZpoolStatus, zfsStatus } from '../src/settings/backup/zfs/parse.js';

const STATUS = `  pool: tank
 state: DEGRADED
status: One or more devices are faulted in response to persistent errors.
\tSufficient replicas exist for the pool to continue functioning in a
\tdegraded state.
action: Replace the faulted device, or use 'zpool clear' to mark the device
\trepaired.
  scan: scrub repaired 0B in 00:00:00 with 0 errors on Tue Oct  6 02:02:50 2026
config:

\tNAME                      STATE     READ WRITE CKSUM
\ttank                      DEGRADED     0     0     0
\t  mirror-0                DEGRADED     0     0     0
\t    /dev/sdb1             ONLINE       0     0     0
\t    1234567890123456789   UNAVAIL      0     2     1  was /dev/sdc1
\t  /dev/sdf1               ONLINE       0     0     0
\tlogs
\t  /dev/sdg1               ONLINE       0     0     0
\tspares
\t  /dev/sdd1               AVAIL   

errors: No known data errors

  pool: z2
 state: ONLINE
  scan: resilver in progress since Tue Oct  6 02:05:00 2026
\t1.2G scanned at 100M/s, 600M issued, 2.4G total
config:

\tNAME             STATE     READ WRITE CKSUM
\tz2               ONLINE       0     0     0
\t  raidz2-0       ONLINE       0     0     0
\t    /dev/loop20  ONLINE       0     0     0
\t    replacing-1  ONLINE       0     0     0
\t      /dev/loop21  ONLINE       0     0     0
\t      /dev/loop24  ONLINE       0     0     0  (resilvering)
\t    /dev/loop22  ONLINE       0     0     0
\t    /dev/loop23  ONLINE       0     0     0

errors: No known data errors
`;

describe('zpool status', () => {
  const [tank, z2] = parseZpoolStatus(STATUS);
  it('reads each pool with its state, problem and last check', () => {
    expect(tank).toMatchObject({ name: 'tank', health: 'DEGRADED', busy: null, layout: 'Mixed' });
    expect(tank!.problem).toBe('One or more devices are faulted in response to persistent errors. Sufficient replicas exist for the pool to continue functioning in a degraded state.');
    expect(tank!.scan).toMatch(/^scrub repaired 0B/);
    expect(z2).toMatchObject({ name: 'z2', health: 'ONLINE', busy: 'resilver', layout: 'RAID-Z2', problem: null });
  });
  it('puts every drive in its group, with its role, errors and note', () => {
    expect(tank!.devices).toEqual([
      { name: '/dev/sdb1', state: 'ONLINE', group: 'mirror-0', role: 'data', errors: 0, note: null },
      { name: '1234567890123456789', state: 'UNAVAIL', group: 'mirror-0', role: 'data', errors: 3, note: 'was /dev/sdc1' },
      { name: '/dev/sdf1', state: 'ONLINE', group: 'stripe', role: 'data', errors: 0, note: null },
      { name: '/dev/sdg1', state: 'ONLINE', group: 'log', role: 'log', errors: 0, note: null },
      { name: '/dev/sdd1', state: 'AVAIL', group: 'spare', role: 'spare', errors: 0, note: null },
    ]);
  });
  it('keeps both drives of a replacement in the group they belong to', () => {
    expect(z2!.devices.map((d) => [d.name, d.group])).toEqual([
      ['/dev/loop20', 'raidz2-0'],
      ['/dev/loop21', 'raidz2-0'],
      ['/dev/loop24', 'raidz2-0'],
      ['/dev/loop22', 'raidz2-0'],
      ['/dev/loop23', 'raidz2-0'],
    ]);
    expect(z2!.devices[2]!.note).toBe('(resilvering)');
  });
  it('names the state for the page', () => {
    expect(['ONLINE', 'DEGRADED', 'FAULTED', 'OFFLINE', 'UNAVAIL'].map(zfsStatus)).toEqual(['Healthy', 'Degraded', 'Faulted', 'Offline', 'Unavailable']);
  });
});

describe('zpool and zfs lists', () => {
  it('reads sizes in bytes', () => {
    expect(parseZpoolList('tank\t603979776\t1052672\t602927104\tONLINE\n')).toEqual([{ name: 'tank', sizeBytes: 603979776, usedBytes: 1052672, freeBytes: 602927104, health: 'ONLINE' }]);
  });
  it('reads datasets; a quota of 0 and a mount point of "none" mean there is none', () => {
    expect(parseZfsList('tank\t708608\t469053440\t/mnt/tank\tyes\tlz4\t0\ntank/vm\t155648\t104857600\tnone\tno\tzstd\t104857600\n')).toEqual([
      { name: 'tank', usedBytes: 708608, availBytes: 469053440, mountPoint: '/mnt/tank', mounted: true, compression: 'lz4', quotaBytes: null },
      { name: 'tank/vm', usedBytes: 155648, availBytes: 104857600, mountPoint: null, mounted: false, compression: 'zstd', quotaBytes: 104857600 },
    ]);
  });
  it('reads snapshots with the dataset they belong to', () => {
    expect(parseZfsSnapshots('tank/photos@one\t57344\t1791219769\n')).toEqual([{ name: 'tank/photos@one', dataset: 'tank/photos', usedBytes: 57344, createdAt: '2026-10-05T17:02:49.000Z' }]);
  });
  it('finds the pools that wait to be imported', () => {
    expect(parseZpoolImport('   pool: tstest\n     id: 7944323445905878131\n  state: ONLINE\n action: The pool can be imported using its name or numeric identifier.\n config:\n\n\ttstest  ONLINE\n')).toEqual([{ name: 'tstest', id: '7944323445905878131', state: 'ONLINE' }]);
    expect(parseZpoolImport('no pools available to import\n')).toEqual([]);
  });
});

describe('btrfs', () => {
  it('reads every volume with its drives; a missing drive has no path', () => {
    const text = `Label: 'data'  uuid: 19c5b501-daff-4692-97da-785e1f62a3d4\n\tTotal devices 2 FS bytes used 196608\n\tdevid    1 size 629145600 used 171966464 path /dev/loop20\n\tdevid    2 size 0 used 0 path  MISSING\n\nLabel: none  uuid: 2a3b4c5d-0000-4692-97da-785e1f62a3d4\n\tTotal devices 3 FS bytes used 147456\n\tdevid    1 size 1073741824 used 230686720 path /dev/sdb\n\t*** Some devices missing\n`;
    expect(parseBtrfsShow(text)).toEqual([
      { uuid: '19c5b501-daff-4692-97da-785e1f62a3d4', label: 'data', usedBytes: 196608, totalDevices: 2, devices: [{ devid: 1, sizeBytes: 629145600, usedBytes: 171966464, path: '/dev/loop20' }, { devid: 2, sizeBytes: 0, usedBytes: 0, path: null }] },
      { uuid: '2a3b4c5d-0000-4692-97da-785e1f62a3d4', label: null, usedBytes: 147456, totalDevices: 3, devices: [{ devid: 1, sizeBytes: 1073741824, usedBytes: 230686720, path: '/dev/sdb' }] },
    ]);
  });
  it('reads the profiles, and both when a volume holds two', () => {
    expect(parseBtrfsProfiles('Data, RAID1: total=64.00MiB, used=0.00B\nSystem, RAID1: total=8.00MiB, used=16.00KiB\nMetadata, RAID1: total=64.00MiB, used=128.00KiB\nGlobalReserve, single: total=5.50MiB, used=0.00B\n')).toEqual({ data: 'raid1', metadata: 'raid1' });
    expect(parseBtrfsProfiles('Data, RAID1: total=64.00MiB, used=0.00B\nData, single: total=64.00MiB, used=4.00KiB\nMetadata, RAID1C3: total=64.00MiB, used=128.00KiB\n')).toEqual({ data: 'raid1+single', metadata: 'raid1c3' });
  });
  it('tells subvolumes from snapshots and marks the read-only ones', () => {
    const list = 'ID 256 gen 10 top level 5 parent_uuid -                                    path photos\nID 257 gen 10 top level 5 parent_uuid 8a1b2c3d-1111-2222-3333-444455556666 path snapshots/photos-20261005-170352\n';
    expect(parseBtrfsSubvolumes(list, 'ID 257 gen 10 top level 5 path snapshots/photos-20261005-170352\n')).toEqual([
      { id: 256, path: 'photos', snapshot: false, readOnly: false },
      { id: 257, path: 'snapshots/photos-20261005-170352', snapshot: true, readOnly: true },
    ]);
  });
  it('sums up a scrub', () => {
    expect(parseBtrfsScrub('UUID:             19c5\nScrub started:    Tue Oct  6 02:03:53 2026\nStatus:           finished\nDuration:         0:00:00\nError summary:    no errors found\n')).toEqual({ line: 'finished · no errors found · Tue Oct  6 02:03:53 2026', running: false });
    expect(parseBtrfsScrub('UUID:  19c5\nScrub started:    Tue Oct  6 02:03:53 2026\nStatus:           running\nBytes scrubbed:   1.00GiB  (40.20%)\n')).toEqual({ line: 'running, 40%', running: true });
    expect(parseBtrfsScrub('UUID:             19c5\n\tno stats available\n')).toEqual({ line: null, running: false });
  });
  it('adds up the errors of each drive', () => {
    expect(parseBtrfsStats('[/dev/loop20].write_io_errs    0\n[/dev/loop20].read_io_errs     2\n[/dev/loop20].corruption_errs  1\n[/dev/loop21].write_io_errs    0\n')).toEqual(new Map([['/dev/loop20', 3], ['/dev/loop21', 0]]));
  });
});

describe('drives held by a pool', () => {
  const members = new Map([['/dev/sdb1', 'the ZFS pool tank'], ['/dev/nvme0n1p2', 'the Btrfs volume data'], ['/dev/loop20', 'the ZFS pool t']]);
  it('matches the drive itself and the drive a held partition is on', () => {
    expect(heldBy(members, '/dev/sdb1')).toBe('the ZFS pool tank');
    expect(heldBy(members, '/dev/sdb')).toBe('the ZFS pool tank');
    expect(heldBy(members, '/dev/nvme0n1')).toBe('the Btrfs volume data');
  });
  it('does not match another drive whose name only starts the same', () => {
    expect(heldBy(members, '/dev/sd')).toBeNull();
    expect(heldBy(members, '/dev/loop2')).toBeNull();
    expect(heldBy(members, '/dev/sdc')).toBeNull();
  });
});

describe('LVM reports', () => {
  const vgs = '{"report":[{"vg":[{"vg_name":"vg0","vg_size":"1249902592","vg_free":"893386752"}]}],"log":[]}';
  const pvs = '{"report":[{"pv":[{"pv_name":"/dev/sdb","vg_name":"vg0","pv_size":"624951296","pv_free":"268435456"},{"pv_name":"/dev/sdc1","vg_name":"vg0","pv_size":"624951296","pv_free":"624951296"},{"pv_name":"/dev/sdd","vg_name":"","pv_size":"100","pv_free":"100"}]}]}';
  const lvs = '{"report":[{"lv":[{"lv_name":"data","vg_name":"vg0","lv_size":"209715200","lv_attr":"owi-aos---","origin":"","snap_percent":"","lv_path":"/dev/vg0/data"},{"lv_name":"data-snap","vg_name":"vg0","lv_size":"41943040","lv_attr":"swi-a-s---","origin":"data","snap_percent":"12.60","lv_path":"/dev/vg0/data-snap"},{"lv_name":"pool","vg_name":"vg0","lv_size":"1000","lv_attr":"twi-a-tz--","origin":"","snap_percent":"","lv_path":""},{"lv_name":"other","vg_name":"vg1","lv_size":"5","lv_attr":"-wi-a-----","origin":"","snap_percent":"","lv_path":"/dev/vg1/other"}]}]}';
  it('reads the rows of a report, and nothing from what is not one', () => {
    expect(lvmRows(vgs, 'vg')).toHaveLength(1);
    expect(lvmRows('  WARNING: not json', 'vg')).toEqual([]);
    expect(lvmRows(vgs, 'lv')).toEqual([]);
  });
  it('puts drives and volumes in their group; a snapshot knows its origin, a thin pool is left out', () => {
    expect(buildGroups(lvmRows(vgs, 'vg'), lvmRows(pvs, 'pv'), lvmRows(lvs, 'lv'))).toEqual([
      {
        name: 'vg0',
        sizeBytes: 1249902592,
        freeBytes: 893386752,
        devices: [
          { path: '/dev/sdb', sizeBytes: 624951296, freeBytes: 268435456 },
          { path: '/dev/sdc1', sizeBytes: 624951296, freeBytes: 624951296 },
        ],
        volumes: [
          { name: 'data', path: '/dev/vg0/data', sizeBytes: 209715200, snapshotOf: null, snapshotUsedPercent: null },
          { name: 'data-snap', path: '/dev/vg0/data-snap', sizeBytes: 41943040, snapshotOf: 'data', snapshotUsedPercent: 13 },
        ],
      },
    ]);
  });
});

describe('the drive a device is on', () => {
  it('strips the partition, whatever the naming scheme', () => {
    expect(['/dev/sdb1', 'sdb', '/dev/nvme0n1p2', 'nvme0n1', 'mmcblk0p1', '/dev/loop20', 'loop3p1'].map(diskOf)).toEqual(['sdb', 'sdb', 'nvme0n1', 'nvme0n1', 'mmcblk0', 'loop20', 'loop3']);
  });
});

describe('swap', () => {
  it('reads the areas in use, sizes in bytes', () => {
    const text = 'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n/swap.img                               file\t\t8388604\t\t7894992\t\t-1\n/dev/sdb2                               partition\t2097148\t\t0\t\t-2\n/dev/zram0                              partition\t4194300\t\t1024\t\t100\n/mnt/my\\040disk/swapfile                file\t\t1024\t\t0\t\t-3\n';
    expect(parseSwaps(text)).toEqual([
      { path: '/swap.img', kind: 'file', sizeBytes: 8388604 * 1024, usedBytes: 7894992 * 1024, priority: -1 },
      { path: '/dev/sdb2', kind: 'partition', sizeBytes: 2097148 * 1024, usedBytes: 0, priority: -2 },
      { path: '/dev/zram0', kind: 'zram', sizeBytes: 4194300 * 1024, usedBytes: 1024 * 1024, priority: 100 },
      { path: '/mnt/my disk/swapfile', kind: 'file', sizeBytes: 1024 * 1024, usedBytes: 0, priority: -3 },
    ]);
    expect(parseSwaps('Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n')).toEqual([]);
  });
  const FSTAB = '# /etc/fstab\nUUID=abc / ext4 defaults 0 1\n/swap.img\tnone\tswap\tsw\t0\t0\n#/old.swap none swap sw 0 0\nUUID=1234 none swap sw 0 0\n/swapfile none swap sw 0 0 # added by Servix\n';
  it('finds the swap lines of fstab, not the commented ones', () => {
    expect(fstabSwaps(FSTAB)).toEqual(['/swap.img', 'UUID=1234', '/swapfile']);
  });
  it('takes out the line of one path and nothing else', () => {
    const next = withoutSwapLine(FSTAB, '/swapfile');
    expect(fstabSwaps(next)).toEqual(['/swap.img', 'UUID=1234']);
    expect(next).toContain('#/old.swap none swap sw 0 0');
    expect(next).toContain('UUID=abc / ext4 defaults 0 1');
    expect(withoutSwapLine(FSTAB, '/swap')).toBe(FSTAB);
  });
});

describe('network drives in fstab', () => {
  const FSTAB = [
    '# /etc/fstab',
    'UUID=abc / ext4 defaults 0 1',
    '//nas.lan/media /mnt/remotes/media cifs _netdev,nofail,iocharset=utf8,credentials=/etc/servix/credentials/mnt_remotes_media 0 0 # added by Servix',
    'nas.lan:/volume1/my\\040docs /mnt/remotes/docs nfs _netdev,nofail,ro 0 0 # added by Servix',
    '10.0.0.9:/export /mnt/manual nfs4 defaults 0 0',
    '#old:/x /mnt/old nfs defaults 0 0',
    '',
  ].join('\n');
  it('finds the NFS and SMB lines and whose they are', () => {
    expect(fstabDrives(FSTAB)).toEqual([
      { type: 'smb', source: '//nas.lan/media', mountPoint: '/mnt/remotes/media', options: ['_netdev', 'nofail', 'iocharset=utf8', 'credentials=/etc/servix/credentials/mnt_remotes_media'], ours: true },
      { type: 'nfs', source: 'nas.lan:/volume1/my docs', mountPoint: '/mnt/remotes/docs', options: ['_netdev', 'nofail', 'ro'], ours: true },
      { type: 'nfs', source: '10.0.0.9:/export', mountPoint: '/mnt/manual', options: ['defaults'], ours: false },
    ]);
  });
  it('writes a line that reads back the same, spaces included', () => {
    const d = { type: 'nfs' as const, source: 'nas:/my share', mountPoint: '/mnt/remotes/my_share', options: ['_netdev', 'nofail'] };
    expect(fstabLine(d)).toBe('nas:/my\\040share /mnt/remotes/my_share nfs _netdev,nofail 0 0 # added by Servix');
    expect(fstabDrives(fstabLine(d))).toEqual([{ ...d, ours: true }]);
  });
  it('removes only a line this page added', () => {
    expect(fstabDrives(withoutDrive(FSTAB, '/mnt/remotes/docs')).map((d) => d.mountPoint)).toEqual(['/mnt/remotes/media', '/mnt/manual']);
    expect(withoutDrive(FSTAB, '/mnt/manual')).toBe(FSTAB);
    expect(withoutDrive(FSTAB, '/')).toBe(FSTAB);
  });
});

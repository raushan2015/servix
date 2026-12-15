// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of drive and Samba changes.
describe('my server — storage and SMB gates', () => {
  it('reads reach the agent; routine storage actions skip step-up, destructive ones need it', async () => {
    const { client: c, password } = await hostCompany();
    expect((await c.get('/server/storage')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.get('/server/storage/drives/sda')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/storage/mount', { device: '/dev/sdb1', mountPoint: '/mnt/disks/data' })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/storage/benchmark', { disk: '/dev/sdb' })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    for (const [path, body] of [
      ['/server/storage/format', { device: '/dev/sdb1', fsType: 'ext4' }],
      ['/server/storage/wipe', { disk: '/dev/sdb' }],
      ['/server/storage/partitions', { disk: '/dev/sdb', sizeMiB: 1024, fsType: 'ext4' }],
      ['/server/storage/partitions/delete', { device: '/dev/sdb1' }],
      ['/server/storage/repair', { device: '/dev/sdb1' }],
    ] as const) {
      expect((await c.post(path, body)).body.code, path).toBe('STEP_UP_REQUIRED');
    }
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/storage/format', { device: '/dev/sdb1', fsType: 'ext4' })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
  });

  it('validates storage input before anything reaches the host', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/storage/format', { device: '/dev/sdb1', fsType: 'zfs' })).status).toBe(400);
    expect((await c.post('/server/storage/format', { device: 'sdb1; rm -rf /', fsType: 'ext4' })).status).toBe(400);
    expect((await c.post('/server/storage/mount', { device: '/dev/sdb1', mountPoint: '/etc/cron.d' })).status).toBe(400);
    expect((await c.post('/server/storage/label', { device: '/dev/sdb1', label: 'bad$label' })).status).toBe(400);
    expect((await c.get('/server/storage/fs?device=/etc/passwd')).status).toBe(400);
  });

  it('gates Samba: sharing data, passwords and config need step-up; owner only', async () => {
    const { client: c, orgId, password } = await hostCompany();
    const share = { name: 'Public', path: '/mnt/user/public', grants: [{ kind: 'everyone', name: '', level: 'read' }] };
    expect((await c.get('/server/smb')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/smb/shares', share)).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/smb/users', { name: 'student', password: 'long-enough-1' })).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/smb/install', {})).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/smb/config', { text: '[global]\n workgroup = X\n' })).body.code).toBe('STEP_UP_REQUIRED');
    // Routine: enable/disable and disconnect go straight to the agent.
    expect((await c.post('/server/smb/shares/enable', { name: 'Public', enabled: false })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    // Validation (after step-up, which runs first).
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/smb/shares', { ...share, path: '/etc' })).status).toBe(400);
    expect((await c.post('/server/smb/shares', { ...share, grants: [] })).status).toBe(400);
    expect((await c.post('/server/smb/users', { name: 'Bad Name', password: 'long-enough-1' })).status).toBe(400);
    expect((await c.post('/server/smb/users', { name: 'student', password: 'short' })).status).toBe(400);
    // Admins can look but not change.
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.post('/server/smb/shares/enable', { name: 'Public', enabled: false })).status).toBe(403);
    expect((await c.get('/server/smb/config')).status).toBe(403);
  });
});

// No host agent in CI: the gates in front of NFS shares, encrypted drives, WireGuard and snapshot schedules.
describe('my server — NFS shares, encrypted drives, WireGuard, scheduled snapshots', () => {
  const KEY = `${'A'.repeat(43)}=`;
  const ID = '0b8f6c3e-6a0f-4f52-9d7c-0b1c2d3e4f50';
  it('reads reach the agent; sharing, erasing, tunnels and keys need step-up', async () => {
    const { client: c, password } = await hostCompany();
    for (const path of ['/server/storage/nfs-exports', '/server/storage/encrypted', '/server/network/wireguard', '/server/network/tailscale', '/server/backup/snapshot-schedules']) expect((await c.get(path)).body.code, path).toBe('HOST_AGENT_NOT_CONFIGURED');
    for (const [path, body] of [
      ['/server/storage/nfs-exports/install', {}],
      ['/server/storage/nfs-exports/save', { path: '/srv/media', clients: [{ host: '192.168.1.0/24' }] }],
      ['/server/storage/nfs-exports/server', { on: true }],
      ['/server/storage/encrypted/install', {}],
      ['/server/storage/encrypted/create', { device: '/dev/sdb1', passphrase: 'long-enough-1' }],
      ['/server/storage/encrypted/auto-unlock', { device: '/dev/sdb1', on: false }],
      ['/server/storage/encrypted/passphrase', { device: '/dev/sdb1', current: 'long-enough-1', next: 'long-enough-2' }],
      ['/server/storage/encrypted/erase', { device: '/dev/sdb1' }],
      ['/server/network/wireguard/install', {}],
      ['/server/network/wireguard/create', { name: 'wg0', address: '10.8.0.1/24', listenPort: 51820 }],
      ['/server/network/wireguard/import', { name: 'wg1', config: '[Interface]\nPrivateKey = x\n[Peer]\nPublicKey = y\n' }],
      ['/server/network/wireguard/state', { name: 'wg0', up: true }],
      ['/server/network/wireguard/delete', { name: 'wg0' }],
      ['/server/network/wireguard/peer/add', { tunnel: 'wg0', name: 'Phone', endpoint: 'vpn.example.com' }],
      ['/server/network/wireguard/peer/config', { tunnel: 'wg0', publicKey: KEY }],
      ['/server/network/tailscale/install', {}],
      ['/server/network/tailscale/connect', {}],
      ['/server/network/tailscale/disconnect', {}],
      ['/server/network/tailscale/settings', { ssh: true }],
    ] as const) {
      expect((await c.post(path, body)).body.code, path).toBe('STEP_UP_REQUIRED');
    }
    // Routine: these go straight to the agent.
    for (const [path, body] of [
      ['/server/storage/nfs-exports/remove', { path: '/srv/media' }],
      ['/server/storage/encrypted/unlock', { device: '/dev/sdb1', passphrase: 'long-enough-1' }],
      ['/server/storage/encrypted/lock', { device: '/dev/sdb1' }],
      ['/server/network/wireguard/enabled', { name: 'wg0', enabled: true }],
      ['/server/network/wireguard/peer/remove', { tunnel: 'wg0', publicKey: KEY }],
      ['/server/backup/snapshot-schedules', { kind: 'zfs', target: 'tank/photos', schedule: 'daily', keep: 7 }],
      ['/server/backup/snapshot-schedules/run', { id: ID }],
      ['/server/backup/snapshot-schedules/active', { id: ID, active: false }],
      ['/server/backup/snapshot-schedules/delete', { id: ID }],
    ] as const) {
      expect((await c.post(path, body)).body.code, path).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/storage/encrypted/erase', { device: '/dev/sdb1' })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
  });

  it('validates input before anything reaches the host, and keeps viewers out of changes', async () => {
    const { client: c, orgId, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    for (const [path, body] of [
      ['/server/storage/nfs-exports/save', { path: '/etc', clients: [{ host: '*' }] }],
      ['/server/storage/nfs-exports/save', { path: '/srv/media', clients: [] }],
      ['/server/storage/nfs-exports/save', { path: '/srv/media', clients: [{ host: '10.0.0.1(rw) *' }] }],
      ['/server/storage/encrypted/create', { device: '/dev/sdb1', passphrase: 'short' }],
      ['/server/storage/encrypted/create', { device: 'sdb1; reboot', passphrase: 'long-enough-1' }],
      ['/server/storage/encrypted/create', { device: '/dev/sdb1', passphrase: 'long-enough-1', mountPoint: '/etc/x' }],
      ['/server/storage/encrypted/auto-unlock', { device: '/dev/sdb1', on: true }],
      ['/server/network/wireguard/create', { name: 'wg 0', address: '10.8.0.1/24', listenPort: 51820 }],
      ['/server/network/wireguard/create', { name: 'wg0', address: '10.8.0.1', listenPort: 51820 }],
      ['/server/network/wireguard/create', { name: 'wg0', address: '10.8.0.1/24', listenPort: 70000 }],
      ['/server/network/wireguard/peer/config', { tunnel: 'wg0', publicKey: 'not-a-key' }],
      ['/server/network/tailscale/settings', {}],
      ['/server/network/tailscale/settings', { advertisedRoutes: ['10.0.0.0/24; reboot'] }],
      ['/server/network/tailscale/connect', { authKey: 'not-a-key' }],
      ['/server/backup/snapshot-schedules', { kind: 'ext4', target: 'x', schedule: 'daily', keep: 7 }],
      ['/server/backup/snapshot-schedules', { kind: 'zfs', target: 'tank; reboot', schedule: 'daily', keep: 7 }],
      ['/server/backup/snapshot-schedules', { kind: 'zfs', target: 'tank', schedule: 'daily', keep: 0 }],
    ] as const) {
      expect((await c.post(path, body)).status, `${path} ${JSON.stringify(body)}`).toBe(400);
    }
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.post('/server/storage/nfs-exports/remove', { path: '/srv/media' })).status).toBe(403);
    expect((await c.post('/server/storage/encrypted/lock', { device: '/dev/sdb1' })).status).toBe(403);
    expect((await c.post('/server/network/wireguard/enabled', { name: 'wg0', enabled: true })).status).toBe(403);
    expect((await c.post('/server/backup/snapshot-schedules/delete', { id: ID })).status).toBe(403);
  });
});

// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany } from './client.js';

// No host agent in CI: these check the gates in front of every backup change.
describe('my server — backup & recovery gates', () => {
  it('reads reach the agent; where backups go, restores and recovery media need step-up', async () => {
    const { client: c, password } = await hostCompany();
    const AGENT = 'HOST_AGENT_NOT_CONFIGURED';
    for (const path of ['/server/backup', '/server/backup/raid', '/server/backup/jobs']) expect((await c.get(path)).body.code, path).toBe(AGENT);

    const gated = [
      () => c.post('/server/backup/dr', { offsiteEnabled: true, offsiteTarget: '/mnt/usb/backups' }),
      () => c.post('/server/backup/dr/test', { target: '/mnt/usb/backups' }),
      () => c.post('/server/backup/recovery-media', { iso: '/root/rescue.iso', device: '/dev/sdb' }),
      () => c.post('/server/backup/restore', { id: '/var/backups/servix/x-20260101-000000.tar.gz', source: 'servix' }),
      () => c.post('/server/backup/delete', { id: '/var/backups/servix/x-20260101-000000.tar.gz', source: 'servix' }),
      () => c.post('/server/backup/raid/install', {}),
      () => c.post('/server/backup/raid/create', { level: 'raid1', devices: ['/dev/sdb', '/dev/sdc'] }),
      () => c.post('/server/backup/raid/add', { array: 'md0', device: '/dev/sdd' }),
      () => c.post('/server/backup/raid/fail', { array: 'md0', device: '/dev/sdb' }),
      () => c.post('/server/backup/raid/remove', { array: 'md0', device: '/dev/sdb' }),
      () => c.post('/server/backup/raid/delete', { array: 'md0' }),
    ];
    for (const call of gated) expect((await call()).body.code).toBe('STEP_UP_REQUIRED');
    await c.post('/me/step-up', { password });
    for (const call of gated) expect((await call()).body.code).toBe(AGENT);

    expect((await c.post('/server/backup/dr/test', { target: '' })).status).toBe(400);
    expect((await c.post('/server/backup/raid/check', { array: 'md0' })).body.code).toBe(AGENT);
    // Only device paths and md names get as far as the agent.
    expect((await c.post('/server/backup/raid/create', { level: 'raid1', devices: ['/dev/sdb'] })).status).toBe(400);
    expect((await c.post('/server/backup/raid/create', { level: 'raid7', devices: ['/dev/sdb', '/dev/sdc'] })).status).toBe(400);
    expect((await c.post('/server/backup/raid/add', { array: 'md0', device: 'sdb; reboot' })).status).toBe(400);
    expect((await c.post('/server/backup/raid/delete', { array: '../sda' })).status).toBe(400);
  });
});

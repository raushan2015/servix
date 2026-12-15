// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of My Server › Settings
// (Boot & Kernel, Processes, Logs, Scheduled Jobs).
describe('my server — settings pages gates', () => {
  it('reads reach the agent for the owner and for a viewer', async () => {
    const { client: c, orgId } = await hostCompany();
    for (const path of ['/server/boot', '/server/boot/kernel', '/server/boot/bootloader', '/server/boot/order', '/server/boot/modules', '/server/boot/logs?lines=50', '/server/processes', '/server/processes/1', '/server/processes/1/files', '/server/logs/sources', '/server/logs/stats', '/server/logs/entries?source=journal&level=error&limit=100', '/server/jobs', '/server/jobs/runs?id=abc123def456']) {
      expect((await c.get(path)).body.code, path).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/processes')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    // Owner only: a process's environment, installable kernels, and every change.
    expect((await c.get('/server/processes/1/env')).status).toBe(403);
    expect((await c.get('/server/boot/available')).status).toBe(403);
    expect((await c.post('/server/processes/signal', { pids: [1234], signal: 'TERM' })).status).toBe(403);
    expect((await c.post('/server/jobs/run', { id: 'abc123def456' })).status).toBe(403);
    expect((await c.post('/server/boot/initramfs', {})).status).toBe(403);
  });

  it('routine changes go straight to the agent; anything that can break booting or runs as root needs step-up', async () => {
    const { client: c, password } = await hostCompany();
    for (const [path, body] of [
      ['/server/processes/signal', { pids: [1234], signal: 'KILL' }],
      ['/server/processes/signal-name', { name: 'python3' }],
      ['/server/processes/renice', { pid: 1234, nice: 5 }],
      ['/server/boot/initramfs', {}],
      ['/server/boot/bootloader/update', {}],
      ['/server/logs/custom', { path: '/opt/app/app.log' }],
      ['/server/jobs/enable', { id: 'abc123def456', enabled: false }],
      ['/server/jobs/run', { id: 'abc123def456' }],
      ['/server/jobs/delete', { id: 'abc123def456' }],
    ] as const) {
      expect((await c.post(path, body)).body.code, path).toBe('HOST_AGENT_NOT_CONFIGURED');
    }
    for (const [path, body] of [
      ['/server/boot/bootloader', { timeout: 5 }],
      ['/server/boot/bootloader/content', { content: 'GRUB_TIMEOUT=5\n' }],
      ['/server/boot/bootloader/reset', {}],
      ['/server/boot/params', { params: 'quiet splash' }],
      ['/server/boot/default', { entryId: 'gnulinux-simple-1' }],
      ['/server/boot/order', { order: ['0001', '0000'] }],
      ['/server/boot/order/entry', { num: '0002', action: 'disable' }],
      ['/server/boot/modules', { name: 'kvm', action: 'unload' }],
      ['/server/boot/kernels/install', { package: 'linux-image-generic' }],
      ['/server/boot/kernels/remove', { version: '6.8.0-29-generic' }],
      ['/server/boot/reboot', { mode: 'normal' }],
      ['/server/logs/clear', { source: 'journal' }],
      ['/server/jobs', { name: 'Backup', command: '/usr/local/bin/backup.sh', schedule: '0 2 * * *' }],
      ['/server/jobs/import', { text: '0 2 * * * /usr/local/bin/backup.sh' }],
    ] as const) {
      expect((await c.post(path, body)).body.code, path).toBe('STEP_UP_REQUIRED');
    }
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/boot/reboot', { mode: 'normal' })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
  });

  it('validates input before anything reaches the host', async () => {
    const { client: c, password } = await hostCompany();
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/boot/params', { params: 'quiet; rm -rf /' })).status).toBe(400);
    expect((await c.post('/server/boot/params', { params: 'quiet', kernel: '../../etc' })).status).toBe(400);
    expect((await c.post('/server/boot/bootloader', {})).status).toBe(400);
    expect((await c.post('/server/boot/bootloader', { timeout: 9999 })).status).toBe(400);
    expect((await c.post('/server/boot/order', { order: ['1; reboot'] })).status).toBe(400);
    expect((await c.post('/server/boot/modules', { name: 'kvm; reboot', action: 'load' })).status).toBe(400);
    expect((await c.post('/server/boot/kernels/install', { package: 'linux-image-$(id)' })).status).toBe(400);
    expect((await c.post('/server/boot/reboot', { mode: 'once' })).status).toBe(400);
    expect((await c.post('/server/processes/signal', { pids: [1234], signal: 'SEGV' })).status).toBe(400);
    expect((await c.post('/server/processes/signal', { pids: [1], signal: 'KILL' })).status).toBe(400);
    expect((await c.post('/server/processes/renice', { pid: 1234, nice: 40 })).status).toBe(400);
    expect((await c.get('/server/processes/abc')).status).toBe(400);
    expect((await c.get('/server/logs/entries?level=fatal')).status).toBe(400);
    expect((await c.post('/server/logs/custom', { path: '../etc/shadow' })).status).toBe(400);
    expect((await c.post('/server/jobs', { name: 'x', command: 'ls', schedule: '61 * * * *' })).status).toBe(400);
    expect((await c.post('/server/jobs', { name: '', command: 'ls', schedule: '0 2 * * *' })).status).toBe(400);
    expect((await c.post('/server/jobs/run', { id: '../../x' })).status).toBe(400);
    expect((await c.get('/server/jobs/output?id=abc123def456&run=../../etc/passwd')).status).toBe(400);
  });
});

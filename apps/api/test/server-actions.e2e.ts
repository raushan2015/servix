// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { Client, hostCompany, sql } from './client.js';

// No host agent in CI: these check the gates in front of every host change.
describe('my server — write gates', () => {
  it('requires a password step-up for high-risk actions, then reaches the agent', async () => {
    const { client: c, password } = await hostCompany();
    const exec = () => c.post('/server/docker/containers/exec', { id: 'nginx', command: 'ls' });
    expect((await exec()).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/me/step-up', { password: 'wrong-password' })).body.code).toBe('WRONG_PASSWORD');
    expect((await c.get('/me/step-up')).body.active).toBe(false);
    const ok = await c.post('/me/step-up', { password });
    expect(ok.status).toBe(200);
    expect((await c.get('/me/step-up')).body.active).toBe(true);
    // Unlocked: the request now goes to the (absent) agent.
    expect((await exec()).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
  });

  it('confirms the password per session, not per user', async () => {
    const { client: c, email, password } = await hostCompany();
    const other = new Client();
    expect((await other.req('POST', '/api/auth/sign-in/email', { email, password })).status).toBe(200);
    await c.post('/me/step-up', { password });
    expect((await c.get('/me/step-up')).body.active).toBe(true);
    // The same user in another browser still has to confirm.
    expect((await other.get('/me/step-up')).body.active).toBe(false);
    expect((await other.post('/server/docker/containers/exec', { id: 'nginx', command: 'ls' })).body.code).toBe('STEP_UP_REQUIRED');
  });

  it('locks step-up after five wrong passwords', async () => {
    const { client: c, password } = await hostCompany();
    for (let i = 0; i < 5; i++) await c.post('/me/step-up', { password: 'nope' });
    expect((await c.post('/me/step-up', { password })).body.code).toBe('STEP_UP_LOCKED');
  });

  it('keeps host changes owner-only', async () => {
    const { client: c, orgId } = await hostCompany();
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/docker/containers')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.post('/server/docker/containers/action', { id: 'nginx', action: 'stop' })).status).toBe(403);
    expect((await c.post('/server/docker/containers/action', { id: 'bad/../id', action: 'stop' })).status).toBe(403);
  });

  it('validates input before anything reaches the host', async () => {
    const { client: c } = await hostCompany();
    expect((await c.post('/server/docker/containers/action', { id: 'nginx', action: 'explode' })).status).toBe(400);
    expect((await c.post('/server/docker/stacks/action', { name: 'x', action: 'down' })).status).toBe(400);
  });

  it('protects file changes and secret-looking files', async () => {
    const { client: c } = await hostCompany();
    expect((await c.post('/server/files/delete', { path: '/mnt/x' })).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/files/exec', { command: 'id', cwd: '/mnt' })).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.get('/server/files/read?path=/mnt/app/.env')).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.get('/server/files/read?path=/mnt/app/README.md')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.get('/server/files/list?path=relative/path')).status).toBe(400);
    // Share links are public but unknown tokens reveal nothing.
    expect((await c.get('/public/files/aaaaaaaaaaaaaaaaaaaaaaaa')).status).toBe(404);
  });

  it('gates virtual machine changes', async () => {
    const { client: c, orgId, password } = await hostCompany();
    // Owner: destructive / host-writing VM actions need step-up; routine ones go straight to the agent.
    expect((await c.post('/server/vms/force-off', { name: 'dev-server' })).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/vms/delete', { name: 'dev-server', removeStorage: true })).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/vms/snapshots/revert', { name: 'dev-server', snapshot: 's1' })).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/vms/isos/download', { pool: 'default', template: 'debian-12' })).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/vms/edit', { name: 'dev-server', vcpus: 2, memoryMb: 1024, network: 'default' })).body.code).toBe('STEP_UP_REQUIRED');
    expect((await c.post('/server/vms/action', { name: 'dev-server', action: 'start' })).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    // Validation: "destroy" is only reachable through force-off; names and create input are checked.
    expect((await c.post('/server/vms/action', { name: 'dev-server', action: 'destroy' })).status).toBe(400);
    expect((await c.post('/server/vms/action', { name: '../etc', action: 'start' })).status).toBe(400);
    // Guards run before validation: after step-up, a bad create/download body is still refused.
    await c.post('/me/step-up', { password });
    expect((await c.post('/server/vms/isos/download', { pool: 'default', url: 'https://x/a.iso', template: 'kali' })).status).toBe(400);
    expect((await c.post('/server/vms', { name: 'x', source: 'iso', vcpus: 1, memoryMb: 512, diskGb: 1, pool: 'default', network: 'default' })).status).toBe(400);
    expect((await c.post('/server/vms/edit', { name: 'dev-server', vcpus: 4, memoryMb: 1024, topology: { sockets: 1, cores: 3, threads: 1 } })).status).toBe(400);
    // Admins can look but not touch; the VM screen is owner-only.
    await sql(`UPDATE member SET role = 'viewer', areas = '{docker,vms,files,storage,smb,settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/server/vms/summary')).body.code).toBe('HOST_AGENT_NOT_CONFIGURED');
    expect((await c.get('/server/vms/dev-server/screen')).status).toBe(403);
    expect((await c.get('/server/vms/dev-server/config')).status).toBe(403);
    expect((await c.post('/server/vms/edit', { name: 'dev-server', vcpus: 2, memoryMb: 1024 })).status).toBe(403);
    expect((await c.post('/server/vms/action', { name: 'dev-server', action: 'start' })).status).toBe(403);
  });
});

// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { Client, hostCompany, newMember, settle, sql } from './client.js';

const signIn = (email: string, password: string) => {
  const c = new Client();
  return c.req('POST', '/api/auth/sign-in/email', { email, password }, { 'x-forwarded-for': `10.88.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}` }).then((res) => ({ c, res }));
};
const mail = (who: string) => `${who}-${Math.random().toString(36).slice(2, 10)}@example.com`;

describe('Settings › Users & Roles: the people of the server', () => {
  it('the administrator adds a person with a role and the parts they may open, and hands them a first password', async () => {
    const { client: owner, password } = await hostCompany();
    const email = mail('olga');
    // Who may reach the server is as serious as anything done on it: the password is asked again.
    expect((await owner.post('/settings/members', { name: 'Olga Operator', email, role: 'operator', areas: ['docker', 'vms'] })).body.code).toBe('STEP_UP_REQUIRED');
    await owner.post('/me/step-up', { password });
    const added = await owner.post('/settings/members', { name: 'Olga Operator', email, role: 'operator', areas: ['docker', 'vms'] });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ name: 'Olga Operator', email, role: 'operator', areas: ['docker', 'vms'] });
    expect(added.body.password).toMatch(/[A-Za-z]/);

    const { c: olga, res } = await signIn(email, added.body.password);
    expect(res.status).toBe(200);
    const me = (await olga.get('/me')).body;
    expect(me.role).toBe('operator');
    expect(me.areas).toEqual(['docker', 'vms']);
    expect(me.permissions).toEqual([
      'systems:read',
      'server:read',
      'server:operate',
      'automation:read',
      'automation:run',
      'compute:inventory:read',
      'compute:capacity:read',
      'compute:reservations:read',
      'compute:protection:read',
      'compute:workloads:read',
      'compute:assistance:monitor',
    ]);
    // What she was given answers (503: no server agent in the tests); what she was not, does not.
    expect((await olga.get('/server/docker/containers')).status).toBe(503);
    expect((await olga.get('/server/files/roots')).body.code).toBe('AREA_NOT_ALLOWED');
    expect((await olga.get('/settings/members')).status).toBe(403);
    expect((await olga.post('/settings/members', { name: 'Friend', email: mail('friend'), role: 'viewer' })).status).toBe(403);

    const list = (await owner.get('/settings/members')).body;
    expect(list.map((m: any) => [m.role, m.name])).toEqual([['owner', 'Test Owner'], ['operator', 'Olga Operator']]);
    await settle();
    const [audit] = await sql(`SELECT metadata FROM audit_log WHERE action = 'member.added' AND metadata->>'email' = $1`, [email]);
    expect(audit.metadata).toMatchObject({ role: 'operator', areas: ['docker', 'vms'] });
    expect(JSON.stringify(audit.metadata)).not.toContain(added.body.password);
  });

  it('changes a role and the parts, sets a password again, and removes the person', async () => {
    const { client: owner, password, orgId } = await hostCompany();
    await owner.post('/me/step-up', { password });
    const email = mail('vera');
    const vera = (await owner.post('/settings/members', { name: 'Vera Viewer', email, role: 'viewer', areas: ['docker'] })).body;
    const { c } = await signIn(email, vera.password);

    const changed = await owner.patch(`/settings/members/${vera.id}`, { areas: ['docker', 'storage'] });
    expect(changed.body.areas).toEqual(['docker', 'storage']);
    expect((await c.get('/server/storage')).status).toBe(503);
    // An administrator opens everything: nothing is listed for one.
    expect((await owner.patch(`/settings/members/${vera.id}`, { role: 'admin' })).body).toMatchObject({ role: 'admin', areas: ['docker', 'vms', 'files', 'storage', 'smb', 'settings'] });
    expect((await c.get('/server/files/roots')).status).toBe(503);
    expect((await owner.patch(`/settings/members/${vera.id}`, { role: 'viewer', areas: [] })).body.areas).toEqual([]);

    const again = await owner.post(`/settings/members/${vera.id}/password`);
    expect(again.status).toBe(200);
    expect(again.body.password).not.toBe(vera.password);
    expect((await c.get('/me')).status).toBe(401);
    expect((await signIn(email, vera.password)).res.status).toBe(401);
    const { c: back } = await signIn(email, again.body.password);

    expect((await owner.del(`/settings/members/${vera.id}`)).status).toBe(204);
    expect((await back.get('/me')).status).toBe(401);
    expect((await signIn(email, again.body.password)).res.status).toBe(401);
    const [{ count }] = await sql<{ count: string }>(`SELECT count(*) FROM member WHERE "organizationId" = $1`, [orgId]);
    expect(Number(count)).toBe(1);
  });

  it('keeps the main administrator as it is, nobody changes themselves, and administrators are the owner’s to give', async () => {
    const { client: owner, password, orgId } = await hostCompany();
    await owner.post('/me/step-up', { password });
    const [{ id: ownerMember }] = await sql<{ id: string }>(`SELECT id FROM member WHERE "organizationId" = $1 AND role = 'owner'`, [orgId]);
    expect((await owner.patch(`/settings/members/${ownerMember}`, { role: 'viewer' })).body.code).toBe('OWNER_FIXED');
    expect((await owner.del(`/settings/members/${ownerMember}`)).body.code).toBe('OWNER_FIXED');

    const admin = await newMember(orgId, 'admin', 'Adam Admin');
    await admin.client.post('/me/step-up', { password: admin.password });
    const [{ id: adminMember }] = await sql<{ id: string }>(`SELECT id FROM member WHERE "userId" = $1`, [admin.userId]);
    expect((await admin.client.del(`/settings/members/${adminMember}`)).body.code).toBe('NOT_YOURSELF');
    expect((await admin.client.del(`/settings/members/${ownerMember}`)).body.code).toBe('OWNER_FIXED');
    // An administrator adds operators and viewers, not more administrators.
    expect((await admin.client.post('/settings/members', { name: 'Another Admin', email: mail('admin2'), role: 'admin' })).body.code).toBe('OWNER_ONLY');
    const viewer = await admin.client.post('/settings/members', { name: 'Vik Viewer', email: mail('vik'), role: 'viewer', areas: ['smb'] });
    expect(viewer.status).toBe(201);
    expect((await admin.client.patch(`/settings/members/${viewer.body.id}`, { role: 'admin' })).body.code).toBe('OWNER_ONLY');
    // An administrator does everything on the server itself.
    expect((await admin.client.get('/chats')).status).toBe(200);
    expect((await admin.client.get('/server/files/roots')).status).toBe(503);

    expect((await owner.post('/settings/members', { name: 'Twice', email: viewer.body.email, role: 'viewer' })).body.code).toBe('EMAIL_TAKEN');
    expect((await owner.post('/settings/members', { name: 'Bad', email: mail('bad'), role: 'owner' })).status).toBe(400);
    expect((await owner.post('/settings/members', { name: 'Bad', email: mail('bad'), role: 'viewer', areas: ['ai'] })).status).toBe(400);
  });
});

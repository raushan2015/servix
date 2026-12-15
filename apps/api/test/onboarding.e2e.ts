// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { describe, expect, it } from 'vitest';
import { Client, settle, sql } from './client.js';

describe('onboarding — register', () => {
  it('needs the administrator only; the workspace is named after them', async () => {
    // A new install: nobody is registered yet.
    await sql(`DELETE FROM organization`);
    expect((await new Client().get('/onboarding/status')).body).toEqual({ firstRun: true });
    const c = new Client();
    const email = `solo-${randomUUID().slice(0, 8)}@example.com`;
    const password = 'Str0ng!Passw0rd#';
    const res = await c.post('/onboarding/register', {
      company: { timezone: 'Asia/Tokyo' },
      admin: { fullName: 'Tenzin Sherpa', email, password, confirmPassword: password },
    });
    expect(res.status).toBe(201);
    expect(res.body.organization.name).toBe("Tenzin's Workspace");
    const [org] = await sql(`SELECT industry, size, country, timezone FROM organization WHERE id = $1`, [res.body.organization.id]);
    expect(org).toEqual({ industry: null, size: null, country: null, timezone: 'Asia/Tokyo' });
    const me = await c.get('/me');
    expect(me.status).toBe(200);
    // A person's id is a UUID like every other id, and so is their session's.
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    const [who] = await sql(`SELECT u.id, s.id AS "sessionId" FROM "user" u JOIN session s ON s."userId" = u.id WHERE u.email = $1`, [email]);
    expect(who.id).toMatch(uuid);
    expect(who.sessionId).toMatch(uuid);
    // The first account of an install owns the server.
    expect(me.body.permissions).toContain('server:manage');
    // Nobody named a company, so this is a personal workspace; it can become a company later, and go back.
    expect(me.body.organization.kind).toBe('personal');
    expect((await c.get('/settings/company')).body).toMatchObject({ kind: 'personal', name: "Tenzin's Workspace" });
    const asCompany = (await c.patch('/settings/company', { kind: 'company', name: 'Sherpa Labs', tagline: 'Peak software' })).body;
    expect(asCompany).toMatchObject({ kind: 'company', name: 'Sherpa Labs', tagline: 'Peak software' });
    expect((await c.get('/me')).body.organization).toMatchObject({ kind: 'company', tagline: 'Peak software' });
    expect((await c.patch('/settings/company', { kind: 'personal' })).body.kind).toBe('personal');
    expect((await c.get('/me')).body.organization.tagline).toBeNull();
    expect((await c.patch('/settings/company', { kind: 'team' })).status).toBe(400);
  });

  it('tells a signed-out visitor whether an account exists yet', async () => {
    const res = await new Client().get('/onboarding/status');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ firstRun: false });
  });

  it('registers nobody once the server has its administrator', async () => {
    const password = 'Str0ng!Passw0rd#';
    const late = await new Client().post('/onboarding/register', { admin: { fullName: 'Late Comer', email: `late-${randomUUID().slice(0, 8)}@example.com`, password, confirmPassword: password } });
    expect(late.status).toBe(403);
    expect(late.body.code).toBe('REGISTRATION_CLOSED');
    // Nor through the sign-in library's own address.
    const direct = await new Client().req('POST', '/api/auth/sign-up/email', { name: 'Direct', email: `direct-${randomUUID().slice(0, 8)}@example.com`, password });
    expect(direct.status).toBe(404);
  });

  it('gives the server to one of two registrations that arrive together', async () => {
    await sql(`DELETE FROM organization`);
    const password = 'Str0ng!Passw0rd#';
    const both = await Promise.all(['a', 'b'].map((n) => new Client().post('/onboarding/register', { admin: { fullName: `Racer ${n}`, email: `race-${n}-${randomUUID().slice(0, 8)}@example.com`, password, confirmPassword: password } })));
    expect(both.map((r) => r.status).sort()).toEqual([201, 403]);
    const [{ count }] = await sql<{ count: string }>(`SELECT count(*) FROM organization WHERE "hostOwner"`);
    expect(Number(count)).toBe(1);
  });

  it('stops asking for the password of an account after ten wrong ones, whatever address they come from', async () => {
    const email = `guess-${randomUUID().slice(0, 8)}@example.com`;
    // At most 60 wrong passwords an hour are written to the audit log, and the tests' Redis is shared by every run
    // of this hour: the count starts at nothing here.
    const redis = new Redis(process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6391/15');
    const counted = await redis.keys('signin:fail:recorded:*');
    if (counted.length) await redis.del(...counted);
    await redis.quit();
    const tries: number[] = [];
    for (let i = 0; i < 12; i++) tries.push((await new Client().req('POST', '/api/auth/sign-in/email', { email, password: `wrong-${i}` }, { 'x-forwarded-for': `10.9.${i}.1` })).status);
    expect(tries.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(tries.slice(10)).toEqual([429, 429]);
    // Each wrong password is in the audit log, with the address the request named; the tenth says it closed the account.
    await settle();
    const rows = await sql<{ locked: boolean; ip: string }>(`SELECT (metadata->>'locked')::boolean AS locked, metadata->>'ipAddress' AS ip FROM audit_log WHERE action = 'user.sign_in_failed' AND metadata->>'email' = $1 ORDER BY "createdAt"`, [email]);
    expect(rows.map((r) => r.locked)).toEqual([...Array(9).fill(false), true]);
    expect(rows[0]!.ip).toBe('10.9.0.1');
  });

});

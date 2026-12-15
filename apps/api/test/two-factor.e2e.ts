// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { Client, newCompany, settle, sql, totp } from './client.js';

const signIn = (c: Client, email: string, password: string) => c.req('POST', '/api/auth/sign-in/email', { email, password });

describe('two-factor authentication', () => {
  it('enrols with an authenticator app, then asks for a code (or a backup code) at sign-in', async () => {
    const { client: c, email, password, orgId } = await newCompany();
    const enable = await c.req('POST', '/api/auth/two-factor/enable', { password });
    expect(enable.status).toBe(200);
    const { totpURI, backupCodes } = enable.body;
    expect(totpURI).toMatch(/^otpauth:\/\/totp\/Servix:/);
    expect(backupCodes).toHaveLength(10);
    // Not on until the first code is confirmed.
    expect((await c.get('/me')).body.user.twoFactorEnabled).toBe(false);
    expect((await c.req('POST', '/api/auth/two-factor/verify-totp', { code: '000000' })).status).not.toBe(200);
    expect((await c.req('POST', '/api/auth/two-factor/verify-totp', { code: totp(totpURI) })).status).toBe(200);
    expect((await c.get('/me')).body.user.twoFactorEnabled).toBe(true);

    // Password alone is no longer enough.
    const d = new Client();
    const first = await signIn(d, email, password);
    expect(first.body.twoFactorRedirect).toBe(true);
    expect((await d.get('/me')).status).toBe(401);
    expect((await d.req('POST', '/api/auth/two-factor/verify-totp', { code: totp(totpURI) })).status).toBe(200);
    expect((await d.get('/me')).status).toBe(200);

    // A backup code works once.
    const e = new Client();
    await signIn(e, email, password);
    expect((await e.req('POST', '/api/auth/two-factor/verify-backup-code', { code: backupCodes[0] })).status).toBe(200);
    expect((await e.get('/me')).status).toBe(200);
    const f = new Client();
    await signIn(f, email, password);
    expect((await f.req('POST', '/api/auth/two-factor/verify-backup-code', { code: backupCodes[0] })).status).not.toBe(200);

    // Turning off needs the password.
    expect((await c.req('POST', '/api/auth/two-factor/disable', { password: 'wrong-password-1A!' })).status).not.toBe(200);
    expect((await c.req('POST', '/api/auth/two-factor/disable', { password })).status).toBe(200);
    expect((await c.get('/me')).body.user.twoFactorEnabled).toBe(false);
    const g = new Client();
    expect((await signIn(g, email, password)).body.twoFactorRedirect).toBeUndefined();

    await settle();
    const audit = await sql<{ action: string }>(`SELECT action FROM audit_log WHERE "organizationId" = $1 AND action LIKE 'security.two_factor%' ORDER BY "createdAt"`, [orgId]);
    expect(audit.map((a) => a.action)).toEqual(['security.two_factor_enabled', 'security.two_factor_disabled']);
  });
});

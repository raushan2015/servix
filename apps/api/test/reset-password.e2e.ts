// Author: RAUSHAN KUMAR CHAUDHARY
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it, inject } from 'vitest';
import { Client, newCompany, sql } from './client.js';

/** `sudo servix reset-password <email>` runs this program as the service user, the new password on its standard input. */
const reset = (args: string[], password: string) =>
  spawnSync(process.execPath, ['dist-test/cli/reset-password.js', ...args], { cwd: resolve(import.meta.dirname, '..'), input: `${password}\n`, env: { PATH: process.env.PATH, DATABASE_URL: inject('dbUrl') }, encoding: 'utf8' });

const signIn = (email: string, password: string) => new Client().req('POST', '/api/auth/sign-in/email', { email, password }, { 'x-forwarded-for': `10.77.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}` });

describe('servix reset-password', () => {
  it('gives an account a new password, signs it out everywhere and writes it down', async () => {
    const { client, email, password, orgId } = await newCompany();
    const done = reset([email], 'N3w!Passw0rd#2');
    expect(done.status).toBe(0);
    expect(done.stdout).toContain('signed out everywhere');
    expect((await client.get('/me')).status).toBe(401);
    expect((await signIn(email, password)).status).toBe(401);
    expect((await signIn(email, 'N3w!Passw0rd#2')).status).toBe(200);
    const [row] = await sql(`SELECT action FROM audit_log WHERE "organizationId" = $1 AND action = 'security.password_reset_on_server'`, [orgId]);
    expect(row).toBeTruthy();
  });

  it('switches two-factor off when asked', async () => {
    const { email } = await newCompany();
    await sql(`UPDATE "user" SET "twoFactorEnabled" = true WHERE email = $1`, [email]);
    expect(reset([email, '--two-factor-off'], 'N3w!Passw0rd#3').status).toBe(0);
    const [user] = await sql<{ twoFactorEnabled: boolean }>(`SELECT "twoFactorEnabled" FROM "user" WHERE email = $1`, [email]);
    expect(user!.twoFactorEnabled).toBe(false);
  });

  it('refuses a weak password and an unknown account, and changes nothing', async () => {
    const { email, password } = await newCompany();
    const weak = reset([email], 'short');
    expect(weak.status).toBe(1);
    expect(weak.stderr).toContain('cannot be used');
    expect((await signIn(email, password)).status).toBe(200);
    const unknown = reset(['nobody@example.com'], 'N3w!Passw0rd#4');
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toContain('No account has the email');
  });
});

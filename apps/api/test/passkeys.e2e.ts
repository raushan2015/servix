// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { Client, newCompany } from './client.js';

// Registering needs a real authenticator (covered by the browser test with Chrome's virtual
// authenticator); here: the endpoints exist, are private, and name the right relying party.
describe('passkeys', () => {
  it('lists only my passkeys and offers registration options for this site', async () => {
    const anon = new Client();
    expect((await anon.req('GET', '/api/auth/passkey/list-user-passkeys')).status).toBe(401);
    const { client: c, email } = await newCompany();
    expect((await c.req('GET', '/api/auth/passkey/list-user-passkeys')).body).toEqual([]);
    const opts = (await c.req('GET', '/api/auth/passkey/generate-register-options')).body;
    expect(opts.rp).toMatchObject({ id: 'localhost', name: 'Servix' });
    expect(opts.user.name).toBe(email);
    expect(opts.challenge).toMatch(/^[A-Za-z0-9_-]{20,}$/);
  });
});

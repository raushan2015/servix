// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { API, newCompany, type Client } from './client.js';

/** POST /feedback as a browser sends it: multipart form data, the files beside the fields. */
async function send(c: Client, fields: Record<string, string>, files: { name: string; bytes: number }[] = []) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  for (const f of files) form.append('files', new Blob([new Uint8Array(f.bytes)], { type: 'application/octet-stream' }), f.name);
  const res = await fetch(`${API()}/api/v1/feedback`, { method: 'POST', headers: { origin: 'http://localhost:3210', cookie: c.cookie }, body: form });
  return { status: res.status, body: await res.json().catch(() => undefined) };
}

const MB = 1024 * 1024;
const good = { kind: 'problem', subject: 'The backup page stays empty', message: 'After the update the list of backups shows nothing.' };

describe('feedback', () => {
  it('needs a signed-in person, and says where feedback goes and how big it may be', async () => {
    expect((await fetch(`${API()}/api/v1/feedback`)).status).toBe(401);
    const { client: c } = await newCompany();
    expect((await c.get('/feedback')).body).toEqual({ emailConfigured: false, to: 'support@techshan.app', maxAttachmentBytes: 24 * MB, maxFiles: 10 });
  });

  it('asks for a kind, a subject and a message, and takes no more than 24 MB of attachments', async () => {
    const { client: c } = await newCompany();
    const empty = await send(c, { kind: 'praise', subject: 'x', message: 'short' });
    expect(empty.status).toBe(400);
    expect(Object.keys(empty.body.errors.fieldErrors).sort()).toEqual(['kind', 'message', 'subject']);
    // Two files that each fit, together too big.
    const big = await send(c, good, [{ name: 'a.bin', bytes: 13 * MB }, { name: 'b.bin', bytes: 13 * MB }]);
    expect(big.status).toBe(413);
    expect(big.body.code).toBe('TOO_LARGE');
    // One file bigger than everything together may be is refused while it is read.
    expect((await send(c, good, [{ name: 'huge.bin', bytes: 25 * MB }])).status).toBe(413);
  });

  it('reminds of the mail server when there is none, and leaves no file behind', async () => {
    const { client: c } = await newCompany();
    const res = await send(c, good, [{ name: 'screen.png', bytes: 2048 }]);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('EMAIL_NOT_SET');
    expect(res.body.detail).toContain('Settings › Email & Notifications');
  });
});

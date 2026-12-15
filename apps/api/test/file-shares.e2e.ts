// Author: RAUSHAN KUMAR CHAUDHARY
import { Redis } from 'ioredis';
import { afterAll, describe, expect, it } from 'vitest';
import { Client, hostCompany, newMember } from './client.js';

// The tests' own Redis (test/setup/global.ts): a link is put there as the API writes it, since making one needs the server agent.
const redis = new Redis(process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6391/15');
afterAll(() => redis.quit());

describe('download links of My Server › Files', () => {
  it('are listed without the link itself, and one that is taken back stops working at once', async () => {
    const { client: owner, orgId } = await hostCompany();
    const token = `test-${Date.now()}-token`;
    await redis.set(`fileshare:${token}`, JSON.stringify({ path: '/srv/report.pdf', by: 'Test Owner', at: new Date().toISOString() }), 'EX', 3600);
    // One from before links said who made them: the path alone.
    await redis.set(`fileshare:${token}-old`, '/srv/old.txt', 'EX', 7200);
    // One with no expiry.
    await redis.set(`fileshare:${token}-forever`, JSON.stringify({ path: '/srv/forever.txt', by: 'Test Owner', at: new Date().toISOString() }));

    const listed = (await owner.get('/server/files/shares')).body as { id: string; path: string; createdBy: string | null; expiresAt: string | null }[];
    const mine = listed.filter((l) => l.path === '/srv/report.pdf' || l.path === '/srv/old.txt' || l.path === '/srv/forever.txt');
    expect(mine.map((l) => [l.path, l.createdBy, l.expiresAt === null])).toEqual([
      ['/srv/report.pdf', 'Test Owner', false],
      ['/srv/old.txt', null, false],
      ['/srv/forever.txt', 'Test Owner', true],
    ]);
    expect(JSON.stringify(listed)).not.toContain(token);
    expect(Date.parse(mine[0]!.expiresAt!)).toBeGreaterThan(Date.now() + 3000_000);

    // The link is known: asking for its file gets as far as the server agent (none in the tests), not "not found".
    expect((await new Client().get(`/public/files/${token}`)).status).not.toBe(404);

    // Only who may share may see and take back.
    const viewer = await newMember(orgId, 'viewer');
    expect((await viewer.client.get('/server/files/shares')).status).toBe(403);
    expect((await viewer.client.post('/server/files/shares/revoke', { id: mine[0]!.id })).status).toBe(403);

    expect((await owner.post('/server/files/shares/revoke', { id: mine[0]!.id })).status).toBe(200);
    expect((await new Client().get(`/public/files/${token}`)).status).toBe(404);
    expect((await owner.post('/server/files/shares/revoke', { id: mine[0]!.id })).status).toBe(404);
    expect(((await owner.get('/server/files/shares')).body as { path: string }[]).map((l) => l.path)).not.toContain('/srv/report.pdf');
    await redis.del(`fileshare:${token}-old`, `fileshare:${token}-forever`);
  });
});

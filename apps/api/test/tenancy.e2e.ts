// Author: RAUSHAN KUMAR CHAUDHARY
import { beforeAll, describe, expect, it } from 'vitest';
import { Client, hostCompany, newCompany, ownTheServer, settle, sql } from './client.js';

/** docs/BACKEND-ARCHITECTURE.md §4 — one organization can never see or touch another's data. */
describe('tenant isolation', () => {
  let a: Client;
  let b: Client;
  let aChat: string;
  let alphaOrg: string;

  beforeAll(async () => {
    const alpha = await hostCompany('Alpha Co');
    a = alpha.client;
    alphaOrg = alpha.orgId;
    b = (await newCompany('Beta Co')).client;
    aChat = (await a.post('/chats', {})).body.id;
    await a.req('PATCH', '/api/v1/settings/company', { name: 'Alpha Co Renamed' });
    await settle();
  });

  it('hides other organizations from reads', async () => {
    expect((await b.get('/settings/company')).body.name).toBe('Beta Co');
    const feed = (await b.get('/activity?limit=100')).body.data.map((x: any) => x.message);
    expect(feed.join('|')).not.toContain('Alpha');
    expect((await b.get('/settings/audit-logs')).body.data.every((x: any) => !JSON.stringify(x).includes('Alpha'))).toBe(true);
  });

  it('keeps a conversation with its organization even for someone who is given the server', async () => {
    // Beta is given the server (it has one owner; the tests arrange the handover no install offers): Alpha's chat is still not theirs.
    const [{ id: betaOrg }] = await sql<{ id: string }>(`select id from organization where name = 'Beta Co' order by "createdAt" desc limit 1`);
    await ownTheServer(betaOrg);
    expect((await b.get(`/chats/${aChat}`)).status).toBe(404);
    expect((await b.post(`/chats/${aChat}/messages`, { content: 'hello' })).status).toBe(404);
    expect((await b.del(`/chats/${aChat}`)).status).toBe(404);
    expect((await b.get('/chats')).body).toEqual([]);
    // Back with Alpha, the conversation is there as it was.
    await ownTheServer(alphaOrg);
    expect((await a.get(`/chats/${aChat}`)).status).toBe(200);
  });
});

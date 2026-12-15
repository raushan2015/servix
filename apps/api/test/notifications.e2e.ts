// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { newCompany, settle, sql } from './client.js';

/** Company A with its owner and a second member (moved over from a freshly registered company). */
async function teamOfTwo() {
  const a = await newCompany();
  const b = await newCompany();
  const [{ userId: bUser }] = await sql(`SELECT "userId" FROM member WHERE "organizationId" = $1`, [b.orgId]);
  await sql(`UPDATE member SET "organizationId" = $1, role = 'operator' WHERE "userId" = $2`, [a.orgId, bUser]);
  const [{ userId: aUser }] = await sql(`SELECT "userId" FROM member WHERE "organizationId" = $1 AND role = 'owner'`, [a.orgId]);
  return { owner: a.client, member: b.client, ownerId: aUser as string, memberId: bUser as string };
}

const note = (userId: string, orgId: string, title: string) => sql(`INSERT INTO notification (id, "userId", "organizationId", kind, title, link) VALUES (gen_random_uuid(), $1, $2, 'system_alert', $3, '/systems')`, [userId, orgId, title]);

describe('notifications', () => {
  it('shows a person their own, unread first, and marks them read', async () => {
    const { owner, member, memberId } = await teamOfTwo();
    const [{ organizationId }] = await sql(`SELECT "organizationId" FROM member WHERE "userId" = $1`, [memberId]);
    await note(memberId, organizationId, 'Alert: PostgreSQL is offline');
    const feed = (await member.get('/me/notifications')).body;
    expect(feed.unread).toBe(1);
    expect(feed.items[0]).toMatchObject({ kind: 'system_alert', title: 'Alert: PostgreSQL is offline', link: '/systems', read: false });
    expect(feed.emailConfigured).toBe(false);
    expect((await owner.get('/me/notifications')).body.unread).toBe(0);

    expect((await member.post('/me/notifications/read', { ids: [feed.items[0].id] })).body.updated).toBe(1);
    expect((await member.get('/me/notifications')).body.unread).toBe(0);
  });

  it('nobody can mark or read another person’s notifications', async () => {
    const { owner, member, memberId } = await teamOfTwo();
    const [{ organizationId }] = await sql(`SELECT "organizationId" FROM member WHERE "userId" = $1`, [memberId]);
    await note(memberId, organizationId, 'Alert: Redis is offline');
    await settle();
    const id = (await member.get('/me/notifications')).body.items[0].id;
    expect((await owner.post('/me/notifications/read', { ids: [id] })).body.updated).toBe(0);
    expect((await member.get('/me/notifications')).body.unread).toBe(1);
    const stranger = await newCompany();
    expect((await stranger.client.get('/me/notifications')).body.items).toEqual([]);
  });
});

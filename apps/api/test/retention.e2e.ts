// Author: RAUSHAN KUMAR CHAUDHARY
import { createPrismaClient, pruneRecords, RETENTION_DAYS } from '@servix/database';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { newCompany, sql } from './client.js';

const prisma = createPrismaClient(inject('dbUrl'));
afterAll(() => prisma.$disconnect());

const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
const count = async (table: string, where: string, params: unknown[]) => Number((await sql(`SELECT count(*) AS n FROM ${table} WHERE ${where}`, params))[0].n);

describe('records the server writes by itself', () => {
  it('are removed when they are older than their limit, and kept until then', async () => {
    const { orgId } = await newCompany();
    const [{ userId }] = await sql(`SELECT "userId" FROM member WHERE "organizationId" = $1`, [orgId]);
    // One row on each side of the limit, for every kind.
    for (const [days, mark] of [
      [RETENTION_DAYS.auditLog + 1, 'old'],
      [RETENTION_DAYS.auditLog - 1, 'new'],
    ] as const) {
      await sql(`INSERT INTO audit_log (id, "organizationId", action, "createdAt") VALUES (gen_random_uuid(), $1, $2, $3)`, [orgId, `test.${mark}`, ago(days)]);
    }
    for (const [days, mark] of [
      [RETENTION_DAYS.systemEvent + 1, 'old'],
      [RETENTION_DAYS.systemEvent - 1, 'new'],
    ] as const) {
      await sql(`INSERT INTO system_event (id, "organizationId", kind, title, "createdAt") VALUES (gen_random_uuid(), $1, 'health', $2, $3)`, [orgId, mark, ago(days)]);
      await sql(`INSERT INTO notification (id, "userId", "organizationId", kind, title, link, "createdAt") VALUES (gen_random_uuid(), $1, $2, 'system_alert', $3, '/systems', $4)`, [userId, orgId, mark, ago(days)]);
      await sql(`INSERT INTO alert (id, "organizationId", severity, title, "createdAt", "resolvedAt") VALUES (gen_random_uuid(), $1, 'warning', $2, $3, $3)`, [orgId, mark, ago(days)]);
    }
    // An alert that is still open stays, however old it is.
    await sql(`INSERT INTO alert (id, "organizationId", severity, title, "createdAt") VALUES (gen_random_uuid(), $1, 'warning', 'open', $2)`, [orgId, ago(1000)]);

    // A conversation the person deleted long ago goes with its messages; one deleted yesterday and one still in the list stay.
    const chat = async (title: string, archivedDays: number | null) => {
      const c = await prisma.chat.create({ data: { organizationId: orgId, userId, title, archivedAt: archivedDays === null ? null : ago(archivedDays), createdAt: ago(400), lastMessageAt: ago(400) } });
      await prisma.chatMessage.create({ data: { chatId: c.id, role: 'user', content: 'hello', createdAt: ago(400) } });
      return c.id;
    };
    const gone = await chat('deleted long ago', RETENTION_DAYS.deletedChat + 1);
    const deleted = await chat('deleted yesterday', 1);
    const kept = await chat('in the list, a year old', null);

    const removed = await pruneRecords(prisma);
    expect(removed.audit_log).toBeGreaterThanOrEqual(1);
    expect(removed.chat).toBeGreaterThanOrEqual(1);

    expect(await count('audit_log', `"organizationId" = $1 AND action LIKE 'test.%'`, [orgId])).toBe(1);
    expect(await count('audit_log', `"organizationId" = $1 AND action = 'test.new'`, [orgId])).toBe(1);
    for (const table of ['system_event', 'notification']) {
      expect(await count(table, `"organizationId" = $1 AND title = 'old'`, [orgId]), table).toBe(0);
      expect(await count(table, `"organizationId" = $1 AND title = 'new'`, [orgId]), table).toBe(1);
    }
    expect((await sql(`SELECT title FROM alert WHERE "organizationId" = $1 ORDER BY title`, [orgId])).map((r) => r.title)).toEqual(['new', 'open']);
    expect((await sql(`SELECT id FROM chat WHERE id = ANY($1)`, [[gone, deleted, kept]])).map((r) => r.id).sort()).toEqual([deleted, kept].sort());
    expect(await count('chat_message', `"chatId" = $1`, [gone])).toBe(0);
    expect(await count('chat_message', `"chatId" = $1`, [kept])).toBe(1);
  });

  it('sessions that ended are removed, a live one stays signed in', async () => {
    const { client, orgId } = await newCompany();
    const [{ userId }] = await sql(`SELECT "userId" FROM member WHERE "organizationId" = $1`, [orgId]);
    await sql(`INSERT INTO session (id, token, "userId", "expiresAt", "createdAt", "updatedAt") VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, now(), now())`, [userId, ago(RETENTION_DAYS.expired + 1)]);
    const removed = await pruneRecords(prisma);
    expect(removed.session).toBeGreaterThanOrEqual(1);
    expect(await count('session', `"userId" = $1 AND "expiresAt" < now()`, [userId])).toBe(0);
    expect((await client.get('/me')).status).toBe(200);
  });
});

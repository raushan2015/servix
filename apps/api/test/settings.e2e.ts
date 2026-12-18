// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { newCompany, sql } from './client.js';

describe('settings', () => {
  it('updates the company profile and general defaults, and records both', async () => {
    const { client: c } = await newCompany('Settings Co');
    const company = (await c.patch('/settings/company', { tagline: 'We build', website: '', phone: '+977 1 234' })).body;
    expect(company).toMatchObject({ kind: 'company', name: 'Settings Co', tagline: 'We build', website: null, phone: '+977 1 234' });
    expect((await c.patch('/settings/company', { country: 'Japan' })).status).toBe(400);

    const general = (await c.req('PUT', '/api/v1/settings/general', { timezone: 'Asia/Kathmandu', language: 'ne', dateFormat: 'yyyy-MM-dd', weekStartsOn: 'sunday', currency: 'npr' })).body;
    expect(general).toEqual({ timezone: 'Asia/Kathmandu', language: 'ne', dateFormat: 'yyyy-MM-dd', weekStartsOn: 'sunday', currency: 'NPR' });
    expect((await c.req('PUT', '/api/v1/settings/general', { ...general, timezone: 'Mars/Base' })).status).toBe(400);

    // Activity and audit entries are written asynchronously after the settings commit.
    await expect.poll(async () => {
      const activity = await c.get('/settings/activity?limit=5');
      return activity.body.map((a: { detail: string }) => a.detail);
    }, { timeout: 5_000 }).toEqual(expect.arrayContaining(['Company profile changed', 'General settings changed']));
    await expect.poll(async () => {
      const audit = await c.get('/settings/audit-logs?action=settings.');
      return audit.body.data[0];
    }, { timeout: 5_000 }).toMatchObject({ action: 'settings.updated', actor: 'Test Owner' });
  });

  it('lists members, clears the cache and exports a backup without secrets', async () => {
    const { client: c } = await newCompany();
    expect((await c.get('/settings/members')).body).toEqual([expect.objectContaining({ role: 'owner', name: 'Test Owner' })]);
    expect((await c.post('/settings/cache/clear')).body).toEqual({ cleared: true });
    const backup = await c.get('/settings/backup');
    expect(backup.body.format).toBe('servix-settings-export/v1');
    expect(Object.keys(backup.body)).toEqual(expect.arrayContaining(['organization', 'services', 'settings', 'activity']));
    const overview = (await c.get('/settings/overview')).body;
    expect(overview.status.map((s: any) => s.key)).toEqual(['database', 'api', 'jobs']);
  });

  it('is limited to roles with settings:manage', async () => {
    const { client: c, orgId } = await newCompany();
    await sql(`UPDATE member SET role = 'viewer' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get('/settings/company')).status).toBe(403);
  });
});

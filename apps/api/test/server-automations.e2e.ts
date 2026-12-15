// Author: RAUSHAN KUMAR CHAUDHARY
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { evaluateNotificationRule } from '../src/modules/server/settings/automations/shared/notification-evaluator.js';
import { AUTOMATION_TEMPLATES } from '../src/modules/server/settings/automations/shared/templates-catalog.js';
import { hostCompany, sql } from './client.js';

describe('settings › automation — RBAC, step-up, draft lifecycle and validation', () => {
  it('supports draft create, update, detail, import (disabled) and delete', async () => {
    const { client: c, password } = await hostCompany();

    const created = await c.post('/server/automations', {
      name: 'Disk Health Check',
      description: 'Check disk usage across mounts',
      category: 'monitoring',
      tags: ['disk', 'daily'],
      language: 'bash',
      source: '#!/usr/bin/env bash\ndf -h\n',
      trigger: { type: 'cron', expression: '0 */6 * * *', enabled: true },
      policy: { runAs: 'servix', workingDirectory: '/tmp' },
    });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    expect(created.body.state).toBe('draft');
    expect(created.body.enabled).toBe(false);
    expect(created.body.privileged).toBe(false);

    // Owner reads draft source via detail endpoint
    const detail = await c.get(`/server/automations/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.draft?.source).toContain('df -h');

    // Update draft without altering host
    const patched = await c.patch(`/server/automations/${id}`, {
      name: 'Disk Health Check v2',
      source: '#!/usr/bin/env bash\ndf -hT\n',
    });
    expect(patched.status).toBe(200);
    expect(patched.body.name).toBe('Disk Health Check v2');

    // Publishing requires step-up before reaching the host agent
    const pubNoStepUp = await c.post(`/server/automations/${id}/publish`, { note: 'v1' });
    expect(pubNoStepUp.status).toBe(403);
    expect(pubNoStepUp.body.code).toBe('STEP_UP_REQUIRED');

    await c.post('/me/step-up', { password });
    const pubWithStepUp = await c.post(`/server/automations/${id}/publish`, { note: 'v1' });
    expect(pubWithStepUp.body.code).toBe('HOST_AGENT_NOT_CONFIGURED');

    // Importing scripts always creates disabled drafts
    const imported = await c.post('/server/automations/import', {
      format: 'cron',
      text: '0 2 * * * /usr/local/bin/nightly-backup.sh\n',
    });
    expect(imported.status).toBe(200);
    expect(imported.body.imported).toBe(1);
    expect(imported.body.automations[0].state).toBe('draft');
    expect(imported.body.automations[0].enabled).toBe(false);

    // Clean up draft
    const deleted = await c.del(`/server/automations/${id}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.ok).toBe(true);
  });

  it('enforces granular RBAC for viewer, operator, admin and owner', async () => {
    const { client: c, orgId } = await hostCompany();

    // Create a draft as owner first
    const created = await c.post('/server/automations', {
      name: 'Service Check',
      language: 'sh',
      source: '#!/bin/sh\necho secret-check\n',
      policy: { runAs: 'servix', workingDirectory: '/tmp' },
    });
    expect(created.status).toBe(201);
    const id = created.body.id as string;

    // Switch to admin: can create unprivileged drafts, blocked from root drafts by default
    await sql(`UPDATE member SET role = 'admin' WHERE "organizationId" = $1`, [orgId]);
    const adminUnpriv = await c.post('/server/automations', {
      name: 'Admin Unpriv',
      language: 'sh',
      source: '#!/bin/sh\necho ok\n',
      policy: { runAs: 'servix', workingDirectory: '/tmp' },
    });
    expect(adminUnpriv.status).toBe(201);

    const adminRoot = await c.post('/server/automations', {
      name: 'Admin Root Attempt',
      language: 'sh',
      source: '#!/bin/sh\nid\n',
      policy: { runAs: 'root', workingDirectory: '/tmp' },
    });
    expect(adminRoot.status).toBe(403);
    expect(adminRoot.body.code).toBe('PRIVILEGED_AUTOMATION_FORBIDDEN');

    // Switch to operator (with settings area): cannot edit/publish/read logs, can reach run endpoint
    await sql(`UPDATE member SET role = 'operator', areas = '{settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.post('/server/automations', { name: 'Nope', source: 'echo hi' })).status).toBe(403);
    expect((await c.get('/server/automations/runs/1769851800-48213/log')).status).toBe(403);
    expect((await c.get('/server/automations/export')).status).toBe(403);
    expect((await c.post(`/server/automations/${id}/publish`, {})).status).toBe(403);
    // Detail omits source & draft for operator lacking automation:read_logs
    const opDetail = await c.get(`/server/automations/${id}`);
    expect(opDetail.status).toBe(200);
    expect(opDetail.body.draft).toBeNull();
    expect(opDetail.body.publishedSource).toBeNull();

    // Switch to viewer (with settings area): can see summary only, cannot run/stop/edit/read logs
    await sql(`UPDATE member SET role = 'viewer', areas = '{settings}' WHERE "organizationId" = $1`, [orgId]);
    expect((await c.get(`/server/automations/${id}`)).status).toBe(200);
    expect((await c.post(`/server/automations/${id}/run`, {})).status).toBe(403);
    expect((await c.post('/server/automations/runs/1769851800-48213/stop', {})).status).toBe(403);
    expect((await c.get('/server/automations/runs/1769851800-48213/log')).status).toBe(403);
  });

  it('rejects malformed IDs, invalid cron schedules, traversal working directories and bad runAs', async () => {
    const { client: c } = await hostCompany();
    expect(
      (
        await c.post('/server/automations', {
          name: 'Bad Cwd',
          source: 'echo hi',
          policy: { runAs: 'servix', workingDirectory: '/var/../etc' },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await c.post('/server/automations', {
          name: 'Bad Cron',
          source: 'echo hi',
          trigger: { type: 'cron', expression: '99 * * * *', enabled: true },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await c.post('/server/automations', {
          name: 'Bad User',
          source: 'echo hi',
          policy: { runAs: 'root; id', workingDirectory: '/tmp' },
        })
      ).status,
    ).toBe(400);
    expect((await c.get('/server/automations/..%2Fetc')).status).toBe(400);
    expect((await c.get('/server/automations/runs/bad..run/log')).status).toBe(400);
  });

  it('serves audited templates, manages notification rules, and enforces secrets RBAC + step-up', async () => {
    const { client: c, orgId, password } = await hostCompany();

    // Templates endpoint
    const tpls = await c.get('/server/automations/templates');
    expect(tpls.status).toBe(200);
    expect(tpls.body.length).toBeGreaterThanOrEqual(8);

    // Every bundled shell template must pass non-executing syntax check (`sh -n` / `bash -n`)
    for (const tpl of AUTOMATION_TEMPLATES) {
      if (tpl.language === 'sh' || tpl.language === 'bash') {
        execFileSync(tpl.language, ['-n'], { input: tpl.source, encoding: 'utf8' });
      }
    }

    // Notification rule CRUD
    const created = await c.post('/server/automations', {
      name: 'Notified Script',
      language: 'sh',
      source: '#!/bin/sh\necho ok\n',
      policy: { runAs: 'servix', workingDirectory: '/tmp' },
    });
    const id = created.body.id as string;
    const savedRule = await c.req('PUT', `/api/v1/server/automations/${id}/notifications`, {
      enabled: true,
      onFailure: true,
      onTimeout: true,
      onSuccess: false,
      onRecovery: true,
      consecutiveFailures: 2,
      cooldownMin: 15,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      channels: ['in_app', 'email'],
    });
    expect(savedRule.status).toBe(200);
    expect(savedRule.body.consecutiveFailures).toBe(2);

    const detail = await c.get(`/server/automations/${id}`);
    expect(detail.body.notificationRule?.consecutiveFailures).toBe(2);

    // Secrets: requires step-up for owner, forbidden for admin/operator/viewer
    const secNoStepUp = await c.post('/server/automations/secrets', {
      name: 'DB_BACKUP_KEY',
      description: 'Backup encryption key',
      value: 'top-secret-value',
      scope: 'global',
    });
    expect(secNoStepUp.status).toBe(403);
    expect(secNoStepUp.body.code).toBe('STEP_UP_REQUIRED');

    await c.post('/me/step-up', { password });
    const secList = await c.get('/server/automations/secrets');
    expect(secList.status).toBe(200);
    expect(Array.isArray(secList.body)).toBe(true);

    await sql(`UPDATE member SET role = 'admin' WHERE "organizationId" = $1`, [orgId]);
    const adminCreateSec = await c.post('/server/automations/secrets', {
      name: 'ADMIN_SECRET',
      value: 'nope',
      scope: 'global',
    });
    expect(adminCreateSec.status).toBe(403);
  });

  it('evaluates notification consecutive failures, cooldown, quiet hours and recovery accurately', () => {
    const baseRule = {
      enabled: true,
      onFailure: true,
      onTimeout: true,
      onSuccess: false,
      onRecovery: true,
      consecutiveFailures: 2,
      cooldownMin: 30,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      channels: ['in_app' as const],
      failureStreak: 0,
      lastNotifiedAt: null as Date | null,
      lastStatus: null as string | null,
    };

    const noon = new Date(2026, 10, 19, 12, 0, 0);
    // 1st failure: below consecutiveFailures=2 threshold
    const f1 = evaluateNotificationRule(baseRule, { status: 'failed' }, noon);
    expect(f1).toEqual({ shouldNotify: false, reason: null, nextFailureStreak: 1, suppressedBy: 'threshold' });

    // 2nd failure: fires alert
    const f2 = evaluateNotificationRule({ ...baseRule, failureStreak: 1 }, { status: 'failed' }, noon);
    expect(f2).toEqual({ shouldNotify: true, reason: 'failure', nextFailureStreak: 2, suppressedBy: null });

    // 3rd failure within cooldown: suppressed
    const f3 = evaluateNotificationRule(
      { ...baseRule, failureStreak: 2, lastNotifiedAt: new Date(noon.getTime() - 5 * 60_000) },
      { status: 'failed' },
      noon,
    );
    expect(f3.shouldNotify).toBe(false);
    expect(f3.suppressedBy).toBe('cooldown');

    // Overnight quiet hours (23:30) suppresses non-recovery failure
    const lateNight = new Date(2026, 10, 19, 23, 30, 0);
    const quiet = evaluateNotificationRule({ ...baseRule, failureStreak: 1 }, { status: 'failed' }, lateNight);
    expect(quiet.shouldNotify).toBe(false);
    expect(quiet.suppressedBy).toBe('quiet_hours');

    // Recovery after failing streak notifies and resets streak to 0
    const rec = evaluateNotificationRule(
      { ...baseRule, failureStreak: 2, lastNotifiedAt: new Date(noon.getTime() - 5 * 60_000) },
      { status: 'success' },
      noon,
    );
    expect(rec).toEqual({ shouldNotify: true, reason: 'recovery', nextFailureStreak: 0, suppressedBy: null });
  });
});

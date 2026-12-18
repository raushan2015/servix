// Author: RAUSHAN KUMAR CHAUDHARY
import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AutomationHostOps } from '../src/settings/automations/fs-ops.js';
import { parseAllowedUsers } from '../src/settings/automations/capabilities.js';
import {
  BEGIN_AUTO_CRON,
  BEGIN_LEGACY_CRON,
  END_AUTO_CRON,
  END_LEGACY_CRON,
  parseUnmanagedCronLines,
  renderReconciledCrontab,
} from '../src/settings/automations/crontab.js';
import { readCompletionEvents, readRunLogChunk } from '../src/settings/automations/history.js';
import { migrateLegacyScheduledJobs } from '../src/settings/automations/migrate.js';
import { preflightAutomation } from '../src/settings/automations/preflight.js';
import {
  assertSafeAutomationId,
  assertWithinBase,
  readManifest,
  stageImmutableVersion,
  writeManifest,
  type StoredAutomation,
} from '../src/settings/automations/store.js';
import { publishAutomation, setAutomationEnabled } from '../src/settings/automations/actions.js';
import { exportAutomationBackup, restoreAutomationBackup } from '../src/settings/automations/backup.js';
import { deleteHostSecret, setHostSecret } from '../src/settings/automations/secrets.js';
import { restoreAutomations, startAutomationRun, stopAutomationRun } from '../src/settings/automations/supervisor.js';
import { tickOneTimeTriggers } from '../src/settings/automations/triggers.js';

const tempDirs: string[] = [];

function createLocalHostOps(): { ops: AutomationHostOps; root: string; getCrontab: () => string; setCrontab: (v: string) => void } {
  const root = mkdtempSync(join(tmpdir(), 'servix-auto-test-'));
  tempDirs.push(root);
  const baseDir = join(root, 'automations');
  const legacyDir = join(root, 'cron');
  let fakeCrontab = '';

  const ops: AutomationHostOps = {
    baseDir,
    legacyDir,
    async cmd(args, timeoutMs = 15_000, input?: string) {
      if (args[0] === 'crontab' && args[1] === '-l') {
        return { code: fakeCrontab ? 0 : 1, out: fakeCrontab, err: '' };
      }
      if (args[0] === 'crontab' && args[1] === '-') {
        fakeCrontab = input ?? '';
        return { code: 0, out: '', err: '' };
      }
      return new Promise((resolve) => {
        const child = spawn(args[0]!, args.slice(1), {
          env: {
            ...process.env,
            SERVIX_AUTOMATIONS_DIR: baseDir,
          },
          stdio: ['pipe', 'pipe', 'pipe'],
        });
        let out = '';
        let err = '';
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
        }, timeoutMs);
        child.stdout.on('data', (c: Buffer) => (out += c.toString('utf8')));
        child.stderr.on('data', (c: Buffer) => (err += c.toString('utf8')));
        child.on('close', (code) => {
          clearTimeout(timer);
          resolve({ code, out, err });
        });
        child.on('error', (e) => {
          clearTimeout(timer);
          resolve({ code: 127, out: '', err: e.message });
        });
        child.stdin.on('error', () => undefined);
        child.stdin.end(input ?? '');
      });
    },
    async cmdOk(args, timeoutMs, input) {
      const r = await this.cmd(args, timeoutMs, input);
      if (r.code !== 0) throw new Error(`${args[0]} failed (${r.code}): ${r.err || r.out}`);
      return r.out;
    },
    async read(path) {
      try {
        return readFileSync(path, 'utf8');
      } catch {
        return null;
      }
    },
    async write(path, content, mode = '600') {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, 'utf8');
      chmodSync(path, parseInt(mode, 8));
    },
    async stat(path) {
      try {
        const s = statSync(path);
        return { mtime: s.mtime, size: s.size, dir: s.isDirectory() };
      } catch {
        return null;
      }
    },
    async hasSystemd() {
      return false;
    },
    async timeZone() {
      return 'UTC';
    },
    async processRunning(name) {
      return name === 'cron';
    },
  };

  return { ops, root, getCrontab: () => fakeCrontab, setCrontab: (v) => (fakeCrontab = v) };
}

async function waitFor<T>(fn: () => Promise<T | null>, timeoutMs = 8_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val !== null) return val;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error('Timed out waiting for condition');
}

afterEach(() => {
  while (tempDirs.length) {
    const d = tempDirs.pop()!;
    rmSync(d, { recursive: true, force: true });
  }
});

describe('automation store & security boundaries', () => {
  it('rejects invalid IDs, path traversal, and symlink escapes', async () => {
    const { ops, root } = createLocalHostOps();
    expect(() => assertSafeAutomationId('../etc/passwd')).toThrow();
    expect(() => assertSafeAutomationId('ab')).toThrow();
    expect(() => assertWithinBase(ops.baseDir, '../../etc/shadow')).toThrow();

    // Symlink inside baseDir pointing outside must be rejected on manifest write
    mkdirSync(ops.baseDir, { recursive: true });
    const outside = join(root, 'outside.json');
    writeFileSync(outside, '{}');
    symlinkSync(outside, join(ops.baseDir, 'manifest.json'));
    await expect(
      writeManifest({ schemaVersion: 1, updatedAt: new Date().toISOString(), automations: [] }, ops),
    ).rejects.toThrow(/Symbolic links/);
  });

  it('rejects newer incompatible manifest schema versions on downgrade', async () => {
    const { ops } = createLocalHostOps();
    await ops.write(join(ops.baseDir, 'manifest.json'), JSON.stringify({ schemaVersion: 99, automations: [] }), '600');
    await expect(readManifest(ops)).rejects.toThrow(/newer than this Servix version/);
  });

  it('stages immutable version files and computes SHA-256 checksums', async () => {
    const { ops } = createLocalHostOps();
    const v1 = await stageImmutableVersion(
      {
        automationId: 'backup01',
        version: 1,
        language: 'sh',
        interpreter: '/bin/sh',
        source: '#!/bin/sh\necho hello\n',
        runAs: 'root',
        authoredBy: 'user-1',
        authoredByName: 'Raushan',
        note: 'Initial',
      },
      ops,
    );
    expect(v1.id).toMatch(/^v1-[a-f0-9]{8}$/);
    expect(v1.sourceHash).toHaveLength(64);
    expect(readFileSync(v1.sourcePath, 'utf8')).toContain('echo hello');
  });
});

describe('multi-distro capability parsing & preflight', () => {
  it('selects servix -> nobody -> root cleanly across distros', () => {
    const debian = 'root:x:0:0:root:/root:/bin/bash\nservix:x:998:998::/var/lib/servix:/usr/sbin/nologin\nnobody:x:65534:65534::/nonexistent:/usr/sbin/nologin\nalice:x:1000:1000::/home/alice:/bin/bash\n';
    expect(parseAllowedUsers(debian)).toEqual({
      allowedUsers: ['servix', 'nobody', 'root', 'alice'],
      defaultRunAs: 'servix',
    });

    const minimal = 'root:x:0:0:root:/root:/bin/ash\nnobody:x:65534:65534::/:/sbin/nologin\n';
    expect(parseAllowedUsers(minimal)).toEqual({
      allowedUsers: ['nobody', 'root'],
      defaultRunAs: 'nobody',
    });
  });

  it('validates shell syntax without executing commands and computes upcoming runs', async () => {
    const { ops, root } = createLocalHostOps();
    const marker = join(root, 'should-not-exist');
    const good = await preflightAutomation(
      {
        language: 'sh',
        source: `#!/bin/sh\ntouch "${marker}"\necho "ok"\n`,
        trigger: {
          type: 'cron',
          expression: '0 2 * * *',
          runAt: null,
          timezone: 'UTC',
          enabled: true,
          catchUpPolicy: 'skip',
          maxCatchUp: 1,
        },
        policy: {
          runAs: 'root',
          workingDirectory: '/tmp',
          args: [],
          variables: [],
          secretBindings: [],
          timeoutSec: 60,
          overlapPolicy: 'skip',
          maxParallel: 1,
          retryCount: 0,
          retryDelaySec: 10,
          logRetentionCount: 50,
          logRetentionDays: 30,
          maxLogBytes: 65536,
        },
      },
      ops,
    );
    expect(good.ok).toBe(true);
    expect(good.nextRuns).toHaveLength(5);
    expect(await ops.stat(marker)).toBeNull(); // Must NOT execute script during preflight!

    const badSyntax = await preflightAutomation(
      {
        language: 'sh',
        source: 'if [ 1 -eq 1 ]; then echo oops',
        trigger: {
          type: 'manual',
          expression: null,
          runAt: null,
          timezone: null,
          enabled: false,
          catchUpPolicy: 'skip',
          maxCatchUp: 1,
        },
        policy: {
          runAs: 'root',
          workingDirectory: '/nonexistent-servix-dir-xyz',
          args: [],
          variables: [],
          secretBindings: [],
          timeoutSec: 60,
          overlapPolicy: 'skip',
          maxParallel: 1,
          retryCount: 0,
          retryDelaySec: 10,
          logRetentionCount: 50,
          logRetentionDays: 30,
          maxLogBytes: 65536,
        },
      },
      ops,
    );
    expect(badSyntax.ok).toBe(false);
    expect(badSyntax.checks.find((c) => c.id === 'syntax')?.status).toBe('fail');
    expect(badSyntax.checks.find((c) => c.id === 'cwd')?.status).toBe('fail');
  });
});

describe('crontab reconciliation & legacy Scheduled Jobs migration', () => {
  it('replaces legacy and automation blocks atomically without touching unmanaged cron entries', () => {
    const existing = [
      '# User custom job',
      '15 4 * * * /usr/local/bin/custom-check.sh',
      '',
      BEGIN_LEGACY_CRON,
      '0 2 * * * /var/lib/servix/cron/run a1b2c3d4e5f6 # Old Job',
      END_LEGACY_CRON,
    ].join('\n');

    const auto: StoredAutomation = {
      id: 'a1b2c3d4e5f6',
      name: 'Old Job',
      description: '',
      category: 'backup',
      tags: ['migrated'],
      language: 'sh',
      interpreter: '/bin/sh',
      state: 'active',
      enabled: true,
      legacyJob: true,
      trigger: { type: 'cron', expression: '@daily', runAt: null, timezone: null, enabled: true, catchUpPolicy: 'skip', maxCatchUp: 1 },
      policy: {
        runAs: 'root',
        workingDirectory: '/tmp',
        args: [],
        variables: [],
        secretBindings: [],
        timeoutSec: 3600,
        overlapPolicy: 'skip',
        maxParallel: 1,
        retryCount: 0,
        retryDelaySec: 30,
        logRetentionCount: 50,
        logRetentionDays: 30,
        maxLogBytes: 1024 * 1024,
      },
      currentVersionId: 'v1-12345678',
      publishedVersion: 1,
      versions: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const { nextCrontab, activeCount } = renderReconciledCrontab(existing, [auto], '/var/lib/servix/automations', true);
    expect(activeCount).toBe(1);
    expect(nextCrontab).toContain('15 4 * * * /usr/local/bin/custom-check.sh');
    expect(nextCrontab).not.toContain(BEGIN_LEGACY_CRON);
    expect(nextCrontab).toContain(BEGIN_AUTO_CRON);
    expect(nextCrontab).toContain('0 0 * * * /var/lib/servix/automations/run a1b2c3d4e5f6 cron # Old Job');
    expect(nextCrontab).toContain(END_AUTO_CRON);

    const unmanaged = parseUnmanagedCronLines(nextCrontab, 'crontab (root)', false, 'root');
    expect(unmanaged).toHaveLength(1);
    expect(unmanaged[0]?.command).toBe('/usr/local/bin/custom-check.sh');
  });

  it('migrates legacy /var/lib/servix/cron jobs idempotently with backup and zero duplicates', async () => {
    const { ops, getCrontab, setCrontab } = createLocalHostOps();
    const legacyJobId = 'a1b2c3d4e5f6';
    mkdirSync(join(ops.legacyDir, 'runs', legacyJobId), { recursive: true });
    writeFileSync(
      join(ops.legacyDir, 'jobs.json'),
      JSON.stringify({
        version: 1,
        jobs: [
          {
            id: legacyJobId,
            name: 'Nightly DB Backup',
            description: 'Dump postgres',
            command: 'echo "legacy backup"',
            schedule: '0 3 * * *',
            category: 'backup',
            enabled: true,
            createdAt: '2026-10-01T00:00:00.000Z',
            updatedAt: '2026-10-02T00:00:00.000Z',
          },
        ],
      }),
    );
    writeFileSync(join(ops.legacyDir, 'history.log'), `S ${legacyJobId} 1769851800-1234 cron\nE ${legacyJobId} 1769851800-1234 1769851805 0\n`);
    writeFileSync(join(ops.legacyDir, 'runs', legacyJobId, '1769851800-1234.log'), 'legacy backup output\n');
    setCrontab(`0 1 * * * /usr/bin/external-task\n${BEGIN_LEGACY_CRON}\n0 3 * * * ${ops.legacyDir}/run ${legacyJobId} # Nightly DB Backup\n${END_LEGACY_CRON}\n`);

    const first = await migrateLegacyScheduledJobs(ops);
    expect(first.migrated).toBe(1);
    expect(first.activeCronCount).toBe(1);
    expect(first.backupPath).toBeTruthy();

    const tab = getCrontab();
    expect(tab).toContain('0 1 * * * /usr/bin/external-task');
    expect(tab).not.toContain(BEGIN_LEGACY_CRON);
    expect(tab.match(new RegExp(legacyJobId, 'g'))?.length).toBe(1);

    const manifest = await readManifest(ops);
    expect(manifest.automations).toHaveLength(1);
    expect(manifest.automations[0]?.policy.runAs).toBe('root');
    expect(manifest.automations[0]?.language).toBe('sh');
    expect(manifest.automations[0]?.legacyJob).toBe(true);

    // Migrated log chunk is readable
    const logChunk = await readRunLogChunk('1769851800-1234', { automationId: legacyJobId }, ops);
    expect(logChunk.text).toContain('legacy backup output');

    // Second migration call is a strict no-op
    const second = await migrateLegacyScheduledJobs(ops);
    expect(second.migrated).toBe(0);
    expect(second.activeCronCount).toBe(1);
  });
});

describe('runner execution, argv safety, stop, truncation, overlap & crash recovery', () => {
  it('runs a published script with exact argv, captures chunked logs, emits event, and enforces truncation', async () => {
    const { ops } = createLocalHostOps();
    const { summary } = await publishAutomation(
      {
        name: 'Argv and log test',
        description: '',
        category: 'custom',
        tags: [],
        language: 'sh',
        source: '#!/bin/sh\necho "ARG1=$1"\necho "VAR=$MY_VAR"\nseq 1 5000\n',
        trigger: { type: 'manual', expression: null, runAt: null, timezone: null, enabled: false, catchUpPolicy: 'skip', maxCatchUp: 1 },
        policy: {
          runAs: 'root',
          workingDirectory: '/tmp',
          args: ['hello; touch /tmp/should-not-run'],
          variables: [{ key: 'MY_VAR', value: 'servix-multi-distro' }],
          secretBindings: [],
          timeoutSec: 30,
          overlapPolicy: 'skip',
          maxParallel: 1,
          retryCount: 0,
          retryDelaySec: 5,
          logRetentionCount: 10,
          logRetentionDays: 7,
          maxLogBytes: 16_384,
        },
        enableSchedule: false,
      },
      ops,
    );

    const started = await startAutomationRun({ automationId: summary.id, idempotencyKey: 'idem_test_1234' }, ops);
    // Same idempotency key returns the exact same run without double-launching
    const dup = await startAutomationRun({ automationId: summary.id, idempotencyKey: 'idem_test_1234' }, ops);
    expect(dup.runId).toBe(started.runId);

    const finished = await waitFor(async () => {
      const chunk = await readRunLogChunk(started.runId, { automationId: summary.id, offset: 0, limit: 32_768 }, ops).catch(() => null);
      return chunk && chunk.status !== 'running' ? chunk : null;
    });

    expect(finished.status).toBe('success');
    expect(finished.truncated).toBe(true);
    expect(finished.text).toContain('ARG1=hello; touch /tmp/should-not-run');
    expect(finished.text).toContain('VAR=servix-multi-distro');
    expect(finished.text).toContain('[servix: output truncated at 16384 bytes]');

    // Verify incremental chunk polling
    const part1 = await readRunLogChunk(started.runId, { automationId: summary.id, offset: 0, limit: 1024 }, ops);
    const part2 = await readRunLogChunk(started.runId, { automationId: summary.id, offset: part1.nextOffset, limit: 1024 }, ops);
    expect(part1.nextOffset).toBe(1024);
    expect(part2.offset).toBe(1024);
    expect(part2.text.length).toBeGreaterThan(0);

    // Completion outbox event emitted
    const events = await readCompletionEvents(0, 10, ops);
    expect(events.some((e) => e.runId === started.runId && e.status === 'success')).toBe(true);
  });

  it('stops a running script by runId and skips overlapping runs when overlapPolicy is skip', async () => {
    const { ops } = createLocalHostOps();
    const { summary } = await publishAutomation(
      {
        name: 'Long sleep script',
        description: '',
        category: 'maintenance',
        tags: [],
        language: 'sh',
        source: '#!/bin/sh\necho "started"\nsleep 30\necho "finished"\n',
        trigger: { type: 'cron', expression: '0 * * * *', runAt: null, timezone: null, enabled: false, catchUpPolicy: 'skip', maxCatchUp: 1 },
        policy: {
          runAs: 'root',
          workingDirectory: '/tmp',
          args: [],
          variables: [],
          secretBindings: [],
          timeoutSec: 60,
          overlapPolicy: 'skip',
          maxParallel: 1,
          retryCount: 0,
          retryDelaySec: 5,
          logRetentionCount: 10,
          logRetentionDays: 7,
          maxLogBytes: 65_536,
        },
        enableSchedule: false,
      },
      ops,
    );

    const run1 = await startAutomationRun({ automationId: summary.id }, ops);
    await waitFor(async () => {
      const c = await readRunLogChunk(run1.runId, { automationId: summary.id }, ops).catch(() => null);
      return c && c.text.includes('started') ? c : null;
    });

    // Trigger overlapping second run — should be skipped!
    const run2 = await startAutomationRun({ automationId: summary.id }, ops);
    const run2Done = await waitFor(async () => {
      const c = await readRunLogChunk(run2.runId, { automationId: summary.id }, ops).catch(() => null);
      return c && c.status === 'skipped' ? c : null;
    });
    expect(run2Done.status).toBe('skipped');

    // Stop run1 cleanly by runId
    const stopRes = await stopAutomationRun(run1.runId, { automationId: summary.id, graceMs: 2_000 }, ops);
    expect(stopRes.stopped).toBe(true);
    expect(stopRes.status).toBe('cancelled');

    // Toggle schedule enable updates crontab
    const toggled = await setAutomationEnabled(summary.id, true, ops);
    expect(toggled.enabled).toBe(true);
  });

  it('reconciles orphaned running executions to interrupted on startup', async () => {
    const { ops } = createLocalHostOps();
    const runDir = join(ops.baseDir, 'runs', 'orphan01');
    mkdirSync(runDir, { recursive: true });
    writeFileSync(
      join(runDir, '1769851800-deadbeef.json'),
      JSON.stringify({
        id: '1769851800-deadbeef',
        automationId: 'orphan01',
        automationName: 'Orphaned Script',
        versionId: 'v1-12345678',
        versionNumber: 1,
        sourceHash: 'abc',
        trigger: 'cron',
        triggeredBy: null,
        triggeredByName: 'Scheduler',
        status: 'running',
        startedAt: '2026-11-18T00:00:00.000Z',
        finishedAt: null,
        durationSec: null,
        exitCode: null,
        signal: null,
        interpreter: '/bin/sh',
        runAs: 'root',
        pid: 999_999,
        runnerPid: 999_998,
        procStart: '12345',
        runnerStart: '12344',
        reason: null,
        truncated: false,
        logBytes: 0,
      }),
    );

    const res = await restoreAutomations(ops);
    expect(res.reconciled).toBe(1);
    const updated = JSON.parse(readFileSync(join(runDir, '1769851800-deadbeef.json'), 'utf8'));
    expect(updated.status).toBe('interrupted');
    expect(updated.finishedAt).toBeTruthy();
  });
});

describe('secrets injection & redaction, one-time triggers, and backup/restore', () => {
  it('injects sealed host secrets via env and redacts plaintext and base64 forms from logs', async () => {
    const { ops } = createLocalHostOps();
    const secretVal = 'S3rvix-Super-Secret-98765!';
    await setHostSecret('sec_db_01', secretVal, ops);

    const { summary } = await publishAutomation(
      {
        name: 'Secret Redaction Check',
        description: '',
        category: 'database',
        tags: [],
        language: 'sh',
        source: '#!/bin/sh\necho "RAW=$MY_SECRET"\necho "LEN=${#MY_SECRET}"\nprintf "%s" "$MY_SECRET" | base64 | tr -d "\\n"\necho ""\n',
        trigger: { type: 'manual', expression: null, runAt: null, timezone: null, enabled: false, catchUpPolicy: 'skip', maxCatchUp: 1 },
        policy: {
          runAs: 'root',
          workingDirectory: '/tmp',
          args: [],
          variables: [],
          secretBindings: [{ envName: 'MY_SECRET', secretId: 'sec_db_01', secretName: 'DB_PASS' }],
          timeoutSec: 30,
          overlapPolicy: 'skip',
          maxParallel: 1,
          retryCount: 0,
          retryDelaySec: 5,
          logRetentionCount: 10,
          logRetentionDays: 7,
          maxLogBytes: 65_536,
        },
        enableSchedule: false,
      },
      ops,
    );

    const started = await startAutomationRun({ automationId: summary.id }, ops);
    const done = await waitFor(async () => {
      const c = await readRunLogChunk(started.runId, { automationId: summary.id }, ops).catch(() => null);
      return c && c.status !== 'running' ? c : null;
    });

    expect(done.status).toBe('success');
    expect(done.text).toContain(`LEN=${secretVal.length}`);
    expect(done.text).toContain('RAW=[REDACTED]');
    expect(done.text).not.toContain(secretVal);
    expect(done.text).not.toContain(Buffer.from(secretVal, 'utf8').toString('base64'));

    await deleteHostSecret('sec_db_01', ops);
  });

  it('fires one-time triggers strictly once and disables them afterward', async () => {
    const { ops } = createLocalHostOps();
    const dueIso = new Date(Date.now() - 5_000).toISOString();
    const { summary } = await publishAutomation(
      {
        name: 'One-time Task',
        description: '',
        category: 'custom',
        tags: ['low-traffic'],
        language: 'sh',
        source: '#!/bin/sh\necho "one-time ran"\n',
        trigger: { type: 'one_time', expression: null, runAt: dueIso, timezone: null, enabled: true, catchUpPolicy: 'skip', maxCatchUp: 1 },
        policy: {
          runAs: 'root',
          workingDirectory: '/tmp',
          args: [],
          variables: [],
          secretBindings: [],
          timeoutSec: 30,
          overlapPolicy: 'skip',
          maxParallel: 1,
          retryCount: 0,
          retryDelaySec: 5,
          logRetentionCount: 10,
          logRetentionDays: 7,
          maxLogBytes: 65_536,
        },
        enableSchedule: true,
      },
      ops,
    );

    expect((await tickOneTimeTriggers(Date.now(), ops, () => true)).triggered).toEqual([]);
    const firstTick = await tickOneTimeTriggers(Date.now(), ops, () => false);
    expect(firstTick.triggered).toEqual([summary.id]);

    // Second tick must NOT re-fire!
    const secondTick = await tickOneTimeTriggers(Date.now() + 60_000, ops);
    expect(secondTick.triggered).toEqual([]);
  });

  it('exports and restores automations without duplicating cron triggers and blocks incompatible schema downgrades', async () => {
    const { ops, getCrontab } = createLocalHostOps();
    const { summary } = await publishAutomation(
      {
        name: 'Backup Restore Check',
        description: '',
        category: 'backup',
        tags: [],
        language: 'sh',
        source: '#!/bin/sh\necho "backup"\n',
        trigger: { type: 'cron', expression: '0 4 * * *', runAt: null, timezone: null, enabled: true, catchUpPolicy: 'skip', maxCatchUp: 1 },
        policy: {
          runAs: 'root',
          workingDirectory: '/tmp',
          args: [],
          variables: [],
          secretBindings: [],
          timeoutSec: 60,
          overlapPolicy: 'skip',
          maxParallel: 1,
          retryCount: 0,
          retryDelaySec: 5,
          logRetentionCount: 10,
          logRetentionDays: 7,
          maxLogBytes: 65_536,
        },
        enableSchedule: true,
      },
      ops,
    );

    const bundle = await exportAutomationBackup(ops);
    expect(bundle.automations).toHaveLength(1);

    // Restoring into a fresh host store restores script + single cron entry
    const target = createLocalHostOps();
    const restored = await restoreAutomationBackup(bundle, target.ops);
    expect(restored.restored).toBe(1);
    expect(restored.activeCronCount).toBe(1);
    expect(target.getCrontab().match(new RegExp(summary.id, 'g'))?.length).toBe(1);
    expect(getCrontab()).toContain(summary.id);

    // Newer backup schema must be rejected with clear error
    await expect(
      restoreAutomationBackup({ ...bundle, schemaVersion: 99 }, target.ops),
    ).rejects.toThrow(/newer than this Servix version/);
  });
});

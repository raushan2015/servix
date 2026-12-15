// Author: RAUSHAN KUMAR CHAUDHARY
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';

/**
 * Generates the standalone zero-dependency Node ESM runner installed at
 * `<baseDir>/runner.mjs`. Executed directly by host cron or detached manual
 * runs so scheduled automations keep working even when Servix web/API/agent
 * are stopped.
 */
export function buildNodeRunnerScript(baseDir: string): string {
  const escapedBase = JSON.stringify(baseDir);
  return `#!/usr/bin/env node
// Servix Automation standalone host runner (auto-generated — do not edit by hand).
import { spawn, execFileSync } from 'node:child_process';
import { createDecipheriv, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.SERVIX_AUTOMATIONS_DIR || ${escapedBase};
const MANIFEST_PATH = path.join(BASE, 'manifest.json');
const KEY_PATH = process.env.SERVIX_AUTOMATION_KEY || '/etc/servix/automation.key';

function argVal(flag, fallback = null) {
  const i = process.argv.indexOf(flag);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}

const automationId = process.argv[2] || '';
const trigger = process.argv[3] || 'cron';
const explicitRunId = argVal('--run-id');
const explicitVersionId = argVal('--version-id');
const triggeredBy = argVal('--actor-id');
const triggeredByName = argVal('--actor-name');

if (!/^[a-z0-9][a-z0-9_-]{3,47}$/.test(automationId)) process.exit(64);

const runId =
  explicitRunId && /^[a-z0-9][a-z0-9_-]{4,63}$/.test(explicitRunId)
    ? explicitRunId
    : \`\${Math.floor(Date.now() / 1000)}-\${process.pid}-\${randomBytes(2).toString('hex')}\`;

function writeAtomic(file, content, mode = 0o600) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = \`\${file}.\${process.pid}.\${randomBytes(3).toString('hex')}.tmp\`;
  fs.writeFileSync(tmp, content, { mode });
  fs.renameSync(tmp, file);
}

function readProcStart(pid) {
  try {
    const stat = fs.readFileSync(\`/proc/\${pid}/stat\`, 'utf8');
    const close = stat.lastIndexOf(')');
    if (close < 0) return null;
    const fields = stat.slice(close + 2).trim().split(/\\s+/);
    return fields[19] || null; // field 22 (starttime)
  } catch {
    return null;
  }
}

function isProcessAlive(pid, expectedStart) {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  const start = readProcStart(pid);
  if (!start) return false;
  if (expectedStart && start !== expectedStart) return false;
  return true;
}

function killGroup(pgid, sig) {
  if (!Number.isInteger(pgid) || pgid <= 1) return;
  try {
    process.kill(-pgid, sig);
  } catch {
    try {
      process.kill(pgid, sig);
    } catch {
      // already exited
    }
  }
}

function nextEventSeq() {
  const seqFile = path.join(BASE, 'state', 'event-seq');
  let cur = 0;
  try {
    cur = Number(fs.readFileSync(seqFile, 'utf8').trim()) || 0;
  } catch {
    cur = 0;
  }
  const next = cur + 1;
  writeAtomic(seqFile, \`\${next}\\n\`, 0o600);
  return next;
}

function emitCompletionEvent(runMeta, automationName) {
  const seq = nextEventSeq();
  const padded = String(seq).padStart(12, '0');
  const event = {
    seq,
    runId: runMeta.id,
    automationId: runMeta.automationId,
    automationName,
    versionId: runMeta.versionId,
    trigger: runMeta.trigger,
    status: runMeta.status,
    exitCode: runMeta.exitCode,
    startedAt: runMeta.startedAt,
    finishedAt: runMeta.finishedAt || new Date().toISOString(),
    durationSec: runMeta.durationSec,
    reason: runMeta.reason,
  };
  writeAtomic(path.join(BASE, 'events', \`\${padded}-\${runMeta.id}.json\`), JSON.stringify(event) + '\\n', 0o600);
}

function loadSecretValue(secretId) {
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(secretId)) return null;
  const file = path.join(BASE, 'secrets', \`\${secretId}.enc\`);
  if (!fs.existsSync(file)) return null;
  const keyFile = fs.existsSync(KEY_PATH) ? KEY_PATH : path.join(BASE, 'secrets', '.master.key');
  if (!fs.existsSync(keyFile)) return null;
  const key = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
  if (key.length !== 32) return null;
  const parts = fs.readFileSync(file, 'utf8').trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(parts[1], 'base64url'));
  decipher.setAuthTag(Buffer.from(parts[2], 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64url')), decipher.final()]).toString('utf8');
}

function resolveUidGid(user) {
  if (typeof process.getuid !== 'function' || process.getuid() !== 0 || !user || user === 'root') {
    return { uid: undefined, gid: undefined };
  }
  const uid = Number(execFileSync('id', ['-u', user], { encoding: 'utf8' }).trim());
  const gid = Number(execFileSync('id', ['-g', user], { encoding: 'utf8' }).trim());
  if (!Number.isInteger(uid) || !Number.isInteger(gid)) {
    throw new Error(\`Unable to resolve uid/gid for \${user}\`);
  }
  return { uid, gid };
}

function listActiveLocks(lockDir) {
  fs.mkdirSync(lockDir, { recursive: true, mode: 0o700 });
  const active = [];
  for (const name of fs.readdirSync(lockDir)) {
    if (!name.endsWith('.json')) continue;
    const full = path.join(lockDir, name);
    try {
      const data = JSON.parse(fs.readFileSync(full, 'utf8'));
      if (isProcessAlive(data.runnerPid, data.runnerStart) || isProcessAlive(data.pid, data.procStart)) {
        active.push({ file: full, data });
      } else {
        fs.rmSync(full, { force: true });
      }
    } catch {
      fs.rmSync(full, { force: true });
    }
  }
  return active;
}

function redactText(text, secrets) {
  let out = text;
  for (const s of secrets) {
    if (!s || s.length < 3) continue;
    out = out.split(s).join('[REDACTED]');
    const b64 = Buffer.from(s, 'utf8').toString('base64');
    if (b64.length >= 4) out = out.split(b64).join('[REDACTED]');
  }
  return out;
}

function pruneRuns(runDir, keepCount, keepDays) {
  if (!fs.existsSync(runDir)) return;
  const cutoffMs = Date.now() - Math.max(1, keepDays) * 86_400_000;
  const metas = [];
  for (const f of fs.readdirSync(runDir)) {
    if (!f.endsWith('.json')) continue;
    const full = path.join(runDir, f);
    try {
      const m = JSON.parse(fs.readFileSync(full, 'utf8'));
      if (m.status === 'running' || m.status === 'queued') continue;
      metas.push({ id: m.id, ts: Date.parse(m.startedAt) || 0, full });
    } catch {
      // ignore malformed
    }
  }
  metas.sort((a, b) => b.ts - a.ts);
  metas.forEach((m, idx) => {
    if (idx >= keepCount || (m.ts > 0 && m.ts < cutoffMs)) {
      fs.rmSync(m.full, { force: true });
      fs.rmSync(path.join(runDir, \`\${m.id}.log\`), { force: true });
    }
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  if (!fs.existsSync(MANIFEST_PATH)) process.exit(66);
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const automation = (manifest.automations || []).find((a) => a.id === automationId);
  if (!automation) process.exit(66);

  const versionId = explicitVersionId || automation.currentVersionId;
  const version = (automation.versions || []).find((v) => v.id === versionId);
  if (!version || !fs.existsSync(version.sourcePath)) process.exit(66);

  const runDir = path.join(BASE, 'runs', automationId);
  const lockDir = path.join(BASE, 'locks', \`\${automationId}.d\`);
  fs.mkdirSync(runDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(lockDir, { recursive: true, mode: 0o700 });

  const metaFile = path.join(runDir, \`\${runId}.json\`);
  const logFile = path.join(runDir, \`\${runId}.log\`);
  const lockFile = path.join(lockDir, \`\${runId}.json\`);

  const policy = automation.policy || {};
  const overlap = policy.overlapPolicy || 'skip';
  const maxParallel = Math.max(1, Number(policy.maxParallel || 1));
  const timeoutSec = Math.max(5, Number(policy.timeoutSec || 600));
  const retryCount = Math.max(0, Number(policy.retryCount || 0));
  const retryDelaySec = Math.max(1, Number(policy.retryDelaySec || 30));
  const maxLogBytes = Math.max(16384, Number(policy.maxLogBytes || 1048576));
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();

  const meta = {
    id: runId,
    automationId,
    automationName: automation.name,
    versionId: version.id,
    versionNumber: version.version,
    sourceHash: version.sourceHash,
    trigger,
    triggeredBy: triggeredBy || null,
    triggeredByName: triggeredByName || (trigger === 'cron' ? 'Scheduler' : null),
    status: 'running',
    startedAt,
    finishedAt: null,
    durationSec: null,
    exitCode: null,
    signal: null,
    interpreter: version.interpreter || automation.interpreter,
    runAs: policy.runAs || 'root',
    pid: null,
    pgid: null,
    runnerPid: process.pid,
    runnerStart: readProcStart(process.pid),
    procStart: null,
    reason: null,
    truncated: false,
    logBytes: 0,
  };

  // Handle overlap policy
  let active = listActiveLocks(lockDir);
  if (overlap === 'skip' && active.length > 0) {
    meta.status = 'skipped';
    meta.finishedAt = new Date().toISOString();
    meta.durationSec = 0;
    meta.reason = \`Skipped because run \${active[0].data.runId} is already active\`;
    writeAtomic(metaFile, JSON.stringify(meta, null, 2) + '\\n', 0o600);
    emitCompletionEvent(meta, automation.name);
    process.exit(0);
  } else if (overlap === 'parallel' && active.length >= maxParallel) {
    meta.status = 'skipped';
    meta.finishedAt = new Date().toISOString();
    meta.durationSec = 0;
    meta.reason = \`Skipped because max parallel limit (\${maxParallel}) is reached\`;
    writeAtomic(metaFile, JSON.stringify(meta, null, 2) + '\\n', 0o600);
    emitCompletionEvent(meta, automation.name);
    process.exit(0);
  } else if (overlap === 'replace' && active.length > 0) {
    for (const item of active) {
      if (item.data.pgid) killGroup(item.data.pgid, 'SIGTERM');
      if (item.data.runnerPid) {
        try { process.kill(item.data.runnerPid, 'SIGTERM'); } catch {}
      }
    }
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline && listActiveLocks(lockDir).length > 0) {
      await sleep(150);
    }
    for (const item of listActiveLocks(lockDir)) {
      if (item.data.pgid) killGroup(item.data.pgid, 'SIGKILL');
      fs.rmSync(item.file, { force: true });
    }
  } else if (overlap === 'queue' && active.length > 0) {
    meta.status = 'queued';
    writeAtomic(metaFile, JSON.stringify(meta, null, 2) + '\\n', 0o600);
    const waitDeadline = Date.now() + timeoutSec * 1000;
    while (listActiveLocks(lockDir).length > 0) {
      if (Date.now() >= waitDeadline) {
        meta.status = 'timed_out';
        meta.finishedAt = new Date().toISOString();
        meta.durationSec = Math.max(0, Math.round((Date.now() - startedMs) / 1000));
        meta.reason = 'Timed out while waiting in queue';
        writeAtomic(metaFile, JSON.stringify(meta, null, 2) + '\\n', 0o600);
        emitCompletionEvent(meta, automation.name);
        process.exit(124);
      }
      await sleep(250);
    }
    meta.status = 'running';
  }

  // Acquire lock
  writeAtomic(
    lockFile,
    JSON.stringify({
      runId,
      runnerPid: process.pid,
      runnerStart: meta.runnerStart,
      pid: null,
      pgid: null,
      procStart: null,
      startedAt,
    }) + '\\n',
    0o600,
  );

  // Prepare log file + env + secrets
  const logFd = fs.openSync(logFile, 'w', 0o600);
  let logBytes = 0;
  let truncated = false;
  const secretValues = [];

  const env = {
    PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    LANG: 'C.UTF-8',
    SERVIX_AUTOMATION_ID: automationId,
    SERVIX_AUTOMATION_NAME: automation.name,
    SERVIX_RUN_ID: runId,
    SERVIX_RUN_TRIGGER: trigger,
  };
  for (const v of policy.variables || []) {
    if (v && typeof v.key === 'string') env[v.key] = String(v.value ?? '');
  }
  for (const b of policy.secretBindings || []) {
    try {
      const val = loadSecretValue(b.secretId);
      if (val !== null) {
        env[b.envName] = val;
        secretValues.push(val);
      }
    } catch {
      // skip unreadable secret
    }
  }

  function appendLog(chunk) {
    if (truncated) return;
    const text = redactText(chunk.toString('utf8'), secretValues);
    const buf = Buffer.from(text, 'utf8');
    if (logBytes + buf.length <= maxLogBytes) {
      fs.writeSync(logFd, buf);
      logBytes += buf.length;
    } else {
      const remaining = Math.max(0, maxLogBytes - logBytes);
      if (remaining > 0) {
        fs.writeSync(logFd, buf.subarray(0, remaining));
        logBytes += remaining;
      }
      const notice = Buffer.from(\`\\n[servix: output truncated at \${maxLogBytes} bytes]\\n\`, 'utf8');
      fs.writeSync(logFd, notice);
      logBytes += notice.length;
      truncated = true;
    }
  }

  let cancelled = false;
  let activeChild = null;
  let activeKillTimer = null;

  function requestCancel(reason) {
    if (cancelled) return;
    cancelled = true;
    meta.reason = reason;
    if (activeChild && activeChild.pid) {
      killGroup(activeChild.pid, 'SIGTERM');
      activeKillTimer = setTimeout(() => {
        if (activeChild && activeChild.pid) killGroup(activeChild.pid, 'SIGKILL');
      }, 5000);
      activeKillTimer.unref();
    }
  }

  process.on('SIGTERM', () => requestCancel('Stopped by user'));
  process.on('SIGINT', () => requestCancel('Stopped by user'));

  let finalCode = 1;
  let finalSignal = null;
  let timedOut = false;

  try {
    const { uid, gid } = resolveUidGid(policy.runAs || 'root');
    const cwd = policy.workingDirectory && fs.existsSync(policy.workingDirectory) ? policy.workingDirectory : '/tmp';
    const args = Array.isArray(policy.args) ? policy.args.map(String) : [];

    for (let attempt = 0; attempt <= retryCount; attempt++) {
      if (cancelled) break;
      if (attempt > 0) {
        appendLog(Buffer.from(\`\\n[servix: retry attempt \${attempt}/\${retryCount} after \${retryDelaySec}s]\\n\`, 'utf8'));
        await sleep(retryDelaySec * 1000);
        if (cancelled) break;
      }

      timedOut = false;
      const result = await new Promise((resolve) => {
        const child = spawn(meta.interpreter, [version.sourcePath, ...args], {
          cwd,
          env,
          uid,
          gid,
          detached: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        activeChild = child;
        meta.pid = child.pid || null;
        meta.pgid = child.pid || null;
        meta.procStart = child.pid ? readProcStart(child.pid) : null;
        writeAtomic(metaFile, JSON.stringify(meta, null, 2) + '\\n', 0o600);
        writeAtomic(
          lockFile,
          JSON.stringify({
            runId,
            runnerPid: process.pid,
            runnerStart: meta.runnerStart,
            pid: meta.pid,
            pgid: meta.pgid,
            procStart: meta.procStart,
            startedAt,
          }) + '\\n',
          0o600,
        );

        let hardKill = null;
        const timer = setTimeout(() => {
          timedOut = true;
          meta.reason = \`Timed out after \${timeoutSec}s\`;
          if (child.pid) killGroup(child.pid, 'SIGTERM');
          hardKill = setTimeout(() => {
            if (child.pid) killGroup(child.pid, 'SIGKILL');
          }, 5000);
          hardKill.unref();
        }, timeoutSec * 1000);
        timer.unref();

        child.stdout.on('data', appendLog);
        child.stderr.on('data', appendLog);
        child.on('error', (err) => {
          clearTimeout(timer);
          if (hardKill) clearTimeout(hardKill);
          appendLog(Buffer.from(\`[servix: failed to launch interpreter: \${err.message}]\\n\`, 'utf8'));
          resolve({ code: 127, signal: null });
        });
        child.on('close', (code, signal) => {
          clearTimeout(timer);
          if (hardKill) clearTimeout(hardKill);
          if (activeKillTimer) clearTimeout(activeKillTimer);
          activeChild = null;
          resolve({ code, signal });
        });
      });

      finalCode = result.code;
      finalSignal = result.signal;
      if (cancelled || timedOut || finalCode === 0) break;
    }
  } catch (err) {
    appendLog(Buffer.from(\`[servix: runner error: \${err && err.message ? err.message : String(err)}]\\n\`, 'utf8'));
    finalCode = 1;
    meta.reason = err && err.message ? err.message : String(err);
  } finally {
    fs.closeSync(logFd);
    fs.rmSync(lockFile, { force: true });
    const finishedMs = Date.now();
    meta.finishedAt = new Date(finishedMs).toISOString();
    meta.durationSec = Math.max(0, Math.round((finishedMs - startedMs) / 1000));
    meta.exitCode = finalCode;
    meta.signal = finalSignal;
    meta.truncated = truncated;
    meta.logBytes = logBytes;
    if (cancelled) {
      meta.status = 'cancelled';
    } else if (timedOut) {
      meta.status = 'timed_out';
    } else if (finalCode === 0) {
      meta.status = 'success';
    } else {
      meta.status = 'failed';
    }
    writeAtomic(metaFile, JSON.stringify(meta, null, 2) + '\\n', 0o600);
    emitCompletionEvent(meta, automation.name);
    pruneRuns(runDir, Number(policy.logRetentionCount || 50), Number(policy.logRetentionDays || 30));
  }

  process.exit(meta.status === 'success' ? 0 : (typeof finalCode === 'number' ? finalCode : 1));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
`;
}

/**
 * Generates the portable POSIX `/bin/sh` entry point at `<baseDir>/run`.
 * Delegates to `<baseDir>/runner.mjs` using the detected host Node binary
 * (all native Servix hosts have Node), with a minimal POSIX fallback if Node
 * is absent from the host namespace.
 */
export function buildShellLauncher(baseDir: string, detectedNodePath: string | null): string {
  const nodeHint = detectedNodePath ? `"${detectedNodePath}"` : '""';
  return `#!/bin/sh
# Servix Automation host launcher (auto-generated — do not edit by hand).
# Usage: run <automation-id> [cron|manual|boot|one_time|recovery] [--run-id <id>] [--version-id <vid>]
D="${baseDir}"
NODE_BIN=${nodeHint}
if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ]; then
  exec "$NODE_BIN" "$D/runner.mjs" "$@"
fi
for cand in /opt/servix/node/bin/node /usr/bin/node /usr/local/bin/node; do
  if [ -x "$cand" ]; then
    exec "$cand" "$D/runner.mjs" "$@"
  fi
done
if command -v node >/dev/null 2>&1; then
  exec "$(command -v node)" "$D/runner.mjs" "$@"
fi
# Minimal POSIX fallback when Node.js is not present in this mount namespace.
id="$1"; trigger="\${2:-cron}"
case "$id" in ""|*[!a-z0-9_-]*) exit 64;; esac
script=$(ls -1t "$D/scripts/$id/versions/"* 2>/dev/null | head -n 1)
[ -f "$script" ] || exit 66
mkdir -p "$D/runs/$id"
run="$(date +%s)-$$"
/bin/sh "$script" > "$D/runs/$id/$run.log" 2>&1 < /dev/null
exit $?
`;
}

export async function ensureRunnerInstalled(ops: AutomationHostOps = defaultHostOps): Promise<{
  launcherPath: string;
  runnerPath: string;
}> {
  const launcherPath = `${ops.baseDir}/run`;
  const runnerPath = `${ops.baseDir}/runner.mjs`;
  const nodeProbe = await ops.cmd([
    'sh',
    '-c',
    'for c in /opt/servix/node/bin/node /usr/bin/node /usr/local/bin/node; do [ -x "$c" ] && { echo "$c"; exit 0; }; done; command -v node 2>/dev/null || true',
  ]);
  const detectedNode = nodeProbe.out.trim().split('\n')[0] || null;

  const runnerContent = buildNodeRunnerScript(ops.baseDir);
  const launcherContent = buildShellLauncher(ops.baseDir, detectedNode);

  if ((await ops.read(runnerPath)) !== runnerContent) {
    await ops.write(runnerPath, runnerContent, '700');
  }
  if ((await ops.read(launcherPath)) !== launcherContent) {
    await ops.write(launcherPath, launcherContent, '700');
  }
  return { launcherPath, runnerPath };
}

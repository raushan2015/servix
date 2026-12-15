// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  AutomationLanguage,
  AutomationPolicy,
  AutomationPreflightCheck,
  AutomationPreflightResult,
  AutomationTrigger,
} from '@servix/types';
import { nextCronWall, parseCron } from '@servix/validation';
import { fromWall, wallParts } from '../../host-time.js';
import { detectCapabilities, resolveInterpreter } from './capabilities.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';

export function computeNextRuns(trigger: AutomationTrigger, hostTz: string, count = 5, now = new Date()): string[] {
  if (trigger.type === 'one_time' && trigger.runAt) {
    const ts = Date.parse(trigger.runAt);
    return Number.isFinite(ts) && ts > now.getTime() ? [new Date(ts).toISOString()] : [];
  }
  if (trigger.type !== 'cron' || !trigger.expression) return [];
  const tz = trigger.timezone || hostTz;
  try {
    const parsed = parseCron(trigger.expression);
    if (parsed.reboot) return [];
    const results: string[] = [];
    let cursor = new Date(now.getTime());
    for (let i = 0; i < count; i++) {
      const w = wallParts(tz, cursor);
      const next = nextCronWall(parsed, w);
      if (!next) break;
      const instant = fromWall(tz, next.year, next.month, next.day, next.hour, next.minute);
      results.push(instant.toISOString());
      cursor = new Date(instant.getTime() + 60_000);
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Non-executing preflight validation: checks interpreter presence, parser/linter
 * syntax (never executes the script), working directory, run-as user, and trigger.
 */
export async function preflightAutomation(
  input: {
    language: AutomationLanguage;
    source: string;
    trigger: AutomationTrigger;
    policy: AutomationPolicy;
  },
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationPreflightResult> {
  const checks: AutomationPreflightCheck[] = [];
  const [caps, interp] = await Promise.all([detectCapabilities(ops), resolveInterpreter(input.language, ops)]);

  // 1. Interpreter availability
  if (!interp.available || !interp.path) {
    checks.push({
      id: 'interpreter',
      label: 'Interpreter',
      status: 'fail',
      detail: `${interp.label} is not installed on this host`,
    });
  } else {
    checks.push({
      id: 'interpreter',
      label: 'Interpreter',
      status: 'pass',
      detail: `${interp.path}${interp.version ? ` (${interp.version})` : ''}`,
    });
  }

  // 2. Non-executing syntax check
  if (interp.available && interp.path) {
    if (input.language === 'sh' || input.language === 'bash') {
      const r = await ops.cmd([interp.path, '-n'], 10_000, input.source);
      if (r.code === 0) {
        checks.push({ id: 'syntax', label: 'Syntax check', status: 'pass', detail: 'No syntax errors detected' });
      } else {
        const msg = (r.err || r.out).trim().split('\n').slice(0, 3).join(' | ') || 'Syntax check failed';
        checks.push({ id: 'syntax', label: 'Syntax check', status: 'fail', detail: msg });
      }
      if (caps.shellcheckAvailable) {
        const sc = await ops.cmd(['shellcheck', '-s', input.language, '-f', 'gcc', '-'], 10_000, input.source);
        if (sc.code === 0) {
          checks.push({ id: 'shellcheck', label: 'ShellCheck', status: 'pass', detail: 'No ShellCheck warnings' });
        } else {
          const lines = (sc.out || sc.err).trim().split('\n').filter(Boolean).slice(0, 3).join(' | ');
          checks.push({ id: 'shellcheck', label: 'ShellCheck', status: 'warn', detail: lines || 'ShellCheck reported warnings' });
        }
      }
    } else if (input.language === 'python3') {
      const r = await ops.cmd(
        [interp.path, '-c', 'import sys, ast; ast.parse(sys.stdin.read())'],
        10_000,
        input.source,
      );
      checks.push(
        r.code === 0
          ? { id: 'syntax', label: 'Syntax check', status: 'pass', detail: 'Valid Python 3 syntax' }
          : { id: 'syntax', label: 'Syntax check', status: 'fail', detail: (r.err || r.out).trim().slice(0, 240) },
      );
    } else if (input.language === 'node') {
      const r = await ops.cmd(
        [interp.path, '--input-type=module', '-e', 'import vm from "node:vm"; import fs from "node:fs"; new vm.Script(fs.readFileSync(0, "utf8"));'],
        10_000,
        input.source,
      );
      checks.push(
        r.code === 0
          ? { id: 'syntax', label: 'Syntax check', status: 'pass', detail: 'Valid JavaScript syntax' }
          : { id: 'syntax', label: 'Syntax check', status: 'warn', detail: (r.err || r.out).trim().slice(0, 240) },
      );
    }
  }

  // 3. Run-as account allowlist & existence
  const userAllowed = caps.allowedUsers.includes(input.policy.runAs);
  const userCheck = await ops.cmd(['id', '-u', input.policy.runAs], 5_000);
  if (!userAllowed || userCheck.code !== 0) {
    checks.push({
      id: 'run_as',
      label: 'Execution identity',
      status: 'fail',
      detail: `User "${input.policy.runAs}" is not available or not allowlisted on this host`,
    });
  } else if (input.policy.runAs === 'root') {
    checks.push({
      id: 'run_as',
      label: 'Execution identity',
      status: 'warn',
      detail: 'Runs as root (full host privileges; requires privileged authorization and step-up)',
    });
  } else {
    checks.push({
      id: 'run_as',
      label: 'Execution identity',
      status: 'pass',
      detail: `Runs as unprivileged user "${input.policy.runAs}"`,
    });
  }

  // 4. Working directory accessibility
  const cwdCheck = await ops.cmd(['sh', '-c', 'test -d "$1"', 'sh', input.policy.workingDirectory], 5_000);
  checks.push(
    cwdCheck.code === 0
      ? { id: 'cwd', label: 'Working directory', status: 'pass', detail: `${input.policy.workingDirectory} exists` }
      : { id: 'cwd', label: 'Working directory', status: 'fail', detail: `Directory does not exist: ${input.policy.workingDirectory}` },
  );

  // 5. Schedule & cron daemon readiness
  const nextRuns = computeNextRuns(input.trigger, caps.timeZone, 5);
  if (input.trigger.type === 'cron') {
    if (!input.trigger.expression) {
      checks.push({ id: 'schedule', label: 'Schedule', status: 'fail', detail: 'Missing cron expression' });
    } else if (input.trigger.enabled && !caps.cronRunning) {
      checks.push({
        id: 'schedule',
        label: 'Cron daemon',
        status: 'warn',
        detail: 'No active cron daemon was detected; scheduled runs will not fire until cron is running',
      });
    } else {
      checks.push({
        id: 'schedule',
        label: 'Schedule',
        status: 'pass',
        detail: caps.cronDaemon ? `Cron active (${caps.cronDaemon}) in ${input.trigger.timezone || caps.timeZone}` : `Cron schedule valid (${input.trigger.expression})`,
      });
    }
  } else if (input.trigger.type === 'one_time') {
    if (!input.trigger.runAt || Date.parse(input.trigger.runAt) <= Date.now()) {
      checks.push({ id: 'schedule', label: 'One-time trigger', status: 'warn', detail: 'Scheduled time is in the past' });
    } else {
      checks.push({ id: 'schedule', label: 'One-time trigger', status: 'pass', detail: `Scheduled for ${input.trigger.runAt}` });
    }
  } else if (input.trigger.type === 'boot') {
    checks.push({
      id: 'schedule',
      label: 'On-boot trigger',
      status: caps.cronRunning ? 'pass' : 'warn',
      detail: caps.cronRunning ? 'Will fire via @reboot when the host starts' : 'No cron daemon detected for @reboot trigger',
    });
  }

  const ok = !checks.some((c) => c.status === 'fail');
  return { ok, checks, nextRuns };
}

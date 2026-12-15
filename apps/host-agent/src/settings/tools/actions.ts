// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask } from '@servix/types';
import { AgentError, bad } from '../../http.js';
import { packageManager } from '../../runtime/package-managers/index.js';
import { hostPackageManager } from '../install-package.js';
import { startHostTask } from '../tasks.js';
import { toolPackages, toolSpec, type ToolSpec } from './catalog.js';

async function installer() {
  const pm = packageManager(await hostPackageManager());
  if (!pm) throw new AgentError(422, 'NO_PACKAGE_MANAGER', 'No supported package manager was found on this server — install it with your system tools.');
  return pm;
}

function verify(t: ToolSpec): string {
  const bins = t.check.map((c) => `{ ${c.split('|').map((b) => `command -v ${b} >/dev/null 2>&1`).join(' || ')}; }`);
  if (t.probe) bins.push(`{ ${t.probe}; }`);
  return bins.join(' && ');
}

export function steps(t: ToolSpec, pm: NonNullable<ReturnType<typeof packageManager>>): string {
  const pkgs = toolPackages(t, pm.key);
  if (!pkgs) throw new AgentError(422, 'NOT_PACKAGED', `${t.name} is not in this server's package source — install it with your system tools.`);
  // Chained with &&: a shell ignores `set -e` inside an `if` test, which is where the checklist runs these.
  const install = [pkgs.length ? pm.install(pkgs) : t.script, t.after, verify(t)].filter(Boolean).map((c) => `{ ${c}; }`).join(' && ');
  return t.before ? `( ${t.before}
${install} )` : install;
}

/** One tool, from an Install button inside a page: stops at the first error. */
export async function installTool(key: string): Promise<HostTask> {
  const t = toolSpec(key);
  if (!t) throw bad('INVALID_INPUT', `Unknown tool: ${key}`);
  const pm = await installer();
  return startHostTask(`Install ${t.name}`, `set -e; ${pm.refresh ? `${pm.refresh}; ` : ''}${steps(t, pm)}`, 30 * 60_000);
}

/**
 * The ticked lines of the Server Tools page, as one background task. Each tool
 * is installed on its own, so one that fails does not stop the others; the
 * task ends as failed when any of them did, and its log says which.
 */
export async function installTools(body: Record<string, unknown>): Promise<HostTask> {
  const keys = Array.isArray(body.keys) ? [...new Set(body.keys.filter((k): k is string => typeof k === 'string'))] : [];
  if (!keys.length) throw bad('INVALID_INPUT', 'keys: tick at least one tool');
  if (keys.length === 1) return installTool(keys[0]!);
  const pm = await installer();
  const specs = keys.map((k) => {
    const t = toolSpec(k);
    if (!t) throw bad('INVALID_INPUT', `Unknown tool: ${k}`);
    return t;
  });
  const blocks = specs.map((t) => `echo; echo "== ${t.name}"; if ${steps(t, pm)}; then ok="$ok ${t.key}"; echo "== ${t.name}: installed"; else failed="$failed ${t.key}"; echo "== ${t.name}: FAILED"; fi`);
  const script = `ok=; failed=; ${pm.refresh ? `${pm.refresh} || echo "The package list could not be refreshed; trying with the list this server already has."; ` : ''}${blocks.join('; ')}; echo; echo "Installed:$\{ok:- none}"; [ -z "$failed" ] || { echo "Failed:$failed"; exit 1; }`;
  return startHostTask('Install server tools', script, 60 * 60_000);
}

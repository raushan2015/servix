// Author: RAUSHAN KUMAR CHAUDHARY
import type { CliToolDefinition } from '@servix/ai';
import type { RuntimeDetection, RuntimeTask } from '@servix/types';
import { AgentError } from '../http.js';
import { stopAndRemoveHermesGatewayShell } from './hermes-messaging.js';
import { hermesBaseDir, runtimeEnv } from './paths.js';
import { planInstall } from './plan.js';
import type { Target } from './target.js';
import { busy, createTask, finishTask } from './tasks.js';

/**
 * Installs prerequisites (OS package manager), Node.js if needed, then the
 * CLIs, as a background task with a live log. Steps are idempotent: a second
 * run skips what is already there — or, as an update, brings it to its newest release.
 */
export function startInstall(orgId: string, target: Target, d: RuntimeDetection, tools: CliToolDefinition[], home: string, update = false): RuntimeTask {
  const plan = planInstall(d, tools, update);
  if (plan.blockers.length) throw new AgentError(422, 'CANNOT_INSTALL', plan.blockers.join(' '));
  const title = `${update ? 'Update' : 'Install'} ${tools.map((t) => t.name).join(', ')}`;
  if (busy(title)) throw new AgentError(409, 'INSTALL_RUNNING', 'This install is already running');

  const h = createTask(orgId, title, plan.steps.map((s) => s.title));
  const env: Record<string, string> = { ...runtimeEnv(d.toolsDir, home), TOOLS: d.toolsDir };
  // An explicit install or update from AI Agents is user-initiated: allow vendor self-updaters (`claude update`, etc.) to run.
  delete env.DISABLE_AUTOUPDATER;
  h.log(`Target: ${target.label} · ${d.os.name} · ${d.arch} · ${d.libc} · package manager: ${d.packageManager ?? 'none'}\n`);
  for (const n of plan.notes) h.log(`Note: ${n}\n`);

  void (async () => {
    for (const [i, s] of plan.steps.entries()) {
      h.step(i, 'running');
      h.log(`\n▶ ${s.title}\n`);
      const r = await target.exec(s.script, { env, onOutput: h.log, timeoutMs: 20 * 60_000 });
      const last = r.output.trim().split('\n').at(-1)?.slice(0, 200) ?? null;
      if (r.code === 0) {
        h.step(i, 'done', last);
        continue;
      }
      if (s.optional) {
        h.step(i, 'skipped', `exit ${r.code}`);
        continue;
      }
      h.step(i, 'failed', last);
      for (let j = i + 1; j < plan.steps.length; j++) h.step(j, 'skipped', null);
      // The last line a step prints before it gives up is its reason ("… was not installed by Servix"): the person reads it with the failure.
      return finishTask(h.task, `${s.title} failed (exit ${r.code})${last ? `: ${last}` : ''}`);
    }
    finishTask(h.task, null);
  })().catch((e: unknown) => finishTask(h.task, e instanceof Error ? e.message : String(e)));
  return h.task;
}

/**
 * Takes an agent CLI off the server: the npm package, or the program its installer put under the home folder.
 * Its settings and its sign-in stay where they are — the person may want the tool back, or uses it elsewhere.
 */
export async function uninstall(target: Target, d: RuntimeDetection, tool: CliToolDefinition, home: string): Promise<{ ok: boolean; output: string }> {
  const npm = tool.install.find((i) => i.kind === 'npm');
  const hermesBase = hermesBaseDir(d.os.family);
  const script = [
    npm ? `if [ -e "$TOOLS/npm/bin/${tool.binary}" ]; then npm uninstall -g ${npm.package} 2>&1 | tail -n 3; fi` : '',
    tool.uninstall ?? `rm -f "$HOME/.local/bin/${tool.binary}"`,
    tool.key === 'hermes'
      ? `${stopAndRemoveHermesGatewayShell(hermesBase)}\nrm -rf "$HOME/.hermes/hermes-agent" '${hermesBase}/install' '${hermesBase}/.local' '${hermesBase}/chat-sessions.json'`
      : '',
    `if command -v ${tool.binary} >/dev/null 2>&1; then echo "${tool.name} is still there: $(command -v ${tool.binary}) — it was not installed by Servix"; exit 1; fi`,
    `echo "${tool.name} was removed"`,
  ].join('\n');
  const r = await target.exec(script, { env: { ...runtimeEnv(d.toolsDir, home), TOOLS: d.toolsDir }, timeoutMs: 5 * 60_000 });
  return { ok: r.code === 0, output: r.output.trim().slice(-500) };
}

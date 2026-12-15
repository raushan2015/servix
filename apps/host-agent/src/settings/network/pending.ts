// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import type { NetPending } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostStat, hostWrite } from '../../host-fs.js';
import { AgentError, notFound } from '../../http.js';
import { sq, type ChangePlan } from './backends/types.js';
import { forgetDrivers } from './backends/detect.js';

const STATE = '/var/lib/servix/network';
const GRACE_S = 120;
let current: (NetPending & { dir: string }) | null = null;

/**
 * Network changes can cut the browser off from the server, so each one is
 * applied with a dead man's switch (like `netplan try`): the files it touches
 * are copied first, and a detached job on the host puts them back and
 * re-applies unless the page confirms within two minutes that it can still
 * reach the server. The job runs on the host, so it survives this agent,
 * the API and the web app restarting.
 */
export async function applyWithRollback(summary: string, plan: ChangePlan): Promise<NetPending> {
  if (current && Date.parse(current.revertAt) > Date.now() && (await hostStat(`${current.dir}/pending`))) throw new AgentError(409, 'CHANGE_PENDING', 'Confirm or wait for the previous network change first (it is rolled back automatically if not confirmed)');
  const id = randomUUID().slice(0, 8);
  const dir = `${STATE}/${id}`;
  await hostCmd(['sh', '-c', `mkdir -p ${sq(dir)} && find ${sq(STATE)} -mindepth 1 -maxdepth 1 -mtime +1 -exec rm -rf {} + 2>/dev/null; true`]);

  const restore: string[] = [];
  for (const [i, f] of plan.files.entries()) {
    if (await hostStat(f)) {
      await hostCmd(['cp', '-p', f, `${dir}/${i}`]);
      restore.push(`cp -p ${sq(`${dir}/${i}`)} ${sq(f)}`);
    } else restore.push(`rm -f ${sq(f)}`);
  }
  const revertScript = ['#!/bin/sh', `# ${summary.replace(/\n/g, ' ')}`, ...restore, plan.revert ?? plan.apply, ''].join('\n');
  await hostWrite(`${dir}/revert.sh`, revertScript, '700');
  await hostWrite(`${dir}/summary`, `${summary}\n`);
  await hostWrite(`${dir}/pending`, '');
  const revertNow = () => hostCmd(['sh', '-c', `rm -f ${sq(`${dir}/pending`)}; sh ${sq(`${dir}/revert.sh`)} > ${sq(`${dir}/revert.log`)} 2>&1`], 180_000);
  await hostCmd(['sh', '-c', `if command -v setsid >/dev/null; then S=setsid; else S=; fi; $S sh -c 'sleep ${GRACE_S}; if [ -e "$1/pending" ]; then rm -f "$1/pending"; sh "$1/revert.sh" > "$1/revert.log" 2>&1; fi' sh ${sq(dir)} </dev/null >/dev/null 2>&1 &`]);

  try {
    await plan.run();
  } catch (e) {
    await revertNow();
    throw e;
  }
  const r = await hostCmd(['sh', '-c', plan.apply], 150_000);
  forgetDrivers();
  if (r.code !== 0) {
    await revertNow();
    const why = (r.err || r.out).trim().split('\n').filter(Boolean).slice(-3).join(' ');
    throw new AgentError(422, 'APPLY_FAILED', `The change could not be applied and was undone${why ? `: ${why}` : ''}`);
  }
  current = { id, dir, summary, revertAt: new Date(Date.now() + GRACE_S * 1000).toISOString() };
  return { id, summary, revertAt: current.revertAt };
}

/** The browser can still reach the server: keep the change. */
export async function confirmChange(id: unknown): Promise<{ ok: true }> {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}$/.test(id)) throw notFound('Change');
  const dir = `${STATE}/${id}`;
  if (!(await hostStat(`${dir}/pending`))) throw new AgentError(410, 'ALREADY_REVERTED', 'This change was already rolled back');
  await hostCmd(['rm', '-f', `${dir}/pending`]);
  if (current?.id === id) current = null;
  return { ok: true };
}

/** Undo now instead of waiting. */
export async function revertChange(id: unknown): Promise<{ ok: true }> {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}$/.test(id)) throw notFound('Change');
  const dir = `${STATE}/${id}`;
  if (!(await hostStat(`${dir}/pending`))) throw new AgentError(410, 'ALREADY_REVERTED', 'This change was already rolled back or confirmed');
  await hostCmd(['sh', '-c', `rm -f ${sq(`${dir}/pending`)}; sh ${sq(`${dir}/revert.sh`)} > ${sq(`${dir}/revert.log`)} 2>&1`], 180_000);
  forgetDrivers();
  if (current?.id === id) current = null;
  return { ok: true };
}

export async function pendingChange(): Promise<NetPending | null> {
  if (!current) return null;
  if (Date.parse(current.revertAt) <= Date.now() || !(await hostStat(`${current.dir}/pending`))) return (current = null);
  return { id: current.id, summary: current.summary, revertAt: current.revertAt };
}

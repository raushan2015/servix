// Author: RAUSHAN KUMAR CHAUDHARY
import { setPriority } from 'node:os';
import type { ProcessSignal, ProcessSignalResult } from '@servix/types';
import { bad, str } from '../../http.js';
import type { ProcessSampler } from './sampler.js';

export const SIGNALS: ProcessSignal[] = ['TERM', 'KILL', 'HUP', 'INT', 'QUIT', 'STOP', 'CONT', 'USR1', 'USR2'];

/** init, kthreadd and this agent must never be signalled from the web page. */
const protectedPids = () => new Set([1, 2, process.pid, process.ppid]);

function signalOf(v: unknown): ProcessSignal {
  if (typeof v !== 'string' || !SIGNALS.includes(v as ProcessSignal)) throw bad('INVALID_INPUT', `signal: ${SIGNALS.join(', ')}`);
  return v as ProcessSignal;
}

async function send(sampler: ProcessSampler, pids: number[], signal: ProcessSignal): Promise<ProcessSignalResult> {
  const known = new Map((await sampler.list()).processes.map((p) => [p.pid, p]));
  const guard = protectedPids();
  const res: ProcessSignalResult = { sent: [], failed: [] };
  for (const pid of pids) {
    const p = known.get(pid);
    if (!p) res.failed.push({ pid, reason: 'No such process' });
    else if (guard.has(pid)) res.failed.push({ pid, reason: 'Protected system process' });
    else if (p.kernelThread) res.failed.push({ pid, reason: 'Kernel threads cannot be signalled' });
    else {
      try {
        process.kill(pid, `SIG${signal}`);
        res.sent.push(pid);
      } catch (e) {
        res.failed.push({ pid, reason: (e as NodeJS.ErrnoException).code === 'ESRCH' ? 'Already exited' : 'Not permitted' });
      }
    }
  }
  return res;
}

export function signalPids(sampler: ProcessSampler, body: Record<string, unknown>): Promise<ProcessSignalResult> {
  const pids = Array.isArray(body.pids) ? body.pids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  if (!pids.length || pids.length > 500) throw bad('INVALID_INPUT', 'pids: 1–500 process ids');
  return send(sampler, [...new Set(pids)], signalOf(body.signal ?? 'TERM'));
}

/** Every process whose name (comm) is exactly `name`. */
export async function signalByName(sampler: ProcessSampler, body: Record<string, unknown>): Promise<ProcessSignalResult> {
  const name = str(body.name, 'name', 64).trim();
  const pids = (await sampler.list()).processes.filter((p) => p.name === name && !p.kernelThread).map((p) => p.pid);
  if (!pids.length) throw bad('NOT_FOUND', `No process named ${name}`);
  return send(sampler, pids, signalOf(body.signal ?? 'TERM'));
}

export async function renice(sampler: ProcessSampler, body: Record<string, unknown>): Promise<{ ok: true }> {
  const pid = Number(body.pid);
  const nice = Number(body.nice);
  if (!Number.isInteger(nice) || nice < -20 || nice > 19) throw bad('INVALID_INPUT', 'nice: -20 to 19');
  const p = (await sampler.list()).processes.find((x) => x.pid === pid);
  if (!p || protectedPids().has(pid) || p.kernelThread) throw bad('INVALID_INPUT', 'That process cannot be changed');
  setPriority(pid, nice);
  return { ok: true };
}

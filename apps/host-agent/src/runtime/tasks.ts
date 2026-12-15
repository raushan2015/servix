// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import type { RuntimeInstallStep, RuntimeTask } from '@servix/types';

const tasks = new Map<string, RuntimeTask>();
const LOG_MAX = 64 * 1024;

export interface TaskHandle {
  task: RuntimeTask;
  log(chunk: string): void;
  step(i: number, state: RuntimeInstallStep['state'], detail?: string | null): void;
}

/** A background job (an install, an update) with steps and a rolling log. Finished tasks are kept for a day. */
export function createTask(orgId: string, title: string, steps: string[]): TaskHandle {
  const task: RuntimeTask = {
    id: randomUUID(),
    kind: 'install',
    orgId,
    title,
    state: 'running',
    steps: steps.map((t) => ({ title: t, state: 'pending', detail: null })),
    log: '',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
  };
  tasks.set(task.id, task);
  return {
    task,
    log: (c) => {
      task.log = (task.log + c).slice(-LOG_MAX);
    },
    step: (i, state, detail) => {
      const s = task.steps[i];
      if (!s) return;
      s.state = state;
      if (detail !== undefined) s.detail = detail;
    },
  };
}

export function finishTask(task: RuntimeTask, error: string | null) {
  task.state = error ? 'failed' : 'done';
  task.error = error;
  task.finishedAt = new Date().toISOString();
}

export function listRuntimeTasks(orgId: string): RuntimeTask[] {
  const cutoff = Date.now() - 24 * 3600_000;
  for (const [id, t] of tasks) if (t.finishedAt && Date.parse(t.finishedAt) < cutoff) tasks.delete(id);
  return [...tasks.values()].filter((t) => t.orgId === orgId).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** A task, only for the organization that started it. */
export const runtimeTask = (id: string, orgId: string) => {
  const t = tasks.get(id);
  return t && t.orgId === orgId ? t : null;
};

/** One install of the same tools at a time, so two clicks don't race each other. */
export const busy = (title: string) => [...tasks.values()].some((t) => t.state === 'running' && t.title === title);

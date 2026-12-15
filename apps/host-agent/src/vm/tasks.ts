// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import type { VmTask } from '@servix/types';

const tasks = new Map<string, VmTask>();

/** Run `work` in the background; it reports progress through `update`. Finished tasks are kept for an hour. */
export function startTask(
  kind: VmTask['kind'],
  title: string,
  work: (update: (progress: number | null, message?: string) => void) => Promise<string | void>,
): VmTask {
  const task: VmTask = {
    id: randomUUID(),
    kind,
    title,
    state: 'running',
    progress: 0,
    message: null,
    startedAt: new Date().toISOString(),
  };
  tasks.set(task.id, task);
  void work((progress, message) => {
    task.progress = progress;
    if (message !== undefined) task.message = message;
  }).then(
    (msg) => Object.assign(task, { state: 'done', progress: 100, message: msg ?? task.message }),
    (e: unknown) =>
      Object.assign(task, { state: 'failed', message: e instanceof Error ? e.message : String(e) }),
  );
  return task;
}

export function listTasks(): VmTask[] {
  const cutoff = Date.now() - 60 * 60_000;
  for (const [id, t] of tasks)
    if (t.state !== 'running' && Date.parse(t.startedAt) < cutoff) tasks.delete(id);
  return [...tasks.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export const runningTask = (title: string) =>
  [...tasks.values()].some((t) => t.state === 'running' && t.title === title);

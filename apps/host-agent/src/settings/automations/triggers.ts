// Author: RAUSHAN KUMAR CHAUDHARY
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import { readManifest, writeManifest, type StoredAutomation } from './store.js';
import { startAutomationRun } from './supervisor.js';

/**
 * Evaluates due `one_time` triggers once and immediately disables them so they
 * never execute twice, even across host-agent restarts.
 */
export async function tickOneTimeTriggers(
  nowMs = Date.now(),
  ops: AutomationHostOps = defaultHostOps,
  defer?: (name: string) => boolean,
): Promise<{ triggered: string[] }> {
  const manifest = await readManifest(ops);
  const triggered: string[] = [];
  let changed = false;

  const updated: StoredAutomation[] = manifest.automations.map((a) => {
    if (a.state === 'archived' || !a.enabled || !a.trigger.enabled) return a;
    if (a.trigger.type !== 'one_time' || !a.trigger.runAt) return a;
    const dueMs = Date.parse(a.trigger.runAt);
    if (!Number.isFinite(dueMs) || dueMs > nowMs) return a;

    // Keep the original due time until spare capacity is sustained. Never defer unrelated jobs.
    if (a.tags.includes('low-traffic') && defer?.(a.name)) return a;
    triggered.push(a.id);
    changed = true;
    return {
      ...a,
      enabled: false,
      state: 'paused',
      trigger: { ...a.trigger, enabled: false },
      updatedAt: new Date(nowMs).toISOString(),
    };
  });

  if (changed) {
    await writeManifest({ ...manifest, automations: updated }, ops);
    for (const id of triggered) {
      await startAutomationRun(
        {
          automationId: id,
          trigger: 'one_time',
          actorName: 'One-Time Scheduler',
        },
        ops,
      ).catch(() => undefined);
    }
  }

  return { triggered };
}

export function startOneTimeTriggerScheduler(ops: AutomationHostOps = defaultHostOps, defer?: (name: string) => boolean): () => void {
  let running = false;
  const run = () => {
    if (running) return;
    running = true;
    void tickOneTimeTriggers(Date.now(), ops, defer).catch(() => undefined).finally(() => { running = false; });
  };
  const initial = setTimeout(run, 10_000);
  initial.unref();
  const interval = setInterval(run, 30_000);
  interval.unref();
  return () => {
    clearTimeout(initial);
    clearInterval(interval);
  };
}

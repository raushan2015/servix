// Author: RAUSHAN KUMAR CHAUDHARY
import { appendFile, readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { createPrismaClient } from '@servix/database';
import { expect } from 'vitest';
import { digestJson } from '../../src/modules/compute/adapters/integrity.js';

async function record(label: string, value: string) {
  console.info(label, value);
  if (process.env.SERVIX_TEST_TRIAL_LOG) {
    await appendFile(process.env.SERVIX_TEST_TRIAL_LOG, label + ' ' + value + '\n', { mode: 0o600 });
  }
}

async function requireCapacity() {
  const memory = await readFile('/proc/meminfo', 'utf8');
  const psi = await readFile('/proc/pressure/memory', 'utf8');
  // Called after both API fixtures have started. Keep sixteen times the
  // two 128 MiB container limits available and reject sustained pressure.
  const minAvailableKiB = 16 * 2 * 128 * 1024;
  if (!(Number(memory.match(/MemAvailable:\s+(\d+)/)?.[1]) >= minAvailableKiB &&
        Number(psi.match(/full avg10=([\d.]+)/)?.[1]) < 1)) throw new Error('Insufficient spare capacity for paired trials');
}

// Deliberately low rate, one outstanding authenticated read on the isolated origin API.
async function sampleService(
  read: () => Promise<{ status: number }>, done: () => boolean,
  currentRun?: () => number | undefined,
) {
  const modes: [number[], number[]] = [[], []];
  let errors = 0;
  const times: number[] = [];
  while (!done() && times.length < 600) {
    const mode = currentRun?.();
    const start = performance.now();
    if ((await read().catch(() => null))?.status !== 200) errors++;
    const ms = performance.now() - start;
    times.push(ms);
    if (mode != null) modes[mode]!.push(ms);
    await sleep(100);
  }
  function summarize(values: number[]) {
    values.sort((a, b) => a - b);
    const percentile = (p: number) => Number(values[Math.ceil(values.length * p) - 1]?.toFixed(2));
    return { requests: values.length, p95Ms: percentile(0.95), p99Ms: percentile(0.99) };
  }
  return { ...summarize(times), errors,
    ...(currentRun && { localOnly: summarize(modes[0]), shared: summarize(modes[1]) }),
  };
}

export async function runPairedTrials(
  originUrl: string, providerUrl: string, local: string, peer: string,
  read: () => Promise<{ status: number }>,
  run: (name: string, strategy: 'local_only' | 'parallel_batch') => Promise<{ status: number; body: { id: string } }>,
) {
  const db = createPrismaClient(originUrl);
  const destination = createPrismaClient(providerUrl);
  try {
    await requireCapacity();
    const start = Date.now();
    const baseline = await sampleService(read, () => Date.now() - start >= 12000);
    await record('Service baseline', JSON.stringify(baseline));
    expect(baseline.errors).toBe(0);
    let done = false;
    let active: number | undefined;
    const sampling = sampleService(read, () => done, () => active);
    try {
      for (let n = 0; n < 3; n++) {
        await requireCapacity();
        // Alternate order to reduce cold-start bias. Both runs use identical data and quotas.
        const strategies = ['local_only', 'parallel_batch'] as const;
        let checksum: string | null = null;
        for (const index of n % 2 ? [1, 0] : [0, 1]) {
          active = index;
          const response = await run('paired-' + n + '-' + index, strategies[index]!);
          active = undefined;
          expect(response.status).toBe(200);
          const plan = await db.computeWorkloadPlan.findUniqueOrThrow({ where: { id: response.body.id } });
          expect(plan.state).toBe('completed');
          expect(plan.outputSummary).toMatchObject({ unitsProcessed: 64, iterationsProcessed: 192_000_000 });
          if (checksum) expect(plan.outputChecksumSha256).toBe(checksum);
          checksum = plan.outputChecksumSha256;
          expect(plan.outputChecksumSha256).toBe(digestJson(plan.outputSummary));
          const children = await db.computeWorkload.findMany({ where: { parentPlanId: plan.id } });
          expect(children.length).toBeGreaterThan(0);
          const remote = children.filter((child) => child.executionInstallationId !== local);
          for (const child of children) expect(child.state).toBe('completed');
          for (const child of remote) {
            expect(child.executionInstallationId).toBe(peer);
            const provider = await destination.computeWorkload.findUniqueOrThrow({ where: { id: child.id } });
            expect(provider).toMatchObject({ remoteAttemptId: child.activeAttemptId, state: 'completed', executionInstallationId: peer });
          }
          if (!index) expect(remote).toHaveLength(0);
          else {
            expect(remote.length).toBeGreaterThan(0);
            expect(Number(plan.totalTransferredBytes)).toBeGreaterThan(0);
            for (const child of remote) expect(child.transferDurationMs).toBeGreaterThanOrEqual(0);
          }
          expect(plan.actualDurationMs).toBeGreaterThan(0);
          expect(plan.measuredDistributedMs != null).toBe(remote.length > 0);
          await record('Paired trial', JSON.stringify({
            n, index, peer: remote.length ? peer : null, remote: remote.length, local: children.length - remote.length,
            plan: plan.chosenPlan, ms: plan.actualDurationMs, checksum,
            bytes: Number(plan.totalTransferredBytes), retries: children.reduce((sum, c) => sum + c.retryCount, 0),
            transferMs: children.reduce((sum, c) => sum + (c.transferDurationMs ?? 0), 0),
          }));
        }
      }
    } finally {
      done = true;
      const loaded = await sampling;
      await record('Service during trials', JSON.stringify(loaded));
      expect(loaded.errors).toBe(0);
    }
  } finally {
    await destination.$disconnect();
    await db.$disconnect();
  }
}

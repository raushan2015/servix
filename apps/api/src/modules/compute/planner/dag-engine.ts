// Author: RAUSHAN KUMAR CHAUDHARY
export interface DagStage {
  id: string;
  dependsOn: string[];
  durationMs: number;
  condition?: 'success' | 'always' | 'failure';
}
export function buildPartitionDag(input: {
  prepareMs: number;
  partitions: Array<{ id: string; durationMs: number; dependsOn?: string[] }>;
  aggregateMs: number;
  validateMs: number;
}): DagStage[] {
  const stages = [
    { id: 'prepare', durationMs: input.prepareMs, dependsOn: [] },
    ...input.partitions.map((p) => ({ ...p, dependsOn: ['prepare', ...(p.dependsOn ?? [])] })),
    {
      id: 'aggregate',
      durationMs: input.aggregateMs,
      dependsOn: input.partitions.length ? input.partitions.map((p) => p.id) : ['prepare'],
    },
    { id: 'validate', durationMs: input.validateMs, dependsOn: ['aggregate'] },
  ];
  analyzeDag(stages);
  return stages;
}
export function analyzeDag(stages: DagStage[]) {
  const byId = new Map(stages.map((s) => [s.id, s]));
  if (byId.size !== stages.length) throw new Error('Duplicate stage ID');
  const degree = new Map<string, number>(),
    children = new Map<string, string[]>();
  const order: string[] = [];
  for (const s of stages) {
    if (!s.id || !Number.isFinite(s.durationMs) || s.durationMs < 0)
      throw new Error('Invalid stage');
    degree.set(s.id, s.dependsOn.length);
    if (!s.dependsOn.length) order.push(s.id);
    for (const parent of s.dependsOn) {
      if (!byId.has(parent)) throw new Error('Missing dependency ' + parent);
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent)!.push(s.id);
    }
  }
  const finish = new Map<string, number>();
  let criticalPathMs = 0;
  for (const id of order) {
    const s = byId.get(id)!;
    const end = s.durationMs + s.dependsOn.reduce((max, d) => Math.max(max, finish.get(d)!), 0);
    finish.set(id, end);
    criticalPathMs = Math.max(criticalPathMs, end);
    for (const child of children.get(id) ?? []) {
      const left = degree.get(child)! - 1;
      degree.set(child, left);
      if (!left) order.push(child);
    }
  }
  if (order.length !== stages.length) {
    // Every unvisited stage has at least one unvisited predecessor.
    let id = stages.find((s) => degree.get(s.id))!.id;
    const trace = new Map<string, number>();
    while (!trace.has(id)) {
      trace.set(id, trace.size);
      id = byId.get(id)!.dependsOn.find((d) => degree.get(d))!;
    }
    throw new Error(
      'Dependency cycle ' + [...trace.keys(), id].slice(trace.get(id)).reverse().join(' -> '),
    );
  }
  return { order, criticalPathMs, finishMs: Object.fromEntries(finish) };
}

type StageState = 'running' | 'succeeded' | 'failed' | 'blocked';
export function evaluateReadiness(stages: DagStage[], states: Record<string, StageState>) {
  const byId = new Map(stages.map((s) => [s.id, s]));
  const status = new Map(Object.entries(states));
  const ready: string[] = [],
    blocked: string[] = [];
  for (const id of analyzeDag(stages).order) {
    if (status.has(id)) continue;
    const { dependsOn, condition = 'success' } = byId.get(id)!;
    const failed = dependsOn.some((d) => ['failed', 'blocked'].includes(status.get(d) ?? ''));
    const done = dependsOn.every((d) => status.has(d) && status.get(d) !== 'running');
    if ((condition === 'success' && failed) || (condition === 'failure' && done && !failed)) {
      status.set(id, 'blocked');
      blocked.push(id);
    } else if (done) ready.push(id);
  }
  return { ready, blocked };
}

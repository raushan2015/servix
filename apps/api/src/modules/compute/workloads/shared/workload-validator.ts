// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ComputeCheckpointSupport,
  ComputeDataLocalityMode,
  ComputePreemptionBehavior,
  ComputeSideEffectMode,
  ComputeStateOwnership,
  ComputeWorkloadCapability,
  ComputeWorkloadState,
} from '@servix/types';
import type { SubmitComputeWorkloadInput } from '@servix/validation';
import { badRequest } from '../../../../core/errors/problem.js';

export const WORKLOAD_STATE_TRANSITIONS: Record<ComputeWorkloadState, readonly ComputeWorkloadState[]> = {
  submitted: ['validating', 'cancel_requested', 'cancelled', 'failed'],
  validating: ['queued', 'failed', 'cancelled'],
  queued: ['scheduling', 'preparing', 'running', 'cancel_requested', 'cancelled', 'failed'],
  scheduling: ['queued', 'reserving', 'transferring', 'preparing', 'running', 'retrying', 'cancel_requested', 'cancelled', 'failed'],
  reserving: ['transferring', 'preparing', 'queued', 'retrying', 'cancel_requested', 'cancelled', 'failed'],
  transferring: ['preparing', 'running', 'queued', 'retrying', 'cancel_requested', 'cancelled', 'failed', 'outcome_unknown'],
  preparing: ['running', 'queued', 'preempted', 'retrying', 'cancel_requested', 'cancelled', 'failed', 'reconciling'],
  running: ['collecting_results', 'completed', 'preempted', 'cancel_requested', 'cancelled', 'failed', 'reconciling', 'outcome_unknown'],
  collecting_results: ['completed', 'failed', 'preempted', 'reconciling', 'outcome_unknown'],
  completed: [],
  failed: ['retrying', 'queued', 'preparing'],
  cancel_requested: ['cancelled', 'reconciling', 'failed'],
  cancelled: [],
  preempted: ['retrying', 'queued', 'scheduling', 'preparing', 'cancelled', 'failed'],
  retrying: ['queued', 'scheduling', 'failed', 'cancelled'],
  reconciling: ['completed', 'failed', 'cancelled', 'preempted', 'retrying', 'outcome_unknown'],
  outcome_unknown: ['completed', 'failed', 'cancelled', 'preempted', 'retrying'],
};

export function assertValidWorkloadTransition(from: ComputeWorkloadState, to: ComputeWorkloadState): void {
  if (from === to) return;
  const allowed = WORKLOAD_STATE_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw badRequest('INVALID_WORKLOAD_TRANSITION', `Cannot transition workload from "${from}" to "${to}"`);
  }
}

export interface WorkloadSemantics {
  capabilities: readonly string[];
  distributionStrategy: string;
  hopCount: number;
  sideEffects: ComputeSideEffectMode | string;
  idempotent: boolean;
  duplicateExecutionTolerant: boolean;
  stateOwnership: ComputeStateOwnership | string;
  checkpointSupport?: ComputeCheckpointSupport | string;
  preemptionBehavior?: ComputePreemptionBehavior | string;
  dataLocality: ComputeDataLocalityMode | string;
}

export function isWorkloadRetrySafe(wl: Pick<WorkloadSemantics, 'capabilities' | 'sideEffects' | 'idempotent' | 'stateOwnership'>): boolean {
  const retryCap = wl.capabilities.includes('restartable') || wl.capabilities.includes('stateless');
  if (!retryCap) return false;
  if (wl.sideEffects === 'none') return true;
  if (wl.sideEffects === 'idempotent' && wl.idempotent) return true;
  return false;
}

export function canRetryAfterUnknownOutcome(
  wl: Pick<WorkloadSemantics, 'capabilities' | 'sideEffects' | 'idempotent' | 'stateOwnership' | 'duplicateExecutionTolerant'>,
): boolean {
  return isWorkloadRetrySafe(wl) && wl.duplicateExecutionTolerant === true;
}

export function isRemoteExecutionEligible(
  capabilities: readonly string[],
  strategy: string,
  hopCount: number,
  semantics?: {
    dataLocality?: string;
    sideEffects?: string;
    idempotent?: boolean;
  },
): boolean {
  if (hopCount >= 1) return false;
  if (strategy === 'local_only') return false;
  if (semantics?.dataLocality === 'strict_local') return false;
  return capabilities.includes('remotely_executable') && !capabilities.includes('local_only');
}

export function validateWorkloadDefinition(input: SubmitComputeWorkloadInput): void {
  if (input.runtime === 'restricted_host') {
    throw badRequest('UNSUPPORTED_WORKLOAD_RUNTIME', 'General-purpose workloads cannot invoke the restricted diagnostic host runtime directly');
  }
  if ((input.gpuCount ?? 0) > 0 || (input.gpuMemoryBytes ?? 0) > 0) {
    throw badRequest(
      'GPU_EXECUTION_UNSUPPORTED',
      'Hardware GPU device attachment, VRAM isolation, and distributed GPU memory pooling are unsupported in this release',
    );
  }
  const caps = new Set<ComputeWorkloadCapability>(input.capabilities);
  if (caps.has('preemptible') && caps.has('non_preemptible')) {
    throw badRequest('INVALID_WORKLOAD_CAPABILITIES', 'Workload cannot be both preemptible and non_preemptible');
  }
  if (caps.has('stateless') && caps.has('stateful')) {
    throw badRequest('INVALID_WORKLOAD_CAPABILITIES', 'Workload cannot be both stateless and stateful');
  }
  if (caps.has('local_only') && caps.has('remotely_executable')) {
    throw badRequest('INVALID_WORKLOAD_CAPABILITIES', 'Workload marked local_only cannot also claim remotely_executable');
  }
  if (caps.has('local_only') && input.distributionStrategy !== 'local_only') {
    throw badRequest('INVALID_WORKLOAD_STRATEGY', 'local_only workloads must use distributionStrategy="local_only"');
  }
  if (input.distributionStrategy !== 'local_only' && !caps.has('remotely_executable')) {
    throw badRequest('INVALID_WORKLOAD_STRATEGY', 'Non-local distribution strategies require explicit capability "remotely_executable"');
  }
  if (caps.has('remotely_executable') && input.dataLocality === 'strict_local') {
    throw badRequest(
      'INVALID_DATA_LOCALITY',
      'Remotely executable workloads must explicitly declare dataLocality as "any" or "prefer_local"',
    );
  }
  if (input.workStealEligible && (!caps.has('remotely_executable') || input.distributionStrategy === 'local_only' || input.dataLocality === 'strict_local')) {
    throw badRequest(
      'INVALID_WORK_STEAL_DECLARATION',
      'Work stealing requires remotely_executable capability, non-local distributionStrategy, and non-strict dataLocality',
    );
  }
  if (input.maxRetries > 0 && !isWorkloadRetrySafe(input)) {
    throw badRequest(
      'UNSAFE_RETRY_DECLARATION',
      'Automatic retries (maxRetries > 0) require restartable/stateless capability and sideEffects="none" or idempotent=true',
    );
  }
  if (input.preemptionBehavior === 'terminate_and_retry' && (!caps.has('preemptible') || !isWorkloadRetrySafe(input))) {
    throw badRequest(
      'UNSAFE_PREEMPTION_DECLARATION',
      'preemptionBehavior="terminate_and_retry" requires preemptible capability and retry-safe semantics',
    );
  }
  const [repo, pinnedDigest] = input.image.split('@');
  if (!repo || (pinnedDigest && pinnedDigest !== input.imageDigest)) {
    throw badRequest('IMAGE_DIGEST_MISMATCH', 'Image reference digest does not match imageDigest');
  }
  const totalInputBytes = input.inputArtifacts.reduce((acc, a) => {
    const len = a.dataBase64 ? Math.floor((a.dataBase64.length * 3) / 4) : (a.sizeBytes ?? 0);
    return acc + len;
  }, 0);
  if (totalInputBytes > input.storageBytes) {
    throw badRequest('ARTIFACT_STORAGE_EXCEEDED', 'Input artifacts exceed requested temporary storage budget');
  }
}

/**
 * Reject cyclic task dependency graphs (including self-dependencies) via DFS ordering
 * before persisting any edges.
 */
export function validateAcyclicDependencyGraph(
  newEdges: Array<{ workloadId: string; dependsOnWorkloadId: string }>,
  existingEdges: Array<{ workloadId: string; dependsOnWorkloadId: string }>,
): void {
  const adj = new Map<string, string[]>();
  const nodes = new Set<string>();
  for (const edge of [...existingEdges, ...newEdges]) {
    if (edge.workloadId === edge.dependsOnWorkloadId) {
      throw badRequest('CYCLIC_WORKLOAD_DEPENDENCY', 'A workload cannot depend on itself');
    }
    nodes.add(edge.workloadId);
    nodes.add(edge.dependsOnWorkloadId);
    const list = adj.get(edge.workloadId) ?? [];
    list.push(edge.dependsOnWorkloadId);
    adj.set(edge.workloadId, list);
  }

  const state = new Map<string, 'visiting' | 'visited'>();
  const dfs = (node: string): void => {
    const cur = state.get(node);
    if (cur === 'visiting') {
      throw badRequest('CYCLIC_WORKLOAD_DEPENDENCY', `Cyclic workload dependency detected involving ${node}`);
    }
    if (cur === 'visited') return;
    state.set(node, 'visiting');
    for (const next of adj.get(node) ?? []) {
      dfs(next);
    }
    state.set(node, 'visited');
  };

  for (const n of nodes) dfs(n);
}

import { Injectable } from '@nestjs/common';
import type {
  ApplicationCapability,
  ComputeApplicationAdapter,
  LogicalWorkloadInput,
} from './adapter.types.js';

export function analyzeWorkloadCapabilities(
  spec: LogicalWorkloadInput,
  adapter?: ComputeApplicationAdapter,
) {
  const reasons: string[] = [];
  const local = () => ({ capabilities: ['local_only'] as ApplicationCapability[], reasons });
  if (
    !adapter ||
    (!spec.adapterId && !spec.category) ||
    !spec.operation ||
    (spec.adapterId && spec.adapterId !== adapter.adapterId) ||
    (spec.adapterVersion && spec.adapterVersion !== adapter.version) ||
    (spec.category && !adapter.supportedCategories.includes(spec.category)) ||
    !adapter.supportedOperations.includes(spec.operation)
  ) {
    reasons.push('No compatible declared adapter and operation');
    return local();
  }
  const check = adapter.validateCompatibility(spec);
  if (!check.compatible)
    reasons.push(...(check.reasons.length ? check.reasons : ['Incompatible input']));
  if (spec.sideEffects !== 'none' && spec.sideEffects !== 'idempotent')
    reasons.push('Side effects are unknown or unsafe');
  if (spec.stateOwnership !== 'shared_stateless')
    reasons.push('Shared stateless execution is not declared');
  if (spec.dataLocality !== 'any' && spec.dataLocality !== 'prefer_local')
    reasons.push('Data may be restricted to the origin');
  const declared = spec.capabilities;
  const allowed = (c: ApplicationCapability) =>
    adapter.capabilityDefaults.includes(c) && (!declared || declared.includes(c));
  if (
    spec.distributionStrategy === 'local_only' ||
    declared?.some((c) => ['local_only', 'stateful', 'shared_resource_dependent'].includes(c)) ||
    adapter.capabilityDefaults.some((c) =>
      ['local_only', 'stateful', 'shared_resource_dependent'].includes(c),
    ) ||
    !allowed('remotely_executable')
  )
    reasons.push('Execution policy restricts remote work');
  if (reasons.length) return local();
  const capabilities = adapter.capabilityDefaults.filter(allowed);
  const deny = (...flags: ApplicationCapability[]) => {
    for (const flag of flags) {
      const i = capabilities.indexOf(flag);
      if (i >= 0) capabilities.splice(i, 1);
    }
  };
  if (spec.idempotent !== true)
    deny('idempotent', 'restartable', 'replicable', 'preemptible', 'migratable');
  if (spec.duplicateExecutionTolerant !== true) deny('replicable');
  if (adapter.countUnits && adapter.countUnits(spec) < 2) {
    deny('partitionable');
    reasons.push('A single indivisible unit must execute as a whole');
  }
  if (!capabilities.includes('partitionable')) deny('parallelizable');
  if (spec.networkSensitivity === 'high') capabilities.push('network_latency_sensitive');
  if (spec.dataLocality === 'prefer_local') capabilities.push('data_locality_sensitive');
  reasons.push('Compatible operation with explicit execution semantics');
  return { capabilities, reasons };
}
@Injectable()
export class ComputeCapabilityAnalyzer {
  analyze(spec: LogicalWorkloadInput, adapter?: ComputeApplicationAdapter) {
    return analyzeWorkloadCapabilities(spec, adapter);
  }
}

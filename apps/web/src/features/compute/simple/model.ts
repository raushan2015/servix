// Author: RAUSHAN KUMAR CHAUDHARY
// Shared by the web and native views. Each app supplies its own active translator.
import type {
  ComputeCapacityBreakdown, ComputeContributionPolicyView, ComputeNodeSummary, ComputePeerGrantView, ComputeRegisteredServiceView,
  ComputeSchedulerConfigView, ComputeWorkloadPlanView,
} from '@servix/types';
import type { UpdateComputePolicyInput } from '@servix/validation';

type Translate = (key: string, values?: Record<string, string | number>) => string;
export type SimplePage = 'home' | 'servers' | 'tasks' | 'apps' | 'sharing';
export type AdminPage = 'overview' | 'policies' | 'protection' | 'scheduler' | 'activity' | 'services' | 'migrations' | 'planner' | 'workloads' | 'diagnostics' | 'allocations';

export function sections(t: Translate) {
  return {
    home: t('Home'), servers: t('My servers'), tasks: t('Run a task'),
    apps: t('Apps'), sharing: t('Sharing settings'),
  };
}

export function shortcuts(t: Translate, connect: boolean, scale: boolean, edit: boolean) {
  return [
    { id: 'tasks', title: t('Run a task'), hint: t('Share the work') },
    { id: 'servers', title: connect ? t('Add a server') : t('My servers'), hint: connect ? t('Connect another server') : t('Check connections') },
    { id: 'apps', title: scale ? t('Keep an app online') : t('Apps'), hint: scale ? t('Run extra copies') : t('Check app health') },
    { id: 'sharing', title: t('Sharing settings'), hint: edit ? t('Choose how much') : t('Check sharing status') },
  ] as const;
}

export function memory(bytes: number, t: Translate) {
  return bytes >= 1e9 ? t('{n} GB', { n: Math.floor(bytes / 1e7) / 100 }) : t('{n} MB', { n: Math.floor(bytes / 1e6) });
}

export function cores(m: number, t: Translate) {
  return m === 1000 ? t('1 core') : t('{n} cores', { n: m / 1000 });
}

export function nodeInfo(node: ComputeNodeSummary, t: Translate) {
  const online = !node.stale && (node.connectionState === 'online' || node.connectionState === 'local');
  const state = online ? t('Online') : node.connectionState === 'unauthorized' ? t('Needs approval')
    : node.stale || node.connectionState === 'stale' ? t('Out of date') : t('Offline');
  const inv = node.inventory;
  return {
    online, state,
    hardware: inv ? t('{cores} · {memory} memory', {
      cores: cores(inv.cpu.logicalProcessors * 1000, t), memory: memory(inv.memory.totalBytes, t),
    }) : '',
    sharing: online && node.contributionEnabled && node.capacity?.eligible
      ? t('Available to share · {cores} and {memory}', {
          cores: cores(node.capacity.eligibleCpuMillicores, t), memory: memory(node.capacity.eligibleMemoryBytes, t),
        }) : t('No spare capacity available'),
  };
}

// Pool data is local-origin even when viewing a peer. Never substitute the local node for a missing peer.
export function selectedCapacity(nodes: ComputeNodeSummary[] | undefined, peerId: string | null) {
  const node = nodes?.find(n => peerId === null ? n.isLocal : !n.isLocal && n.peerId === peerId);
  if (!node || node.stale || !['local', 'online'].includes(node.connectionState)) return undefined;
  return node.capacity ?? undefined;
}

export function usage(cap: ComputeCapacityBreakdown | undefined) {
  if (!cap || cap.nonSharedCpuDemandMillicores == null || cap.effectiveCpuMillicores <= 0 ||
      cap.reasonCodes.some(code => code === 'TELEMETRY_STALE' || code === 'TELEMETRY_UNAVAILABLE')) return null;
  const percent = (n: number) => Math.max(0, Math.round(100 * n / cap.effectiveCpuMillicores));
  const apps = Math.min(100, percent(cap.nonSharedCpuDemandMillicores));
  const shared = Math.min(100 - apps, percent(cap.sharedCpuUsageMillicores));
  return { apps, shared, free: 100 - apps - shared };
}

export function sharingInfo(t: Translate, config: ComputeSchedulerConfigView, cap?: ComputeCapacityBreakdown) {
  const pending = config.sharingCleanupPending || config.appliedSharingRevision !== config.configRevision;
  const enabled = config.resourceSharingEnabled;
  const reasons = cap?.reasonCodes ?? [];
  const emergency = reasons.includes('EMERGENCY_STOP_ACTIVE');
  const title = emergency ? t('Emergency stop active') : pending ? t('Updating sharing…')
    : enabled ? t('Sharing is on') : t('Sharing is off');
  const description = emergency ? t('Review protection before resuming shared work.')
    : pending ? t('Waiting for this server to apply the change.')
    : !enabled ? t('This server works on its own. Turn on sharing to exchange work with approved servers.')
    : !cap ? t('Sharing limits are unavailable.')
    : reasons.includes('CONTRIBUTION_DISABLED') ? t('Other servers cannot use this one until you choose how much to share.')
    : reasons.includes('SCHEDULE_INACTIVE') ? t('Outside your sharing hours.')
    : !cap.eligible ? t('No spare capacity available')
    : t('Available to share right now · {cores} and {memory} of memory.', {
        cores: cores(cap.eligibleCpuMillicores, t), memory: memory(cap.eligibleMemoryBytes, t),
      });
  return { title, description, pending, enabled, emergency };
}

export const levels = ['off', 'gentle', 'balanced', 'full'] as const;
export type Level = typeof levels[number];

export function levelNames(t: Translate) {
  return { off: t('Off'), gentle: t('Gentle'), balanced: t('Balanced'), full: t('Full power') };
}

// Only change contribution ceilings. Preserve the server's reserves, schedules and access rules.
export function limits(level: Level, cap: ComputeCapacityBreakdown): UpdateComputePolicyInput {
  if (level === 'off') return { enabled: false };
  const fraction = { gentle: 0.25, balanced: 0.5, full: 1 }[level];
  return {
    enabled: true,
    maxCpuMillicores: Math.floor(Math.min(1024000, cap.effectiveCpuMillicores) * fraction),
    maxMemoryBytes: Math.floor(Math.min(16 * 1024 ** 4, cap.totalMemoryBytes) * fraction),
  };
}

export function currentLevel(policy: ComputeContributionPolicyView, cap: ComputeCapacityBreakdown) {
  if (!policy.enabled) return 'off';
  return levels.find(level => {
    const input = limits(level, cap);
    return input.maxCpuMillicores === policy.maxCpuMillicores && input.maxMemoryBytes === policy.maxMemoryBytes;
  });
}

export function planState(plan: ComputeWorkloadPlanView, t: Translate) {
  return {
    planned: t('Planned'), running: t('Running'), aggregating: t('Finishing'),
    completed: t('Finished'), failed: t('Failed'), cancelled: t('Cancelled'), local_fallback: t('Running here'),
  }[plan.state];
}

export function previewText(plan: ComputeWorkloadPlanView, t: Translate) {
  if (!plan.compatible) return t('This task cannot run with the current settings.');
  const names = [...new Set(plan.partitions?.map(p => p.assignedServerName).filter(Boolean))].join(', ');
  return [
    plan.chosenPlan === 'local_only' ? t('This server only') : t('Use connected servers'),
    names,
    plan.chosenPlan !== 'local_only' && plan.estimatedImprovementPct != null && plan.estimatedImprovementPct > 0
      ? t('Estimated time saved · {n}%', { n: Math.round(plan.estimatedImprovementPct) }) : '',
  ].filter(Boolean).join(' · ');
}

export function limitSummary(t: Translate, policy: ComputeContributionPolicyView, cap: ComputeCapacityBreakdown, level?: Level) {
  const draft = level ? limits(level, cap) : policy;
  const cpu = draft.maxCpuMillicores ?? policy.maxCpuMillicores;
  const ram = draft.maxMemoryBytes ?? policy.maxMemoryBytes;
  return {
    valid: !draft.enabled || (cpu > 0 && ram > 0 && !!usage(cap) && !policy.emergencyStopActive),
    note: !draft.enabled ? t('This server will not take on work from other servers.')
      : t('These are maximums. The amount available falls as your apps get busier.'),
    rows: draft.enabled ? [
      [t('Processor'), cores(cpu, t)], [t('Memory'), memory(ram, t)],
      [t('Storage space'), memory(policy.maxStorageBytes, t)],
    ] as const : [],
    reserve: t('Keep at least {percent}% of the processor and {memory} free for my apps.', {
      percent: policy.minCpuHeadroomPct, memory: memory(policy.minAvailableMemoryBytes, t),
    }),
  };
}

export function toggleCopy(enabled: boolean, server: string, t: Translate) {
  return enabled ? {
    title: t('Stop sharing on {server}?', { server }),
    body: t('No new work will be exchanged. Existing tasks can finish unless you stop them now.'),
    action: t('Stop sharing'), immediate: t('Stop shared tasks now'),
  } : {
    title: t('Turn on sharing on {server}?', { server }),
    body: t('Approved servers can exchange work within the limits you set.'),
    action: t('Turn on sharing'), immediate: undefined,
  };
}

export function appControls(app: ComputeRegisteredServiceView, config?: ComputeSchedulerConfigView) {
  const active = app.replicas?.filter(r => ['healthy', 'starting', 'degraded'].includes(r.state)) ?? [];
  const remote = active.filter(r => !r.isLocal).length;
  const max = Math.min(32, app.maxReplicas - (active.length - remote));
  const ready = config?.resourceSharingEnabled && config.consumptionEnabled && config.mode !== 'disabled' &&
    config.serviceReplicationEnabled && config.configRevision === config.appliedSharingRevision && !config.sharingCleanupPending;
  return { remote, max, ready };
}

export function moveInput(targetId: string, destinationPeerId: string, expectedConfigRevision: number, targetKind: 'service' | 'container' = 'service') {
  return { targetKind, targetId, destinationPeerId, expectedConfigRevision,
    strategy: 'restart_relocation', live: false, stopSourceAfterSuccess: true } as const;
}

export function adminLinks(t: Translate) {
  return [
    ['policies', t('Limits and access'), t('Control who can use this server and how much.')],
    ['scheduler', t('Scheduler'), t('Choose when servers help each other.')],
    ['planner', t('Planner and speed tests'), t('Preview splits and compare timings.')],
    ['allocations', t('Reservations'), t('See what has been set aside for tasks.')],
    ['diagnostics', t('Health checks'), t('Test your limits.')],
    ['activity', t('Activity'), t('Review changes and stops.')],
  ] as const;
}

export function revokeInput(grant: ComputePeerGrantView) {
  const { peerId, maxCpuMillicores, maxMemoryBytes, maxStorageBytes, allowedWorkloadCategories, allowedRuntimes } = grant;
  return { peerId, body: { enabled: false, maxCpuMillicores, maxMemoryBytes, maxStorageBytes, allowedWorkloadCategories, allowedRuntimes } };
}

type MoveAccess = Pick<ComputePeerGrantView, 'allowedWorkloadCategories' | 'allowedRuntimes'>;

export function acceptsContainers(rule: MoveAccess) {
  return rule.allowedRuntimes.includes('docker') && rule.allowedWorkloadCategories.includes('container');
}

// Disabling app moves leaves the Docker runtime available for other workloads.
export function containerAccess(rule: MoveAccess): MoveAccess {
  const categories = rule.allowedWorkloadCategories.filter(category => category !== 'container');
  return {
    allowedWorkloadCategories: acceptsContainers(rule) ? categories : [...categories, 'container'],
    allowedRuntimes: rule.allowedRuntimes.includes('docker') ? rule.allowedRuntimes : [...rule.allowedRuntimes, 'docker'],
  };
}

export function changeContainerGrant(grant: ComputePeerGrantView) {
  const { peerId, body } = revokeInput(grant);
  return { peerId, body: { ...body, enabled: true, ...containerAccess(grant) } };
}

export function containerMoveNotice(t: Translate) {
  return t('The image and environment variables, including secrets, will go to the selected server before startup. Only move stateless apps. Files written inside the container stay here.');
}

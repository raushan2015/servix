// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Domain events (docs/BACKEND-ARCHITECTURE.md §9).
 * Emitted by API services after commit; consumed by activity/audit writers,
 * the cache invalidator, and published on Redis for apps/realtime.
 */

export interface Actor {
  type: 'user' | 'system';
  id: string | null;
  name: string;
}

interface Base {
  orgId: string;
  actor: Actor;
}

export interface DomainEvents {
  'user.signed_in': Base & { userId: string; ipAddress: string | null };
  /** A wrong password at sign-in. `userId`: whose account, null when nobody has this address. `locked`: it was the try that closes the account for ten minutes. */
  'user.sign_in_failed': Base & { email: string; userId: string | null; ipAddress: string | null; locked: boolean };
  'user.profile_updated': Base & { userId: string; changes: string[] };
  'user.avatar_changed': Base & { userId: string; removed: boolean };
  'user.data_exported': Base & { userId: string };
  'api_key.created': Base & { userId: string; keyId: string; name: string };
  'api_key.revoked': Base & { userId: string; keyId: string; name: string };
  'organization.updated': Base & { changes: string[] };
  'settings.updated': Base & { section: string; changes: string[] };
  'cache.cleared': Base;
  'backup.exported': Base & { records: number };
  'server.metrics_refreshed': Base & { hostname: string };
  /** Any change made on the host through My Server (container, image, file, command…). */
  'server.action': Base & { action: string; target: string; detail?: string };
  /** A change on the server that was asked for and did not happen: what it would have been, and why not. Kept in the audit log. */
  'server.action_failed': Base & { action: string; target: string; detail: string; error: string };
  'security.step_up': Base & { userId: string };
  'security.step_up_failed': Base & { userId: string };
  'security.two_factor_enabled': Base & { userId: string };
  'security.two_factor_disabled': Base & { userId: string };
  'security.passkey_added': Base & { userId: string; name: string | null };
  'security.passkey_removed': Base & { userId: string; name: string | null };
  /** A new open alert (Systems monitor). */
  'system.alert_raised': Base & { alertId: string; title: string; severity: string };
  'organization.created': Base & { name: string };
  /** Settings › Users & Roles: the administrator added a person, changed what they may do, set their password again, removed them. */
  'member.added': Base & { userId: string; name: string; email: string; role: string; areas: string[] };
  'member.updated': Base & { userId: string; name: string; role: string; areas: string[] };
  'member.password_reset': Base & { userId: string; name: string };
  'member.removed': Base & { userId: string; name: string; email: string };
  /** AI agents on the server (the vendors' CLIs): installed, updated, removed, signed out, opened in a terminal. */
  'ai_agent.install_started': Base & { tools: string[]; update: boolean };
  'ai_agent.removed': Base & { tool: string; name: string };
  'ai_agent.signed_out': Base & { tool: string; name: string };
  'ai_agent.terminal_opened': Base & { mode: 'login' | 'tool' | 'shell' | 'tmux'; tool: string | null };
  /** The end of that terminal: how long it was open and how much was typed into it. What was typed is not kept — passwords are typed into a terminal. */
  'ai_agent.terminal_closed': Base & { mode: 'login' | 'tool' | 'shell' | 'tmux'; tool: string | null; seconds: number; typedBytes: number };
  /** Skills library: what is on the server for every AI agent, whether scripts come with it, a source updated. */
  'skills.updated': Base & { scope: 'installed' | 'scripts' | 'library'; /** scope library: the source that was updated, and to which commit. */ source?: string; commit?: string; count?: number; allowScripts?: boolean };
  /** AI Chat: a command the assistant ran on the server for the person, one the person refused, and the rule for asking first. */
  'chat.command_ran': Base & { chatId: string; command: string; risk: string; exitCode: number; approved: boolean; channel: string };
  'chat.command_denied': Base & { chatId: string; command: string; risk: string; channel: string };
  'chat.policy_changed': Base & { policy: string };
  /** Settings › Automation: script drafts, immutable publishes, executions, stops, and secrets. */
  'automation.draft_saved': Base & { automationId: string; name: string; privileged: boolean };
  'automation.published': Base & { automationId: string; name: string; versionId: string; version: number; privileged: boolean; enabled: boolean };
  'automation.toggled': Base & { automationId: string; name: string; enabled: boolean };
  'automation.run_requested': Base & { automationId: string; runId: string; versionId: string | null; privileged: boolean };
  'automation.run_stopped': Base & { automationId: string; runId: string };
  'automation.deleted': Base & { automationId: string; name: string };
  'automation.imported': Base & { count: number };
  'automation_secret.created': Base & { secretId: string; name: string; scope: string };
  'automation_secret.updated': Base & { secretId: string; name: string };
  'automation_secret.deleted': Base & { secretId: string; name: string };
  /** Servix Connect: machine identity, pairing requests, trusted peers, security events. */
  'connect.identity_updated': Base & { installationId: string; changes: string[] };
  'connect.identity_rotated': Base & { installationId: string; fingerprint: string };
  'connect.identity_reset': Base & { oldInstallationId: string; newInstallationId: string; fingerprint: string };
  'connect.pairing_code_created': Base & { hint: string; expiresAt: string };
  'connect.request_sent': Base & { requestId: string; peerInstallationId: string; peerName: string; peerAddress: string };
  'connect.request_received': Base & { requestId: string; peerInstallationId: string; peerName: string; peerAddress: string; adminVerified: boolean };
  'connect.request_cancelled': Base & { requestId: string; peerInstallationId: string; peerName: string };
  'connect.request_accepted': Base & { requestId: string; peerInstallationId: string; peerName: string; scopes: string[] };
  'connect.request_rejected': Base & { requestId: string; peerInstallationId: string; peerName: string };
  'connect.request_expired': Base & { requestId: string; peerInstallationId: string; peerName: string };
  'connect.peer_connected': Base & { peerId: string; peerInstallationId: string; peerName: string };
  'connect.peer_disconnected': Base & { peerId: string; peerInstallationId: string; peerName: string; reason: string };
  'connect.peer_reconnected': Base & { peerId: string; peerInstallationId: string; peerName: string };
  'connect.peer_revoked': Base & { peerId: string; peerInstallationId: string; peerName: string; reason?: string };
  'connect.peer_permissions_updated': Base & { peerId: string; peerInstallationId: string; peerName: string; inboundPermissions: string[] };
  'connect.peer_credentials_rotated': Base & { peerId: string; peerInstallationId: string; peerName: string; credentialVersion: number };
  'connect.auth_failed': Base & { peerInstallationId: string; peerName: string; reason: string };
  'connect.protocol_incompatible': Base & { peerInstallationId: string; peerName: string; peerVersion: string };
  'connect.suspicious_attempt': Base & { source: string; reason: string };
  'connect.permission_requested': Base & { requestId: string; peerId: string; peerInstallationId: string; peerName: string; requestedAccessLevel: string; requestedScopes: string[] };
  'connect.permission_decided': Base & { requestId: string; peerId: string; peerInstallationId: string; peerName: string; status: string; grantedScopes: string[]; delegatedUserId?: string | null };
  'connect.operation_executed': Base & { operationUuid: string; operationName: string; scope: string; targetResource?: string | null; peerId?: string | null; peerInstallationId: string; originUserEmail?: string | null; delegatedUserId?: string | null; correlationId: string };
  'connect.operation_failed': Base & { operationUuid: string; operationName: string; scope: string; targetResource?: string | null; peerId?: string | null; peerInstallationId: string; originUserEmail?: string | null; error: string; correlationId: string };
  'connect.stream_opened': Base & { sessionId: string; streamType: string; peerId?: string | null; peerInstallationId: string; scope: string; originUserEmail?: string | null; delegatedUserId?: string | null };
  'connect.stream_closed': Base & { sessionId: string; streamType: string; peerId?: string | null; peerInstallationId: string; seconds: number; reason?: string };
  /** Servix Compute: contribution policies, peer grants, reservations, enforcement, protection & diagnostics. */
  'compute.policy_updated': Base & { installationId: string; enabled: boolean; mode: string; policyRevision: number; changes: string[] };
  'compute.peer_grant_updated': Base & { peerId: string; peerInstallationId: string; peerName: string; enabled: boolean };
  'compute.reservation_accepted': Base & { reservationId: string; requestingInstallationId: string; destinationInstallationId: string; cpuMillicores: number; memoryBytes: number; policyRevision: number };
  'compute.reservation_rejected': Base & { requestingInstallationId: string; destinationInstallationId: string; reason: string };
  'compute.reservation_released': Base & { reservationId: string; destinationInstallationId: string };
  'compute.reservation_expired': Base & { reservationId: string; destinationInstallationId: string };
  'compute.enforcement_applied': Base & { installationId: string; allocationId?: string; policyRevision: number; verified: boolean };
  'compute.enforcement_failed': Base & { installationId: string; allocationId?: string; error: string };
  'compute.protection_state_changed': Base & { installationId: string; previousState: string; nextState: string; detail: string };
  'compute.diagnostic_started': Base & { runId: string; template: string; destinationInstallationId: string; runtime: string };
  'compute.diagnostic_completed': Base & { runId: string; template: string; destinationInstallationId: string; status: string; cleanupStatus: string };
  'compute.emergency_stop_activated': Base & { installationId: string; reason: string; terminatedCount: number };
  'compute.emergency_stop_cleared': Base & { installationId: string };
  /** Servix Compute Phase 4: workloads, batches, scheduler, overload & cooperative assistance. */
  'compute.workload_submitted': Base & { workloadId: string; name: string; category: string; runtime: string };
  'compute.workload_dispatched': Base & { workloadId: string; attemptId: string; destinationInstallationId: string; reservationId: string };
  'compute.workload_stolen': Base & { workloadId: string; fromInstallationId: string; toInstallationId: string };
  'compute.workload_completed': Base & { workloadId: string; attemptId?: string; status: string; executionInstallationId?: string };
  'compute.workload_preempted': Base & { workloadId: string; attemptId: string; reason: string };
  'compute.workload_cancelled': Base & { workloadId: string; reason: string };
  'compute.batch_submitted': Base & { batchId: string; name: string; totalTasks: number };
  'compute.scheduler_updated': Base & { installationId: string; mode: string; consumptionEnabled: boolean; assistanceEnabled: boolean };
  'compute.sharing_toggled': Base & { installationId: string; enabled: boolean; drainAction: 'drain' | 'reclaim' };
  'compute.overload_state_changed': Base & { installationId: string; previousState: string; nextState: string };
  /** Servix Compute Phase 5: logical plans, adapters, stragglers, service replication & benchmarks. */
  'compute.plan_created': Base & { planId: string; adapterId: string; operation: string; chosenPlan: string; partitionCount: number };
  'compute.plan_completed': Base & { planId: string; state: string; actualDurationMs: number | null };
  'compute.service_registered': Base & { serviceId: string; name: string; image: string };
  'compute.replica_scaled': Base & { serviceId: string; replicaId: string; installationId: string; action: 'scale_out' | 'drain' | 'reclaim' | 'stopped'; reason: string };
  'compute.straggler_detected': Base & { planId: string; partitionId: string; installationId: string; ratio: number };
  'compute.benchmark_completed': Base & { benchmarkId: string; suiteName: string; speedRatio: number | null };
  /** Servix Compute Final Phase: autonomous service scaling and supported workload relocation/migration. */
  'compute.service_auto_scaled': Base & { serviceId: string; action: 'scale_out' | 'scale_in' | 'recover'; reason: string; activeReplicas: number };
  'compute.migration_started': Base & { migrationId: string; strategy: string; sourceInstallationId: string; destinationInstallationId: string; targetKind: string; targetId: string };
  'compute.migration_completed': Base & { migrationId: string; strategy: string; state: string; durationMs: number | null };
}

export type EventName = keyof DomainEvents;
export type EventPayload<K extends EventName> = DomainEvents[K];

export * from './jobs.js';
export * from './messages/notice.js';
export * from './messages/email-template.js';
export * from './messages/telegram-format.js';

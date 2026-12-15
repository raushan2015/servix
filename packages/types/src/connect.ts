// Author: RAUSHAN KUMAR CHAUDHARY
/** Servix Connect: multi-server identity, discovery, pairing, trust, remote permissions & administration. */

export const CONNECT_PROTOCOL_VERSION = '2.0' as const;
export const CONNECT_SUPPORTED_PROTOCOL_VERSIONS = ['1.0', '2.0'] as const;

export const CONNECT_ROLE_LABELS = ['production', 'development', 'staging', 'backup', 'dedicated_compute', 'custom'] as const;
export type ConnectRoleLabel = (typeof CONNECT_ROLE_LABELS)[number];

export const CONNECT_ACCESS_LEVELS = ['read_only', 'custom', 'full_admin'] as const;
export type ConnectAccessLevel = (typeof CONNECT_ACCESS_LEVELS)[number];

export const CONNECT_PHASE1_SCOPES = [
  'monitoring:read',
  'systems:read',
  'docker:summary',
  'vms:summary',
  'services:read',
] as const;

export const CONNECT_SCOPES = [
  // Phase 1 read-only baseline
  'monitoring:read',
  'systems:read',
  'docker:summary',
  'vms:summary',
  'services:read',
  // Phase 2 granular read & administration scopes
  'docker:read',
  'docker:manage',
  'docker:console',
  'vms:read',
  'vms:manage',
  'vms:console',
  'files:read',
  'files:download',
  'files:upload',
  'files:write',
  'files:delete',
  'terminal:access',
  'services:manage',
  'storage:read',
  'storage:manage',
  'smb:read',
  'smb:manage',
  'network:read',
  'network:manage',
  'security:manage',
  'packages:manage',
  'accounts:manage',
  'automation:read',
  'automation:manage',
  'automation:run',
  'ai:chat',
  'ai:agents',
  'system:config',
  'system:power',
  // Phase 3 Servix Compute scopes (never auto-granted to Phase 1/2 peers or full_admin without explicit approval)
  'compute:inventory:read',
  'compute:capacity:read',
  'compute:policy:read',
  'compute:policy:manage',
  'compute:reservations:read',
  'compute:diagnostics:run',
  'compute:protection:read',
  'compute:protection:manage',
  'compute:emergency:stop',
  // Phase 4 Servix Compute cooperative execution & scheduling scopes
  'compute:workloads:submit',
  'compute:workloads:execute',
  'compute:workloads:read',
  'compute:workloads:cancel',
  'compute:artifacts:transfer',
  'compute:scheduler:manage',
  'compute:assistance:request',
  'compute:assistance:monitor',
  // Phase 5 Servix Compute workload splitting, adapters & service replication scopes
  'compute:plans:manage',
  'compute:services:read',
  'compute:services:manage',
  'compute:services:route',
  'compute:migrations:read',
  'compute:migrations:manage',
] as const;
export type ConnectScope = (typeof CONNECT_SCOPES)[number];

export const CONNECT_COMPUTE_SCOPES: readonly ConnectScope[] = [
  'compute:inventory:read',
  'compute:capacity:read',
  'compute:policy:read',
  'compute:policy:manage',
  'compute:reservations:read',
  'compute:diagnostics:run',
  'compute:protection:read',
  'compute:protection:manage',
  'compute:emergency:stop',
  'compute:workloads:submit',
  'compute:workloads:execute',
  'compute:workloads:read',
  'compute:workloads:cancel',
  'compute:artifacts:transfer',
  'compute:scheduler:manage',
  'compute:assistance:request',
  'compute:assistance:monitor',
  'compute:plans:manage',
  'compute:services:read',
  'compute:services:manage',
  'compute:services:route',
  'compute:migrations:read',
  'compute:migrations:manage',
];

export const CONNECT_READ_ONLY_SCOPES: readonly ConnectScope[] = [
  'monitoring:read',
  'systems:read',
  'docker:summary',
  'docker:read',
  'vms:summary',
  'vms:read',
  'services:read',
  'files:read',
  'files:download',
  'storage:read',
  'smb:read',
  'network:read',
  'automation:read',
];

/** Phase 2 Full Administration scopes — intentionally excludes Phase 3 Compute scopes so Phase 2 full_admin does not auto-grant Compute. */
export const CONNECT_FULL_ADMIN_SCOPES: readonly ConnectScope[] = CONNECT_SCOPES.filter(
  (s) => !(CONNECT_COMPUTE_SCOPES as readonly string[]).includes(s),
);

export const CONNECT_WRITE_OR_STREAM_SCOPES: readonly ConnectScope[] = CONNECT_SCOPES.filter(
  (s) => !(CONNECT_READ_ONLY_SCOPES as readonly string[]).includes(s),
);

export interface ConnectScopeCatalogItem {
  scope: ConnectScope;
  group:
    | 'Monitoring & Systems'
    | 'Docker'
    | 'Virtual Machines'
    | 'Files'
    | 'Terminal'
    | 'Services'
    | 'Storage & SMB'
    | 'Network & Security'
    | 'System & Packages'
    | 'Automation'
    | 'AI'
    | 'Compute';
  label: string;
  description: string;
  risk: 'read' | 'write' | 'privileged';
}

export const CONNECT_SCOPE_CATALOG: readonly ConnectScopeCatalogItem[] = [
  { scope: 'monitoring:read', group: 'Monitoring & Systems', label: 'Dashboard & Hardware Monitoring', description: 'View CPU, memory, GPU, disk, network trends and activity', risk: 'read' },
  { scope: 'systems:read', group: 'Monitoring & Systems', label: 'Servix Systems Read', description: 'View Servix services, health checks, alerts and events', risk: 'read' },
  { scope: 'docker:summary', group: 'Docker', label: 'Docker Summary', description: 'View container list and engine summary', risk: 'read' },
  { scope: 'docker:read', group: 'Docker', label: 'Docker Inspect & Logs', description: 'Inspect containers, logs, images, volumes, networks and stacks', risk: 'read' },
  { scope: 'docker:manage', group: 'Docker', label: 'Docker Administration', description: 'Create, start, stop, restart, remove containers, stacks, volumes, networks and images', risk: 'write' },
  { scope: 'docker:console', group: 'Docker', label: 'Docker Container Consoles', description: 'Open interactive shells and run exec commands inside containers', risk: 'privileged' },
  { scope: 'vms:summary', group: 'Virtual Machines', label: 'VM Summary', description: 'View VM list and virtualization summary', risk: 'read' },
  { scope: 'vms:read', group: 'Virtual Machines', label: 'VM Inspect & Snapshots', description: 'Inspect VM specs, XML, snapshots, virtual networks, pools and logs', risk: 'read' },
  { scope: 'vms:manage', group: 'Virtual Machines', label: 'VM Administration', description: 'Create, start, stop, clone, edit and delete VMs, disks and snapshots', risk: 'write' },
  { scope: 'vms:console', group: 'Virtual Machines', label: 'VM Consoles & Credentials', description: 'Connect to live VNC graphical consoles and view install credentials', risk: 'privileged' },
  { scope: 'files:read', group: 'Files', label: 'Browse & Search Files', description: 'Browse allowed directories, inspect file stats and search files', risk: 'read' },
  { scope: 'files:download', group: 'Files', label: 'Read & Download Files', description: 'View text files and stream downloads (sensitive files require step-up)', risk: 'read' },
  { scope: 'files:upload', group: 'Files', label: 'Upload Files', description: 'Upload files into allowed directories', risk: 'write' },
  { scope: 'files:write', group: 'Files', label: 'Edit, Create & Share Files', description: 'Create folders, edit text files, rename, move, copy, restore versions and create share links', risk: 'write' },
  { scope: 'files:delete', group: 'Files', label: 'Delete Files & Revoke Shares', description: 'Delete files/folders and revoke shared download links', risk: 'privileged' },
  { scope: 'terminal:access', group: 'Terminal', label: 'Interactive Host Terminal', description: 'Open interactive host shell & tmux sessions and run terminal commands', risk: 'privileged' },
  { scope: 'services:read', group: 'Services', label: 'System Services Read', description: 'View system service statuses and health', risk: 'read' },
  { scope: 'services:manage', group: 'Services', label: 'System Services & Servix Control', description: 'Start, stop, restart, enable/disable system and Servix services and read logs', risk: 'privileged' },
  { scope: 'storage:read', group: 'Storage & SMB', label: 'Storage & Backup Read', description: 'Inspect drives, SMART health, mounts, RAID, ZFS, Btrfs, LVM and backups', risk: 'read' },
  { scope: 'storage:manage', group: 'Storage & SMB', label: 'Storage & Backup Management', description: 'Mount, format, wipe, partition, manage swap, LUKS, NFS, RAID/ZFS/Btrfs/LVM and backups', risk: 'privileged' },
  { scope: 'smb:read', group: 'Storage & SMB', label: 'SMB Shares Read', description: 'View Samba shares, connected clients and settings', risk: 'read' },
  { scope: 'smb:manage', group: 'Storage & SMB', label: 'SMB Shares Management', description: 'Create/edit Samba shares, users, groups and disconnect clients', risk: 'write' },
  { scope: 'network:read', group: 'Network & Security', label: 'Network & DNS Read', description: 'Inspect interfaces, routes, DNS, WireGuard, Tailscale, Wi-Fi and Bluetooth', risk: 'read' },
  { scope: 'network:manage', group: 'Network & Security', label: 'Network & VPN Management', description: 'Configure interfaces, VLANs, routes, DNS, WireGuard and Tailscale', risk: 'privileged' },
  { scope: 'security:manage', group: 'Network & Security', label: 'Firewall, SSH & Certificates', description: 'Manage firewall rules, Fail2ban, AppArmor/SELinux, SSH settings and TLS certificates', risk: 'privileged' },
  { scope: 'packages:manage', group: 'System & Packages', label: 'Packages, Updates & Boot', description: 'Install/upgrade packages, repositories, kernel/bootloader settings and Servix updates', risk: 'privileged' },
  { scope: 'accounts:manage', group: 'System & Packages', label: 'OS Users, Groups & Processes', description: 'Manage Linux OS accounts, sudo policy and inspect/signal processes', risk: 'privileged' },
  { scope: 'system:config', group: 'System & Packages', label: 'Server System Configuration', description: 'Configure hostname, locale, time/NTP, logs, /etc config files, diagnostics, UPS and sysctl', risk: 'write' },
  { scope: 'system:power', group: 'System & Packages', label: 'Reboot & Shutdown', description: 'Reboot or shut down the remote Linux server', risk: 'privileged' },
  { scope: 'automation:read', group: 'Automation', label: 'Automation Read', description: 'View automation scripts, templates, versions and scheduled cron jobs', risk: 'read' },
  { scope: 'automation:manage', group: 'Automation', label: 'Automation Authoring', description: 'Create, edit, publish, enable and delete automations and cron jobs', risk: 'write' },
  { scope: 'automation:run', group: 'Automation', label: 'Automation Execution & Logs', description: 'Trigger/stop automation runs and inspect execution logs', risk: 'privileged' },
  { scope: 'ai:chat', group: 'AI', label: 'Remote AI Chat', description: 'Use AI Chat targeting the remote server with its configured command approvals', risk: 'privileged' },
  { scope: 'ai:agents', group: 'AI', label: 'Remote AI Agents & Skills', description: 'Install, configure, sign out and manage AI Agents, Hermes runtime and Skills', risk: 'privileged' },
  { scope: 'compute:inventory:read', group: 'Compute', label: 'Compute Hardware Inventory', description: 'Read hardware inventory, capabilities and cgroup support', risk: 'read' },
  { scope: 'compute:capacity:read', group: 'Compute', label: 'Compute Capacity Read', description: 'Read eligible resource capacity advertisements and pool status', risk: 'read' },
  { scope: 'compute:policy:read', group: 'Compute', label: 'Compute Policy Read', description: 'View resource contribution policies and peer grants', risk: 'read' },
  { scope: 'compute:policy:manage', group: 'Compute', label: 'Compute Policy Management', description: 'Modify resource contribution limits, schedules and peer grants', risk: 'privileged' },
  { scope: 'compute:reservations:read', group: 'Compute', label: 'Compute Reservations Read', description: 'View resource reservations and active allocations', risk: 'read' },
  { scope: 'compute:diagnostics:run', group: 'Compute', label: 'Compute Diagnostics Execution', description: 'Run bounded resource enforcement diagnostic tests', risk: 'privileged' },
  { scope: 'compute:protection:read', group: 'Compute', label: 'Compute Protection Read', description: 'View production protection state, pressure metrics and events', risk: 'read' },
  { scope: 'compute:protection:manage', group: 'Compute', label: 'Compute Protection Management', description: 'Configure protection thresholds and resume after emergency stop', risk: 'privileged' },
  { scope: 'compute:emergency:stop', group: 'Compute', label: 'Compute Emergency Stop', description: 'Trigger immediate emergency stop and workload termination', risk: 'privileged' },
  { scope: 'compute:workloads:read', group: 'Compute', label: 'Compute Workloads Read', description: 'Inspect queued, executing, completed and failed workloads, logs and results', risk: 'read' },
  { scope: 'compute:workloads:submit', group: 'Compute', label: 'Compute Workloads Submit', description: 'Submit general-purpose cooperative workloads and batches', risk: 'write' },
  { scope: 'compute:workloads:execute', group: 'Compute', label: 'Compute Workloads Execute', description: 'Execute approved isolated remote workloads on this destination server', risk: 'privileged' },
  { scope: 'compute:workloads:cancel', group: 'Compute', label: 'Compute Workloads Cancel', description: 'Cancel or preempt managed cooperative workloads', risk: 'write' },
  { scope: 'compute:artifacts:transfer', group: 'Compute', label: 'Compute Artifacts Transfer', description: 'Transfer workload input and output artifacts over encrypted peer transport', risk: 'write' },
  { scope: 'compute:scheduler:manage', group: 'Compute', label: 'Compute Scheduler Management', description: 'Configure cooperative scheduling mode, overload thresholds and work stealing', risk: 'privileged' },
  { scope: 'compute:assistance:request', group: 'Compute', label: 'Compute Assistance Request', description: 'Request cooperative resource assistance and work-stealing handoffs', risk: 'write' },
  { scope: 'compute:assistance:monitor', group: 'Compute', label: 'Compute Assistance Monitor', description: 'View cooperative peer assistance sessions, overload state and scheduling decisions', risk: 'read' },
  { scope: 'compute:plans:manage', group: 'Compute', label: 'Compute Workload Planning & Splitting', description: 'Create and manage adaptive workload partition plans, DAGs and result aggregations', risk: 'write' },
  { scope: 'compute:services:read', group: 'Compute', label: 'Compute Replicated Services Read', description: 'View registered replicable services, replica health and load balancing state', risk: 'read' },
  { scope: 'compute:services:manage', group: 'Compute', label: 'Compute Service Replication', description: 'Register, scale and manage stateless replicated service instances across nodes', risk: 'privileged' },
  { scope: 'compute:services:route', group: 'Compute', label: 'Compute Service Traffic Routing', description: 'Forward authenticated load-balanced HTTP requests to approved remote replicas', risk: 'write' },
  { scope: 'compute:migrations:read', group: 'Compute', label: 'Compute Migrations Read', description: 'View workload relocation compatibility reports and migration history', risk: 'read' },
  { scope: 'compute:migrations:manage', group: 'Compute', label: 'Compute Migrations Management', description: 'Execute or cancel supported workload relocations between authorized peers', risk: 'privileged' },
];

export function deriveAccessLevel(scopes: readonly string[]): ConnectAccessLevel {
  const uniq = new Set(scopes);
  if (CONNECT_FULL_ADMIN_SCOPES.every((s) => uniq.has(s))) return 'full_admin';
  const readSet = new Set<string>(CONNECT_READ_ONLY_SCOPES);
  if ([...uniq].every((s) => readSet.has(s))) return 'read_only';
  return 'custom';
}

export function scopesForAccessLevel(level: ConnectAccessLevel): ConnectScope[] {
  if (level === 'full_admin') return [...CONNECT_FULL_ADMIN_SCOPES];
  if (level === 'read_only') return [...CONNECT_READ_ONLY_SCOPES];
  return [...CONNECT_PHASE1_SCOPES];
}

export type ConnectTransportSecurity = 'https' | 'http_e2ee';

export type ConnectTrustStatus = 'trusted' | 'revoked';

export type ConnectAvailabilityStatus =
  | 'online'
  | 'offline'
  | 'reconnecting'
  | 'restarting'
  | 'incompatible'
  | 'auth_failed'
  | 'error';

export type ConnectRequestStatus =
  | 'connecting'
  | 'pending_approval'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'failed';

export type ConnectPermissionRequestStatus =
  | 'pending_approval'
  | 'approved'
  | 'partially_approved'
  | 'rejected'
  | 'cancelled'
  | 'expired';

export type ConnectRequestDirection = 'outgoing' | 'incoming';

export interface ConnectIdentityView {
  installationId: string;
  displayName: string;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  fingerprint: string;
  publicKey: string;
  kxPublicKey: string;
  appVersion: string;
  protocolVersion: string;
  supportedProtocolVersions: string[];
  capabilities: string[];
  advertisedAddresses: string[];
  cloneDetected: boolean;
  discoveryEnabled: boolean;
  heartbeatIntervalSec: number;
  createdAt: string;
  rotatedAt: string | null;
}

export interface ConnectPairingCodeView {
  code: string;
  hint: string;
  expiresAt: string;
}

export interface ConnectPeerInfo {
  product: 'servix';
  installationId: string;
  displayName: string;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  appVersion: string;
  protocolVersion: string;
  supportedProtocolVersions: string[];
  compatible: boolean;
  fingerprint: string;
  publicKey: string;
  kxPublicKey: string;
  capabilities: string[];
  transportSecurity: ConnectTransportSecurity;
  authMethods: {
    emailPassword: boolean;
    twoFactor: boolean;
    pairingCode: boolean;
  };
}

export interface ConnectProbeResult {
  reachable: boolean;
  address: string;
  peer: ConnectPeerInfo;
  identityVerified: boolean;
  existingPeerId: string | null;
  existingTrustStatus: ConnectTrustStatus | null;
  existingRequestId: string | null;
  existingRequestStatus: ConnectRequestStatus | null;
}

export interface ConnectDiscoveredServer {
  installationId: string;
  displayName: string;
  hostname: string;
  addresses: string[];
  primaryUrl: string;
  port: number;
  tls: boolean;
  appVersion: string;
  protocolVersion: string;
  compatible: boolean;
  shortFingerprint: string;
  relationshipStatus: 'none' | 'connected' | 'revoked' | 'pending_outgoing' | 'pending_incoming';
  peerId: string | null;
  requestId: string | null;
  verified: false;
  discoveredAt: string;
}

export interface ConnectDiscoveryResult {
  enabled: boolean;
  scannedAt: string;
  servers: ConnectDiscoveredServer[];
  warning?: string;
}

export interface ConnectPeerView {
  id: string;
  peerInstallationId: string;
  displayName: string;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  fingerprint: string;
  primaryAddress: string;
  knownAddresses: string[];
  appVersion: string;
  protocolVersion: string;
  compatible: boolean;
  supportsRemoteAdmin: boolean;
  capabilities: string[];
  trustStatus: ConnectTrustStatus;
  availabilityStatus: ConnectAvailabilityStatus;
  inboundAccessLevel: ConnectAccessLevel;
  outboundAccessLevel: ConnectAccessLevel;
  inboundPermissions: string[];
  outboundPermissions: string[];
  delegatedUserId: string | null;
  delegatedUserEmail: string | null;
  delegatedUserName: string | null;
  allowedUserIds: string[];
  credentialVersion: number;
  lastSeenAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  connectedAt: string;
  revokedAt: string | null;
}

export interface ConnectRequestView {
  id: string;
  direction: ConnectRequestDirection;
  peerInstallationId: string;
  peerDisplayName: string;
  peerAddress: string;
  peerFingerprint: string;
  peerAppVersion: string;
  peerProtocolVersion: string;
  verifiedAdminEmail: string | null;
  adminVerified: boolean;
  requestedScopes: string[];
  grantedScopes: string[];
  transportSecurity: ConnectTransportSecurity;
  status: ConnectRequestStatus;
  lastError: string | null;
  expiresAt: string;
  respondedAt: string | null;
  createdAt: string;
}

export interface ConnectPermissionRequestView {
  id: string;
  peerId: string;
  peerInstallationId: string;
  peerDisplayName: string;
  direction: ConnectRequestDirection;
  requestedAccessLevel: ConnectAccessLevel;
  requestedScopes: string[];
  approvedAccessLevel: ConnectAccessLevel | null;
  grantedScopes: string[];
  reason: string | null;
  decisionNote: string | null;
  requestedByUserId: string | null;
  requestedByEmail: string | null;
  requestedByName: string | null;
  reviewedByUserId: string | null;
  delegatedUserId: string | null;
  status: ConnectPermissionRequestStatus;
  expiresAt: string;
  decidedAt: string | null;
  createdAt: string;
}

export type ConnectOperationStatus = 'accepted' | 'running' | 'completed' | 'failed' | 'cancelled' | 'unknown';

export interface ConnectOperationView {
  id: string;
  operationUuid: string;
  role: 'origin' | 'destination';
  peerId: string | null;
  peerInstallationId: string;
  operationName: string;
  scope: string;
  targetResource: string | null;
  originUserId: string | null;
  originUserEmail: string | null;
  originUserName: string | null;
  delegatedUserId: string | null;
  status: ConnectOperationStatus;
  idempotent: boolean;
  destructive: boolean;
  expectedDisconnect: boolean;
  responseStatus: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  correlationId: string;
  startedAt: string;
  completedAt: string | null;
}

export interface ConnectEventView {
  id: string;
  peerId: string | null;
  peerInstallationId: string | null;
  peerName: string | null;
  kind: string;
  detail: string | null;
  actorUserId: string | null;
  correlationId: string | null;
  createdAt: string;
}

export interface ConnectChallengeResponse {
  nonce: string;
  timestamp: string;
  installationId: string;
  kxPublicKey: string;
  fingerprint: string;
  signature: string;
}

export type RemoteCapabilityName =
  | 'server.overview'
  | 'server.history'
  | 'server.activity'
  | 'server.docker.summary'
  | 'server.docker.containers'
  | 'server.vms.summary'
  | 'server.vms.list'
  | 'server.services.overview'
  | 'systems.overview'
  | 'systems.services'
  | 'systems.resources'
  | 'systems.events'
  | 'systems.alerts';

export interface ConnectOperationDispatchResponse {
  operationUuid: string;
  replayed: boolean;
  expectedDisconnect: boolean;
  status: ConnectOperationStatus;
  data: Record<string, unknown>;
}

export interface ConnectRemoteStreamTicketView {
  ticket: string;
  sessionId: string;
  peerId: string;
  streamType: 'terminal' | 'container_shell' | 'vm_console';
  expiresAt: string;
}

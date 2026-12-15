// Author: RAUSHAN KUMAR CHAUDHARY
import {
  CONNECT_SUPPORTED_PROTOCOL_VERSIONS,
  deriveAccessLevel,
  type ConnectAccessLevel,
  type ConnectAvailabilityStatus,
  type ConnectEventView,
  type ConnectOperationStatus,
  type ConnectOperationView,
  type ConnectPeerView,
  type ConnectPermissionRequestStatus,
  type ConnectPermissionRequestView,
  type ConnectRequestDirection,
  type ConnectRequestStatus,
  type ConnectRequestView,
  type ConnectRoleLabel,
  type ConnectTransportSecurity,
  type ConnectTrustStatus,
} from '@servix/types';

const SUPPORTED_MAJORS = new Set(CONNECT_SUPPORTED_PROTOCOL_VERSIONS.map((v) => v.split('.')[0]));
const LEDGER_SENSITIVE_KEYS = new Set([
  'password',
  'secret',
  'token',
  'privatekey',
  'privatekeysealed',
  'peersecret',
  'sharedsecretsealed',
]);

/** Redact secrets and bound size before persisting operation responses in the audit/idempotency ledger. */
export function redactForLedger(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return null;
  if (typeof value === 'string') return value.slice(0, 500);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return { itemCount: value.length };
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 20)) {
      if (LEDGER_SENSITIVE_KEYS.has(k.toLowerCase())) continue;
      out[k] = redactForLedger(v, depth + 1);
    }
    return out;
  }
  return null;
}

export function isProtocolCompatible(remoteVersion: string): boolean {
  const [major] = remoteVersion.split('.');
  return Boolean(major && SUPPORTED_MAJORS.has(major));
}

export function supportsRemoteAdminProtocol(remoteVersion: string): boolean {
  const [major] = remoteVersion.split('.');
  const parsed = Number.parseInt(major ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 2;
}

export function toPeerView(row: {
  id: string;
  peerInstallationId: string;
  displayName: string;
  roleLabel: string | null;
  customRoleLabel: string | null;
  fingerprint: string;
  primaryAddress: string;
  knownAddresses: unknown;
  appVersion: string;
  protocolVersion: string;
  capabilities: string[];
  trustStatus: string;
  availabilityStatus: string;
  inboundPermissions: string[];
  outboundPermissions: string[];
  delegatedUserId?: string | null;
  delegatedUser?: { id: string; email: string; name: string } | null;
  grants?: { userId: string }[];
  credentialVersion: number;
  lastSeenAt: Date | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  connectedAt: Date;
  revokedAt: Date | null;
}): ConnectPeerView {
  const knownAddresses = Array.isArray(row.knownAddresses)
    ? row.knownAddresses.filter((x): x is string => typeof x === 'string')
    : [];
  return {
    id: row.id,
    peerInstallationId: row.peerInstallationId,
    displayName: row.displayName,
    roleLabel: (row.roleLabel as ConnectRoleLabel | null) ?? null,
    customRoleLabel: row.customRoleLabel,
    fingerprint: row.fingerprint,
    primaryAddress: row.primaryAddress,
    knownAddresses,
    appVersion: row.appVersion,
    protocolVersion: row.protocolVersion,
    compatible: isProtocolCompatible(row.protocolVersion),
    supportsRemoteAdmin: supportsRemoteAdminProtocol(row.protocolVersion),
    capabilities: row.capabilities,
    trustStatus: (row.trustStatus as ConnectTrustStatus) || 'trusted',
    availabilityStatus: (row.availabilityStatus as ConnectAvailabilityStatus) || 'offline',
    inboundAccessLevel: deriveAccessLevel(row.inboundPermissions),
    outboundAccessLevel: deriveAccessLevel(row.outboundPermissions),
    inboundPermissions: row.inboundPermissions,
    outboundPermissions: row.outboundPermissions,
    delegatedUserId: row.delegatedUserId ?? null,
    delegatedUserEmail: row.delegatedUser?.email ?? null,
    delegatedUserName: row.delegatedUser?.name ?? null,
    allowedUserIds: row.grants ? row.grants.map((g) => g.userId) : [],
    credentialVersion: row.credentialVersion,
    lastSeenAt: row.lastSeenAt ? row.lastSeenAt.toISOString() : null,
    lastLatencyMs: row.lastLatencyMs,
    lastError: row.lastError,
    connectedAt: row.connectedAt.toISOString(),
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
  };
}

export function toRequestView(row: {
  id: string;
  direction: string;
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
  transportSecurity: string;
  status: string;
  lastError: string | null;
  expiresAt: Date;
  respondedAt: Date | null;
  createdAt: Date;
}): ConnectRequestView {
  return {
    id: row.id,
    direction: row.direction as ConnectRequestDirection,
    peerInstallationId: row.peerInstallationId,
    peerDisplayName: row.peerDisplayName,
    peerAddress: row.peerAddress,
    peerFingerprint: row.peerFingerprint,
    peerAppVersion: row.peerAppVersion,
    peerProtocolVersion: row.peerProtocolVersion,
    verifiedAdminEmail: row.verifiedAdminEmail,
    adminVerified: row.adminVerified,
    requestedScopes: row.requestedScopes,
    grantedScopes: row.grantedScopes,
    transportSecurity: (row.transportSecurity as ConnectTransportSecurity) || 'http_e2ee',
    status: row.status as ConnectRequestStatus,
    lastError: row.lastError,
    expiresAt: row.expiresAt.toISOString(),
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toPermissionRequestView(row: {
  id: string;
  peerId: string;
  direction: string;
  requestedAccessLevel: string;
  requestedScopes: string[];
  approvedAccessLevel: string | null;
  grantedScopes: string[];
  reason: string | null;
  decisionNote: string | null;
  requestedByUserId: string | null;
  requestedByEmail: string | null;
  requestedByName: string | null;
  reviewedByUserId: string | null;
  delegatedUserId: string | null;
  status: string;
  expiresAt: Date;
  decidedAt: Date | null;
  createdAt: Date;
  peer: { peerInstallationId: string; displayName: string };
}): ConnectPermissionRequestView {
  return {
    id: row.id,
    peerId: row.peerId,
    peerInstallationId: row.peer.peerInstallationId,
    peerDisplayName: row.peer.displayName,
    direction: row.direction as ConnectRequestDirection,
    requestedAccessLevel: (row.requestedAccessLevel as ConnectAccessLevel) || 'custom',
    requestedScopes: row.requestedScopes,
    approvedAccessLevel: (row.approvedAccessLevel as ConnectAccessLevel | null) ?? null,
    grantedScopes: row.grantedScopes,
    reason: row.reason,
    decisionNote: row.decisionNote,
    requestedByUserId: row.requestedByUserId,
    requestedByEmail: row.requestedByEmail,
    requestedByName: row.requestedByName,
    reviewedByUserId: row.reviewedByUserId,
    delegatedUserId: row.delegatedUserId,
    status: row.status as ConnectPermissionRequestStatus,
    expiresAt: row.expiresAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toOperationView(row: {
  id: string;
  operationUuid: string;
  role: string;
  peerId: string | null;
  peerInstallationId: string;
  operationName: string;
  scope: string;
  targetResource: string | null;
  originUserId: string | null;
  originUserEmail: string | null;
  originUserName: string | null;
  delegatedUserId: string | null;
  status: string;
  idempotent: boolean;
  destructive: boolean;
  expectedDisconnect: boolean;
  responseStatus: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  correlationId: string;
  startedAt: Date;
  completedAt: Date | null;
}): ConnectOperationView {
  return {
    id: row.id,
    operationUuid: row.operationUuid,
    role: row.role === 'destination' ? 'destination' : 'origin',
    peerId: row.peerId,
    peerInstallationId: row.peerInstallationId,
    operationName: row.operationName,
    scope: row.scope,
    targetResource: row.targetResource,
    originUserId: row.originUserId,
    originUserEmail: row.originUserEmail,
    originUserName: row.originUserName,
    delegatedUserId: row.delegatedUserId,
    status: (row.status as ConnectOperationStatus) || 'accepted',
    idempotent: row.idempotent,
    destructive: row.destructive,
    expectedDisconnect: row.expectedDisconnect,
    responseStatus: row.responseStatus,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    correlationId: row.correlationId,
    startedAt: row.startedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

export function toEventView(row: {
  id: string;
  peerId: string | null;
  peerInstallationId: string | null;
  peerName: string | null;
  kind: string;
  detail: string | null;
  actorUserId: string | null;
  correlationId: string | null;
  createdAt: Date;
}): ConnectEventView {
  return {
    id: row.id,
    peerId: row.peerId,
    peerInstallationId: row.peerInstallationId,
    peerName: row.peerName,
    kind: row.kind,
    detail: row.detail,
    actorUserId: row.actorUserId,
    correlationId: row.correlationId,
    createdAt: row.createdAt.toISOString(),
  };
}

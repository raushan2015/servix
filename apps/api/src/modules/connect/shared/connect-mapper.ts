import {
  CONNECT_PROTOCOL_VERSION,
  type ConnectAvailabilityStatus,
  type ConnectEventView,
  type ConnectPeerView,
  type ConnectRequestDirection,
  type ConnectRequestStatus,
  type ConnectRequestView,
  type ConnectRoleLabel,
  type ConnectTransportSecurity,
  type ConnectTrustStatus,
} from '@servix/types';

export function isProtocolCompatible(remoteVersion: string): boolean {
  const [major] = remoteVersion.split('.');
  const [localMajor] = CONNECT_PROTOCOL_VERSION.split('.');
  return Boolean(major && localMajor && major === localMajor);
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
    capabilities: row.capabilities,
    trustStatus: (row.trustStatus as ConnectTrustStatus) || 'trusted',
    availabilityStatus: (row.availabilityStatus as ConnectAvailabilityStatus) || 'offline',
    inboundPermissions: row.inboundPermissions,
    outboundPermissions: row.outboundPermissions,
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

/** Servix Connect: multi-server identity, discovery, pairing, trust, and read-only remote monitoring. */

export const CONNECT_PROTOCOL_VERSION = '1.0' as const;

export const CONNECT_ROLE_LABELS = ['production', 'development', 'staging', 'backup', 'custom'] as const;
export type ConnectRoleLabel = (typeof CONNECT_ROLE_LABELS)[number];

export const CONNECT_SCOPES = [
  'monitoring:read',
  'systems:read',
  'docker:summary',
  'vms:summary',
  'services:read',
] as const;
export type ConnectScope = (typeof CONNECT_SCOPES)[number];

export type ConnectTransportSecurity = 'https' | 'http_e2ee';

export type ConnectTrustStatus = 'trusted' | 'revoked';

export type ConnectAvailabilityStatus =
  | 'online'
  | 'offline'
  | 'reconnecting'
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
  capabilities: string[];
  trustStatus: ConnectTrustStatus;
  availabilityStatus: ConnectAvailabilityStatus;
  inboundPermissions: string[];
  outboundPermissions: string[];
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

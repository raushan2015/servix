import { z } from 'zod';

const roleLabelSchema = z.enum(['production', 'development', 'staging', 'backup', 'custom']);
const scopeSchema = z.enum(['monitoring:read', 'systems:read', 'docker:summary', 'vms:summary', 'services:read']);

export const updateConnectIdentitySchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  roleLabel: roleLabelSchema.nullable().optional(),
  customRoleLabel: z.string().trim().max(40).nullable().optional(),
  discoveryEnabled: z.boolean().optional(),
  heartbeatIntervalSec: z.number().int().min(10).max(300).optional(),
});
export type UpdateConnectIdentityInput = z.infer<typeof updateConnectIdentitySchema>;

export const probePeerSchema = z.object({
  address: z.string().trim().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535).optional(),
});
export type ProbePeerInput = z.infer<typeof probePeerSchema>;

export const createConnectionRequestSchema = z.object({
  address: z.string().trim().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  expectedFingerprint: z.string().trim().min(16).max(160),
  email: z.email().optional(),
  password: z.string().min(1).max(200).optional(),
  twoFactorCode: z.string().trim().min(4).max(32).optional(),
  pairingCode: z.string().trim().min(6).max(64).optional(),
  requestedScopes: z.array(scopeSchema).min(1).max(10).default(['monitoring:read', 'systems:read', 'docker:summary', 'vms:summary', 'services:read']),
});
export type CreateConnectionRequestInput = z.infer<typeof createConnectionRequestSchema>;

export const acceptConnectionRequestSchema = z.object({
  grantedScopes: z.array(scopeSchema).min(1).max(10).default(['monitoring:read', 'systems:read', 'docker:summary', 'vms:summary', 'services:read']),
});
export type AcceptConnectionRequestInput = z.infer<typeof acceptConnectionRequestSchema>;

export const updateConnectPeerSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  roleLabel: roleLabelSchema.nullable().optional(),
  customRoleLabel: z.string().trim().max(40).nullable().optional(),
  inboundPermissions: z.array(scopeSchema).max(10).optional(),
  allowedUserIds: z.array(z.string().uuid()).max(200).optional(),
});
export type UpdateConnectPeerInput = z.infer<typeof updateConnectPeerSchema>;

export const peerChallengeSchema = z.object({
  nonce: z.string().min(16).max(128),
  timestamp: z.string().min(10).max(64),
});
export type PeerChallengeInput = z.infer<typeof peerChallengeSchema>;

export const peerPairSchema = z.object({
  requestId: z.string().uuid(),
  requesterInstallationId: z.string().uuid(),
  requesterDisplayName: z.string().min(1).max(80),
  requesterAddress: z.string().min(1).max(255),
  requesterPublicKey: z.string().min(16).max(512),
  requesterKxPublicKey: z.string().min(16).max(512),
  requesterFingerprint: z.string().min(16).max(160),
  requesterAppVersion: z.string().min(1).max(64),
  requesterProtocolVersion: z.string().min(1).max(16),
  requesterEphemeralPublicKey: z.string().min(16).max(512),
  nonce: z.string().min(16).max(128),
  timestamp: z.string().min(10).max(64),
  signature: z.string().min(16).max(512),
  encryptedPayload: z.string().min(16).max(8192),
});
export type PeerPairInput = z.infer<typeof peerPairSchema>;

export const peerHandshakeAcceptSchema = z.object({
  remoteRequestId: z.string().uuid(),
  peerInstallationId: z.string().uuid(),
  peerEphemeralPublicKey: z.string().min(16).max(512),
  nonce: z.string().min(16).max(128),
  timestamp: z.string().min(10).max(64),
  signature: z.string().min(16).max(512),
  encryptedPayload: z.string().min(16).max(8192),
});
export type PeerHandshakeAcceptInput = z.infer<typeof peerHandshakeAcceptSchema>;

export const peerHandshakeConfirmSchema = z.object({
  requestId: z.string().uuid(),
  requesterInstallationId: z.string().uuid(),
  timestamp: z.string().min(10).max(64),
  nonce: z.string().min(16).max(128),
  signature: z.string().min(16).max(512),
  hmac: z.string().min(16).max(128),
});
export type PeerHandshakeConfirmInput = z.infer<typeof peerHandshakeConfirmSchema>;

export const peerPollRequestSchema = z.object({
  requesterInstallationId: z.string().uuid(),
  timestamp: z.string().min(10).max(64),
  nonce: z.string().min(16).max(128),
  signature: z.string().min(16).max(512),
});
export type PeerPollRequestInput = z.infer<typeof peerPollRequestSchema>;

export const peerCancelRequestSchema = z.object({
  requesterInstallationId: z.string().uuid(),
  timestamp: z.string().min(10).max(64),
  nonce: z.string().min(16).max(128),
  signature: z.string().min(16).max(512),
});
export type PeerCancelRequestInput = z.infer<typeof peerCancelRequestSchema>;

export const remoteCapabilityQuerySchema = z.object({
  capability: z.enum([
    'server.overview',
    'server.history',
    'server.activity',
    'server.docker.summary',
    'server.docker.containers',
    'server.vms.summary',
    'server.vms.list',
    'server.services.overview',
    'systems.overview',
    'systems.services',
    'systems.resources',
    'systems.events',
    'systems.alerts',
  ]),
  window: z.enum(['1h', '6h', '1d', '7d', 'now', '24h']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type RemoteCapabilityQueryInput = z.infer<typeof remoteCapabilityQuerySchema>;

export const peerCapabilityRequestSchema = z.object({
  capability: remoteCapabilityQuerySchema.shape.capability,
  params: z
    .object({
      window: z.enum(['1h', '6h', '1d', '7d', 'now', '24h']).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    })
    .optional(),
});
export type PeerCapabilityRequestInput = z.infer<typeof peerCapabilityRequestSchema>;

export const peerRotateCredentialsSchema = z.object({
  peerEphemeralPublicKey: z.string().min(16).max(512),
  nonce: z.string().min(16).max(128),
  encryptedPayload: z.string().min(16).max(4096),
});
export type PeerRotateCredentialsInput = z.infer<typeof peerRotateCredentialsSchema>;

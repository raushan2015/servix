// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import { CONNECT_ACCESS_LEVELS, CONNECT_ROLE_LABELS, CONNECT_SCOPES } from '@servix/types';

const roleLabelSchema = z.enum(CONNECT_ROLE_LABELS);
const accessLevelSchema = z.enum(CONNECT_ACCESS_LEVELS);
export const connectScopeSchema = z.enum(CONNECT_SCOPES);

const DEFAULT_READ_SCOPES = ['monitoring:read', 'systems:read', 'docker:summary', 'vms:summary', 'services:read'] as const;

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
  requestedScopes: z.array(connectScopeSchema).min(1).max(100).default([...DEFAULT_READ_SCOPES]),
});
export type CreateConnectionRequestInput = z.infer<typeof createConnectionRequestSchema>;

export const acceptConnectionRequestSchema = z.object({
  grantedScopes: z.array(connectScopeSchema).min(1).max(100).default([...DEFAULT_READ_SCOPES]),
  delegatedUserId: z.string().uuid().optional(),
});
export type AcceptConnectionRequestInput = z.infer<typeof acceptConnectionRequestSchema>;

export const updateConnectPeerSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  roleLabel: roleLabelSchema.nullable().optional(),
  customRoleLabel: z.string().trim().max(40).nullable().optional(),
  inboundPermissions: z.array(connectScopeSchema).max(100).optional(),
  delegatedUserId: z.string().uuid().nullable().optional(),
  allowedUserIds: z.array(z.string().uuid()).max(200).optional(),
});
export type UpdateConnectPeerInput = z.infer<typeof updateConnectPeerSchema>;

export const createPermissionRequestSchema = z.object({
  accessLevel: accessLevelSchema,
  requestedScopes: z.array(connectScopeSchema).min(1).max(100),
  reason: z.string().trim().max(500).optional(),
});
export type CreatePermissionRequestInput = z.infer<typeof createPermissionRequestSchema>;

export const decidePermissionRequestSchema = z.object({
  decision: z.enum(['approve', 'partial', 'reject']),
  grantedScopes: z.array(connectScopeSchema).max(100).optional(),
  delegatedUserId: z.string().uuid().optional(),
  note: z.string().trim().max(500).optional(),
});
export type DecidePermissionRequestInput = z.infer<typeof decidePermissionRequestSchema>;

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

export const peerPermissionRequestFrameSchema = z.object({
  remoteRequestId: z.string().uuid(),
  requestedAccessLevel: accessLevelSchema,
  requestedScopes: z.array(connectScopeSchema).min(1).max(100),
  reason: z.string().max(500).nullable().optional(),
  originUserId: z.string().uuid().optional(),
  originUserEmail: z.string().max(320).optional(),
  originUserName: z.string().max(120).optional(),
  expiresAt: z.string().min(10).max(64),
});
export type PeerPermissionRequestFrameInput = z.infer<typeof peerPermissionRequestFrameSchema>;

export const peerPermissionDecisionFrameSchema = z.object({
  remoteRequestId: z.string().uuid(),
  status: z.enum(['approved', 'partially_approved', 'rejected']),
  approvedAccessLevel: accessLevelSchema.nullable().optional(),
  grantedScopes: z.array(connectScopeSchema).max(100),
  decisionNote: z.string().max(500).nullable().optional(),
  decidedAt: z.string().min(10).max(64),
});
export type PeerPermissionDecisionFrameInput = z.infer<typeof peerPermissionDecisionFrameSchema>;

export const peerPermissionCancelFrameSchema = z.object({
  remoteRequestId: z.string().uuid(),
});
export type PeerPermissionCancelFrameInput = z.infer<typeof peerPermissionCancelFrameSchema>;

export const peerPermissionPollFrameSchema = z.object({
  remoteRequestId: z.string().uuid(),
});
export type PeerPermissionPollFrameInput = z.infer<typeof peerPermissionPollFrameSchema>;

export const peerPermissionsSyncFrameSchema = z.object({
  grantedScopes: z.array(connectScopeSchema).max(100),
  accessLevel: accessLevelSchema.optional(),
});
export type PeerPermissionsSyncFrameInput = z.infer<typeof peerPermissionsSyncFrameSchema>;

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

export const dispatchRemoteOperationSchema = z.object({
  operationUuid: z.string().uuid().optional(),
  params: z.record(z.string(), z.string().max(512)).optional(),
  query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  body: z.unknown().optional(),
  targetResource: z.string().trim().max(256).optional(),
  confirmation: z
    .object({
      installationId: z.string().uuid(),
      displayName: z.string().min(1).max(80),
      targetResource: z.string().max(256).optional(),
    })
    .optional(),
});
export type DispatchRemoteOperationInput = z.infer<typeof dispatchRemoteOperationSchema>;

export const peerOperationFrameSchema = z.object({
  operationUuid: z.string().uuid(),
  operationName: z.string().min(1).max(120),
  params: z.record(z.string(), z.string().max(512)).optional(),
  query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  body: z.unknown().optional(),
  targetResource: z.string().max(256).optional(),
  originActor: z.object({
    userId: z.string().uuid(),
    email: z.string().max(320),
    name: z.string().max(120),
    role: z.string().max(32),
  }),
  stepUpProof: z
    .object({
      verifiedAt: z.string().min(10).max(64),
      method: z.enum(['password_step_up', 'mobile_bearer']),
    })
    .optional(),
  confirmation: z
    .object({
      installationId: z.string().uuid(),
      displayName: z.string().min(1).max(80),
      targetResource: z.string().max(256).optional(),
    })
    .optional(),
});
export type PeerOperationFrameInput = z.infer<typeof peerOperationFrameSchema>;

export const createRemoteStreamTicketSchema = z.object({
  streamType: z.enum(['terminal', 'container_shell', 'vm_console']),
  params: z.record(z.string(), z.string().max(128)).default({}),
});
export type CreateRemoteStreamTicketInput = z.infer<typeof createRemoteStreamTicketSchema>;

export const peerStreamIssueFrameSchema = z.object({
  streamType: z.enum(['terminal', 'container_shell', 'vm_console']),
  params: z.record(z.string(), z.string().max(128)),
  originActor: z.object({
    userId: z.string().uuid(),
    email: z.string().max(320),
    name: z.string().max(120),
    role: z.string().max(32),
  }),
  stepUpProof: z
    .object({
      verifiedAt: z.string().min(10).max(64),
      method: z.enum(['password_step_up', 'mobile_bearer']),
    })
    .optional(),
});
export type PeerStreamIssueFrameInput = z.infer<typeof peerStreamIssueFrameSchema>;

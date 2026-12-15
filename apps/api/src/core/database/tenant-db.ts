// Author: RAUSHAN KUMAR CHAUDHARY
import { Prisma } from '@servix/database';
import { currentOrgId } from '../context/request-context.js';
import type { PrismaService } from './prisma.service.js';

/**
 * Models that carry `organizationId`. Every query on them is scoped to the
 * organization in the request context (docs/BACKEND-ARCHITECTURE.md §4).
 * Child tables without the column (ChatMessage) must be reached through a
 * parent that was loaded via TenantDb.
 */
const TENANT_MODELS = new Set<string>([
  'Member',
  'Activity',
  'Service',
  'Alert',
  'Setting',
  'AuditLog',
  'SystemEvent',
  'Chat',
  'AutomationDraft',
  'AutomationSecret',
  'AutomationNotificationRule',
  'ConnectIdentity',
  'ConnectPeer',
  'ConnectPeerGrant',
  'ConnectPermissionRequest',
  'ConnectOperation',
  'ConnectRequest',
  'ConnectPairingCode',
  'ConnectEvent',
  'ComputeContributionPolicy',
  'ComputePeerGrant',
  'ComputeNodeInventory',
  'ComputeCapacitySnapshot',
  'ComputeReservation',
  'ComputeAllocation',
  'ComputeProtectionEvent',
  'ComputeDiagnosticRun',
  'ComputeSchedulerConfig',
  'ComputeWorkloadBatch',
  'ComputeWorkload',
  'ComputeWorkloadDependency',
  'ComputeExecutionAttempt',
  'ComputeArtifact',
  'ComputeWorkloadEvent',
  'ComputeSchedulingDecision',
  'ComputeAssistanceSession',
] satisfies Prisma.ModelName[]);

type AnyArgs = Record<string, unknown>;

function withOrg<T extends AnyArgs>(data: T, orgId: string): T {
  if (data.organizationId !== undefined && data.organizationId !== orgId) {
    throw new Error('Cross-tenant write blocked');
  }
  return { ...data, organizationId: orgId };
}

/**
 * Prisma client that injects `organizationId` into every where/create.
 * Writes must use scalar foreign keys (`projectId`), not `connect`, because
 * Prisma does not allow mixing both styles with the injected column.
 */
export function createTenantDb(prisma: PrismaService) {
  return prisma.$extends({
    name: 'tenant-scope',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!model || !TENANT_MODELS.has(model)) return query(args);
          const orgId = currentOrgId();
          const a = (args ?? {}) as AnyArgs;
          switch (operation) {
            case 'create':
              a.data = withOrg(a.data as AnyArgs, orgId);
              break;
            case 'createMany':
            case 'createManyAndReturn':
              a.data = Array.isArray(a.data)
                ? (a.data as AnyArgs[]).map((d) => withOrg(d, orgId))
                : withOrg(a.data as AnyArgs, orgId);
              break;
            case 'upsert':
              a.where = { ...(a.where as AnyArgs), organizationId: orgId };
              a.create = withOrg(a.create as AnyArgs, orgId);
              break;
            default:
              a.where = { ...((a.where as AnyArgs | undefined) ?? {}), organizationId: orgId };
          }
          return query(a as typeof args);
        },
      },
    },
  });
}

export type TenantDb = ReturnType<typeof createTenantDb>;
/** Interactive-transaction client of TenantDb (same scoping). */
export type TenantTx = Parameters<Parameters<TenantDb['$transaction']>[0]>[0];
export const TENANT_DB = Symbol('TENANT_DB');

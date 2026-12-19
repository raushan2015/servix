// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { CiView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { requireCiOwner } from '../ci-access.js';

@Injectable()
export class CiQuery {
  constructor(private agent: HostAgentClient, @Inject(TENANT_DB) private db: TenantDb) {}

  async run(): Promise<CiView> {
    requireCiOwner();
    const view = await this.agent.get<CiView>('/v1/ci');
    const where = { organizationId: currentOrgId() };
    const [policy, scheduler] = await Promise.all([
      this.db.computeContributionPolicy.findUnique({ where }),
      this.db.computeSchedulerConfig.findUnique({ where }),
    ]);
    view.needsDefaults = (!policy || (!policy.enabled && !policy.emergencyStopActive && policy.policyRevision === 1 && !policy.maxCpuMillicores))
      && (!scheduler || (!scheduler.resourceSharingEnabled && scheduler.configRevision === 1))
      && !await this.db.connectPeer.count({ where });
    if (!view.needsDefaults && !view.issue && (!policy?.enabled || policy.emergencyStopActive || !scheduler?.resourceSharingEnabled)) view.issue = 'policy';
    return view;
  }
}

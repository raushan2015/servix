// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeCapacityBreakdown, ComputeContributionPolicyView } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { mapPolicy } from '../../shared/compute-mapper.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class GetComputePolicyQuery {
  constructor(private readonly policyService: ComputePolicyService) {}

  async run(): Promise<{ policy: ComputeContributionPolicyView; capacity: ComputeCapacityBreakdown }> {
    const orgId = currentOrgId();
    const adv = await this.policyService.refreshLocalSnapshot(orgId);
    const row = await this.policyService.ensureLocalPolicy(orgId);
    return {
      policy: mapPolicy(row),
      capacity: adv.capacity,
    };
  }
}

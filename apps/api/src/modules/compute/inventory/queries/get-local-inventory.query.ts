// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeNodeHardwareInventory } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class GetLocalInventoryQuery {
  constructor(private readonly policyService: ComputePolicyService) {}

  async run(): Promise<ComputeNodeHardwareInventory> {
    const orgId = currentOrgId();
    const adv = await this.policyService.refreshLocalSnapshot(orgId);
    return adv.inventory;
  }
}

// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeCapacityAdvertisement } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class GetComputeCapacityQuery {
  constructor(private readonly policyService: ComputePolicyService) {}

  async run(): Promise<ComputeCapacityAdvertisement> {
    return this.policyService.refreshLocalSnapshot(currentOrgId());
  }
}

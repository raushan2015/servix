// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeWorkloadView } from '@servix/types';
import type { SubmitComputeWorkloadInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { ComputeWorkloadOrchestratorService } from '../workload-orchestrator.service.js';

@Injectable()
export class SubmitComputeWorkloadCommand {
  constructor(private readonly orchestrator: ComputeWorkloadOrchestratorService) {}

  execute(input: SubmitComputeWorkloadInput): Promise<ComputeWorkloadView> {
    const orgId = currentOrgId();
    const actor = currentActor();
    return this.orchestrator.submitWorkload(orgId, actor.id ?? 'system', input);
  }
}

// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SubmitComputeBatchInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { ComputeWorkloadOrchestratorService } from '../workload-orchestrator.service.js';

@Injectable()
export class SubmitComputeBatchCommand {
  constructor(private readonly orchestrator: ComputeWorkloadOrchestratorService) {}

  execute(input: SubmitComputeBatchInput) {
    const orgId = currentOrgId();
    const actor = currentActor();
    return this.orchestrator.submitBatch(orgId, actor.id ?? 'system', input);
  }
}

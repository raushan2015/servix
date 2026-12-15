// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeWorkloadView } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { ComputeWorkloadOrchestratorService } from '../workload-orchestrator.service.js';

@Injectable()
export class CancelComputeWorkloadCommand {
  constructor(private readonly orchestrator: ComputeWorkloadOrchestratorService) {}

  execute(id: string): Promise<ComputeWorkloadView> {
    return this.orchestrator.cancelWorkload(currentOrgId(), id);
  }
}

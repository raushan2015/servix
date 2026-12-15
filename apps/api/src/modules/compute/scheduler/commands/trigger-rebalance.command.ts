// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { ComputeWorkloadOrchestratorService } from '../../workloads/workload-orchestrator.service.js';

@Injectable()
export class TriggerComputeRebalanceCommand {
  constructor(private readonly orchestrator: ComputeWorkloadOrchestratorService) {}

  execute(maxDispatch = 120) {
    return this.orchestrator.rebalance(currentOrgId(), { trigger: 'manual', refreshPeers: true, maxDispatch });
  }
}

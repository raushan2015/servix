// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeOverloadStatusView } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { ComputeSchedulerService } from '../scheduler.service.js';

@Injectable()
export class GetComputeOverloadStatusQuery {
  constructor(private readonly scheduler: ComputeSchedulerService) {}

  run(): Promise<ComputeOverloadStatusView> {
    return this.scheduler.evaluateOverload(currentOrgId(), { recordTransition: true });
  }
}

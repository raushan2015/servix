// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeSchedulerConfigView } from '@servix/types';
import type { UpdateComputeSchedulerConfigInput } from '@servix/validation';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { ComputeSchedulerService } from '../scheduler.service.js';

@Injectable()
export class UpdateComputeSchedulerConfigCommand {
  constructor(private readonly scheduler: ComputeSchedulerService) {}

  execute(input: UpdateComputeSchedulerConfigInput): Promise<ComputeSchedulerConfigView> {
    return this.scheduler.updateConfig(currentOrgId(), input);
  }
}

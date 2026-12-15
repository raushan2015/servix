// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { StepUpService } from '../../../core/auth/step-up.js';
import { currentContext } from '../../../core/context/request-context.js';

/** GET /me/step-up — whether high-risk actions are unlocked, and until when. */
@Injectable()
export class GetStepUpQuery {
  constructor(private readonly stepUp: StepUpService) {}

  async run(): Promise<{ active: boolean; until: string | null }> {
    const until = await this.stepUp.until(currentContext().sessionId);
    return { active: !!until, until: until?.toISOString() ?? null };
  }
}

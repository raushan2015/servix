// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { UpdateStatus } from '@servix/types';
import { UpdateChecker } from '../shared/update-checker.js';

/** POST /updates/check — ask GitHub Releases now (profile menu › Check for Updates). */
@Injectable()
export class CheckUpdateCommand {
  constructor(private readonly updates: UpdateChecker) {}

  async execute(): Promise<UpdateStatus> {
    await this.updates.check();
    return this.updates.status();
  }
}

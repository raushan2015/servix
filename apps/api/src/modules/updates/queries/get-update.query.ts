// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { UpdateStatus } from '@servix/types';
import { UpdateChecker } from '../shared/update-checker.js';

/** GET /updates — the version running and the newest release on GitHub, as last asked. */
@Injectable()
export class GetUpdateQuery {
  constructor(private readonly updates: UpdateChecker) {}

  run(): Promise<UpdateStatus> {
    return this.updates.status();
  }
}

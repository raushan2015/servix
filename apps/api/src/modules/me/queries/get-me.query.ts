// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Me } from '@servix/types';
import { MeReadModel } from '../shared/me-read-model.js';

/** GET /me — signed-in user, organization, product, role and permissions. */
@Injectable()
export class GetMeQuery {
  constructor(private readonly readModel: MeReadModel) {}

  run(): Promise<Me> {
    return this.readModel.get();
  }
}

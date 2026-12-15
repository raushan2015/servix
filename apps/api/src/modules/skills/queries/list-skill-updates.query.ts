// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SkillSourceUpdate } from '@servix/types';
import { SkillUpstream } from '../shared/skill-upstream.js';

/** GET /skills/updates — for each place the skills come from: the copy in use, the newest published one, and whether an update is there. */
@Injectable()
export class ListSkillUpdatesQuery {
  constructor(private readonly upstream: SkillUpstream) {}

  run(fresh: boolean): Promise<SkillSourceUpdate[]> {
    return this.upstream.state(fresh);
  }
}

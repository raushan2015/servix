// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask, UpdateInstall } from '@servix/types';
import { conflict } from '../../../core/errors/problem.js';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { UpdateChecker } from '../shared/update-checker.js';
import { updateProgress } from '../shared/update-progress.js';

/**
 * POST /updates/install — install the newest version from the panel: the server agent runs `servix update`.
 * The panel restarts itself on the way; the page follows it with GET /updates/install.
 */
@Injectable()
export class StartUpdateInstallCommand {
  constructor(
    private readonly updates: UpdateChecker,
    private readonly host: HostActions,
  ) {}

  async execute(): Promise<UpdateInstall> {
    await this.updates.check();
    const s = await this.updates.status();
    if (!s.available) throw conflict('UP_TO_DATE', 'This server already has the newest version.');
    const task = await this.host.run<HostTask>('panel.update', 'panel', `Started the update from ${s.current} to ${s.latest}`, '/v1/panel-update', {}, 30_000);
    return updateProgress(task);
  }
}

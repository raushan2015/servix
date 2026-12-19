// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { CiUpdate, CiView } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { conflict } from '../../../../core/errors/problem.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { UpdateComputePolicyCommand } from '../../policies/commands/update-policy.command.js';
import { ComputeSchedulerService } from '../../scheduler/scheduler.service.js';
import { requireCiOwner } from '../ci-access.js';
import { CiQuery } from '../queries/ci.query.js';

@Injectable()
export class SaveCiCommand {
  constructor(private host: HostActions, private query: CiQuery, private policy: UpdateComputePolicyCommand,
    private scheduler: ComputeSchedulerService) {}

  async execute(input: CiUpdate): Promise<CiView> {
    requireCiOwner();
    const orgId = currentOrgId();
    if (input.enabled && input.configureDefaults) {
      const view = await this.query.run();
      if (!view.needsDefaults || view.settings.revision !== input.revision || view.issue || view.cores < 2) {
        throw conflict('CI_POLICY_CHANGED', 'Review the current server limits before starting builds.');
      }
      await this.host.agent.post('/v1/ci/preflight', { input });
      // Only an untouched standalone installation can use the one-click preset.
      const updated = await this.policy.execute({
        enabled: true, mode: 'dynamic', maxCpuMillicores: view.cores * 1000,
        maxMemoryBytes: 8 * 2 ** 30, maxStorageBytes: 50 * 2 ** 30,
        maxPids: Math.max(64, 28 + view.cores), minCpuHeadroomPct: 5,
        allowedWorkloadCategories: ['batch', 'diagnostic'], allowedRuntimes: ['restricted_host'],
      });
      if (!updated.enforcementStatus.verified) throw conflict('CI_LIMITS', 'Server limits could not be verified.');
      await this.scheduler.toggleResourceSharing(orgId, { resourceSharingEnabled: true, drainAction: 'drain' });
    }
    return this.host.run('server.github_builds', 'GitHub Actions', JSON.stringify(input), '/v1/ci', { input, orgId });
  }
}

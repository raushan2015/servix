// Author: RAUSHAN KUMAR CHAUDHARY
import { hostname } from 'node:os';
import { HttpException, Injectable } from '@nestjs/common';
import type { ContainerItem, ServicesOverview } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { badRequest, notFound } from '../../../core/errors/problem.js';
import { SERVICE_CATALOG, slugify } from '../shared/service-catalog.js';

/** Keep host-agent configuration, authorization, and connection errors intact during Docker-to-native fallback. */
function rethrowHostAgentError(error: unknown): void {
  if (!(error instanceof HttpException)) return;
  const response = error.getResponse();
  if (response && typeof response === 'object' && 'code' in response && typeof response.code === 'string' && response.code.startsWith('HOST_AGENT_')) {
    throw error;
  }
}

/**
 * POST /systems/services/:key/restart — restarts the container or native host
 * service behind a service (API, worker, PostgreSQL, Redis) through the host
 * agent. Restarting the API itself answers first, then restarts.
 */
@Injectable()
export class RestartServiceCommand {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  async execute(key: string): Promise<{ ok: true; container: string; self: boolean }> {
    const [name, meta] = Object.entries(SERVICE_CATALOG).find(([n]) => slugify(n) === key) ?? [];
    if (!name || !meta) throw notFound('Service');
    if (!meta.compose) throw badRequest('NOT_RESTARTABLE', `${name} does not run in its own container`);

    const containers = await this.agent.get<ContainerItem[]>('/v1/docker/containers').catch((e: unknown) => {
      rethrowHostAgentError(e);
      return [] as ContainerItem[];
    });
    // Docker's default hostname is the short container id.
    const self = containers.find((c) => c.id.startsWith(hostname()));
    const candidates = self ? containers.filter((c) => c.service === meta.compose && (!self.project || c.project === self.project)) : [];
    if (self && candidates.length === 1) {
      const target = candidates[0]!;
      const isSelf = target.id === self.id;
      const run = () => this.host.run('container.restart', target.name, `Restarted ${name} (container ${target.name})`, '/v1/docker/container/action', { id: target.id, name: target.name, action: 'restart' }, 90_000);
      if (isSelf) {
        // The restart stops this process: record and answer first.
        this.host.record('container.restart', target.name, `Restarted ${name} (container ${target.name})`);
        setTimeout(() => void this.agent.post('/v1/docker/container/action', { id: target.id, name: target.name, action: 'restart' }, 90_000).catch(() => undefined), 500);
      } else {
        await run();
      }
      return { ok: true, container: target.name, self: isSelf };
    }

    // Native install: each service runs as servix-<compose> (or techshan-<compose> on older installs).
    const { services } = await this.agent.get<ServicesOverview>('/v1/services').catch((e: unknown) => {
      rethrowHostAgentError(e);
      return { services: [] as ServicesOverview['services'] };
    });
    const unitNames = [`servix-${meta.compose}`, `techshan-${meta.compose}`];
    const unit = services.find((s) => unitNames.includes(s.name));
    if (!unit) throw badRequest('CONTAINER_NOT_FOUND', `Could not find the one container running ${name} on this server`);
    const isSelf = meta.compose === 'api';
    if (isSelf) {
      this.host.record('service.restart', unit.name, `Restarted ${name} (service ${unit.name})`);
      setTimeout(() => void this.agent.post('/v1/services/action', { name: unit.name, action: 'restart' }, 90_000).catch(() => undefined), 500);
    } else {
      await this.host.run('service.restart', unit.name, `Restarted ${name} (service ${unit.name})`, '/v1/services/action', { name: unit.name, action: 'restart' }, 90_000);
    }
    return { ok: true, container: unit.name, self: isSelf };
  }
}

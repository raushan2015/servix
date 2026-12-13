import http from 'node:http';
import { Injectable } from '@nestjs/common';
import type { ComputeRoutingStateView, ComputeServiceReplicaView } from '@servix/types';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict, notFound, problem } from '../../../core/errors/problem.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { PeerClientService } from '../../connect/shared/peer-client.service.js';

export interface SelectableEndpoint {
  replicaId: string;
  installationId: string;
  isLocal: boolean;
  state: string;
  healthStatus: string;
  weight: number;
  activeConnections: number;
  avgLatencyMs: number | null;
  errorCount: number;
  endpointHost: string;
  endpointPort: number | null;
}

export function selectReplicaEndpoint(
  endpoints: SelectableEndpoint[],
  strategy: 'local_preferred' | 'weighted_health' | 'lowest_latency',
  rrCounter = 0,
): SelectableEndpoint | null {
  const healthy = endpoints.filter(
    (e) => e.state === 'healthy' && e.healthStatus === 'healthy' && e.weight > 0,
  );
  if (!healthy.length) return null;

  if (strategy === 'local_preferred') {
    const locals = healthy.filter((e) => e.isLocal);
    const pool = locals.length > 0 ? locals : healthy;
    return [...pool].sort(
      (a, b) =>
        a.activeConnections - b.activeConnections ||
        (a.avgLatencyMs ?? 10) - (b.avgLatencyMs ?? 10) ||
        b.weight - a.weight,
    )[rrCounter % pool.length] ?? pool[0]!;
  }

  if (strategy === 'lowest_latency') {
    return [...healthy].sort(
      (a, b) =>
        (a.avgLatencyMs ?? (a.isLocal ? 2 : 25)) +
        a.activeConnections * 10 -
        ((b.avgLatencyMs ?? (b.isLocal ? 2 : 25)) + b.activeConnections * 10),
    )[0]!;
  }

  // weighted_health: score proportional to effective health weight / active load
  return [...healthy].sort((a, b) => {
    const scoreA = a.weight / ((1 + a.activeConnections) * (1 + a.errorCount * 0.25) * (1 + (a.avgLatencyMs ?? 5) / 100));
    const scoreB = b.weight / ((1 + b.activeConnections) * (1 + b.errorCount * 0.25) * (1 + (b.avgLatencyMs ?? 5) / 100));
    return scoreB - scoreA;
  })[0]!;
}

export function renderHaproxyBackendConfig(
  serviceName: string,
  replicas: Array<{
    id: string;
    endpointHost: string;
    endpointPort: number | null;
    weight: number;
    state: string;
    healthStatus: string;
  }>,
  healthCheckPath: string,
): string {
  const safeName = serviceName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const lines = [
    `backend servix_${safeName}`,
    `  mode http`,
    `  balance leastconn`,
    `  option httpchk GET ${healthCheckPath}`,
  ];
  for (const r of replicas) {
    if (!r.endpointPort) continue;
    const disabled = r.state === 'draining' || r.state !== 'healthy' || r.healthStatus !== 'healthy' ? ' disabled' : '';
    lines.push(
      `  server rep_${r.id.slice(0, 8)} ${r.endpointHost}:${r.endpointPort} weight ${Math.max(1, r.weight)} check inter 5s fall 3 rise 2${disabled}`,
    );
  }
  return lines.join('\n');
}

@Injectable()
export class ComputeServiceLoadBalancerService {
  private rrCounter = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
  ) {}

  async syncRoutingTable(orgId: string, serviceId: string): Promise<ComputeRoutingStateView> {
    const svc = await this.prisma.computeRegisteredService.findFirst({
      where: { id: serviceId, organizationId: orgId },
      include: { replicas: true },
    });
    if (!svc) throw notFound('Registered compute service');

    const healthyEndpoints = svc.replicas
      .filter((r) => r.state === 'healthy' && r.healthStatus === 'healthy')
      .map((r) => ({
        replicaId: r.id,
        installationId: r.installationId,
        weight: r.weight,
        avgLatencyMs: r.avgLatencyMs,
        isLocal: r.isLocal,
      }));
    const drainingEndpoints = svc.replicas.filter((r) => r.state === 'draining').map((r) => r.id);
    const haproxyConfigPreview = renderHaproxyBackendConfig(svc.name, svc.replicas, svc.healthCheckPath);

    const row = await this.prisma.computeRoutingState.upsert({
      where: { serviceId: svc.id },
      create: {
        organizationId: orgId,
        serviceId: svc.id,
        revision: 1,
        backendKind: 'servix_l7_builtin',
        healthyEndpoints: JSON.parse(JSON.stringify(healthyEndpoints)),
        drainingEndpoints,
        haproxyConfigPreview,
      },
      update: {
        revision: { increment: 1 },
        healthyEndpoints: JSON.parse(JSON.stringify(healthyEndpoints)),
        drainingEndpoints,
        haproxyConfigPreview,
      },
    });

    return {
      serviceId: svc.id,
      revision: row.revision,
      backendKind: row.backendKind as 'servix_l7_builtin' | 'haproxy_exported',
      localPreferred: svc.routingStrategy === 'local_preferred',
      healthyEndpoints,
      drainingEndpoints,
      haproxyConfigPreview: row.haproxyConfigPreview,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Health-aware L7 request distribution across local and remote replicas with graceful draining. */
  async routeHttpRequest(
    orgId: string,
    serviceId: string,
    input: { path: string; method?: string; body?: unknown },
  ): Promise<{
    routedReplicaId: string;
    installationId: string;
    isLocal: boolean;
    statusCode: number;
    latencyMs: number;
    body: Record<string, unknown> | string | null;
  }> {
    const [svc, cfg, identity] = await Promise.all([
      this.prisma.computeRegisteredService.findFirst({
        where: { id: serviceId, organizationId: orgId },
        include: { replicas: true },
      }),
      this.prisma.computeSchedulerConfig.findUnique({ where: { organizationId: orgId } }),
      this.identityService.ensureIdentity(orgId),
    ]);
    if (!svc) throw notFound('Registered compute service');
    if (!svc.enabled) throw conflict('SERVICE_DISABLED', 'Service is disabled');

    const allowRemoteRouting = Boolean(cfg?.resourceSharingEnabled && cfg?.serviceLoadBalancingEnabled);
    const candidates: SelectableEndpoint[] = svc.replicas
      .filter((r) => r.isLocal || allowRemoteRouting)
      .map((r) => ({
        replicaId: r.id,
        installationId: r.installationId,
        isLocal: r.isLocal,
        state: r.state,
        healthStatus: r.healthStatus,
        weight: r.weight,
        activeConnections: r.activeConnections,
        avgLatencyMs: r.avgLatencyMs,
        errorCount: r.errorCount,
        endpointHost: r.endpointHost,
        endpointPort: r.endpointPort,
      }));

    this.rrCounter = (this.rrCounter + 1) % 1_000_000;
    const chosen = selectReplicaEndpoint(
      candidates,
      svc.routingStrategy as 'local_preferred' | 'weighted_health' | 'lowest_latency',
      this.rrCounter,
    );
    if (!chosen) {
      throw problem(503, 'NO_HEALTHY_REPLICAS', 'No healthy local or authorized remote replicas are available');
    }

    await this.prisma.computeServiceReplica.update({
      where: { id: chosen.replicaId },
      data: { activeConnections: { increment: 1 } },
    });

    const started = performance.now();
    try {
      let statusCode = 200;
      let respBody: Record<string, unknown> | string | null = null;
      const cleanPath = input.path.startsWith('/') ? input.path : `/${input.path}`;

      if (chosen.isLocal && chosen.endpointPort) {
        const res = await this.localLoopbackRequest(
          chosen.endpointHost,
          chosen.endpointPort,
          input.method ?? 'GET',
          cleanPath,
          input.body,
        );
        statusCode = res.statusCode;
        respBody = res.body;
      } else {
        const peer = await this.prisma.connectPeer.findFirst({
          where: { organizationId: orgId, peerInstallationId: chosen.installationId, trustStatus: 'trusted' },
        });
        if (!peer) throw problem(502, 'PEER_UNREACHABLE', 'Remote replica host unreachable');
        const forwarded = await this.peerClient.callTrustedPeer<{ statusCode: number; body: Record<string, unknown> | string | null }>({
          identity,
          peer,
          method: 'POST',
          path: `/api/v1/connect/peer/compute/services/${chosen.replicaId}/forward`,
          body: { path: cleanPath, method: input.method ?? 'GET', body: input.body },
          timeoutMs: 10_000,
        });
        statusCode = forwarded.data.statusCode;
        respBody = forwarded.data.body;
      }

      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      const newAvg =
        chosen.avgLatencyMs == null ? latencyMs : Math.round((chosen.avgLatencyMs * 0.7 + latencyMs * 0.3) * 10) / 10;
      const isErr = statusCode >= 500;
      await this.prisma.computeServiceReplica.update({
        where: { id: chosen.replicaId },
        data: {
          activeConnections: { decrement: 1 },
          requestsServed: { increment: 1 },
          avgLatencyMs: newAvg,
          ...(isErr ? { errorCount: { increment: 1 } } : {}),
        },
      });
      return {
        routedReplicaId: chosen.replicaId,
        installationId: chosen.installationId,
        isLocal: chosen.isLocal,
        statusCode,
        latencyMs,
        body: respBody,
      };
    } catch (err) {
      await this.prisma.computeServiceReplica.update({
        where: { id: chosen.replicaId },
        data: {
          activeConnections: { decrement: 1 },
          errorCount: { increment: 1 },
          healthStatus: 'unhealthy',
          state: 'degraded',
        },
      }).catch(() => undefined);
      await this.syncRoutingTable(orgId, serviceId).catch(() => undefined);
      throw err;
    }
  }

  localLoopbackRequest(
    host: string,
    port: number,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ statusCode: number; body: Record<string, unknown> | string | null }> {
    return new Promise((resolve, reject) => {
      const payload = body === undefined ? undefined : JSON.stringify(body);
      const req = http.request(
        {
          host,
          port,
          method,
          path,
          timeout: 5_000,
          headers: payload
            ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }
            : undefined,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            try {
              resolve({ statusCode: res.statusCode ?? 200, body: text ? JSON.parse(text) : null });
            } catch {
              resolve({ statusCode: res.statusCode ?? 200, body: text });
            }
          });
        },
      );
      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy(new Error('Replica request timed out'));
      });
      if (payload) req.write(payload);
      req.end();
    });
  }
}

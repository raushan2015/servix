// Author: RAUSHAN KUMAR CHAUDHARY
import { canConsumeRemote } from '../scheduler/shared/remote-consumption.js';
import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Injectable, Logger } from '@nestjs/common';
import type { ComputeRoutingStateView } from '@servix/types';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { badRequest, conflict, notFound, problem } from '../../../core/errors/problem.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { LocalLatencyMonitor } from './local-latency-monitor.js';
import { PeerClientService } from '../../connect/shared/peer-client.service.js';

const exec = promisify(execFile);
const HAPROXY_DIR = '/run/servix-compute/haproxy';
const ALLOWED_FORWARD_HEADERS = new Set(['content-type', 'accept', 'x-request-id', 'x-correlation-id', 'user-agent']);
const MAX_INGRESS_BODY_BYTES = 2 * 1024 * 1024;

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

  // weighted_health: Nginx-style deterministic smooth weighted round-robin weighted by health, active load & latency
  const scored = healthy.map((e) => ({
    e,
    rawScore: e.weight / ((1 + e.activeConnections) * (1 + e.errorCount * 0.25) * (1 + (e.avgLatencyMs ?? 5) / 200)),
  }));
  const maxRaw = Math.max(...scored.map((x) => x.rawScore), 0.0001);
  const weights = scored.map((x) => Math.max(1, Math.min(10, Math.round((x.rawScore / maxRaw) * 10))));
  const total = weights.reduce((a, b) => a + b, 0);
  const steps = (Math.abs(rrCounter) % total) + 1;
  const cur = new Array<number>(scored.length).fill(0);
  let chosenIdx = 0;
  for (let s = 0; s < steps; s++) {
    let best = 0;
    for (let i = 0; i < scored.length; i++) {
      cur[i] = cur[i]! + weights[i]!;
      if (cur[i]! > cur[best]!) best = i;
    }
    cur[best] = cur[best]! - total;
    chosenIdx = best;
  }
  return scored[chosenIdx]!.e;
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
    private readonly latency: LocalLatencyMonitor,
  ) {}

  async syncRoutingTable(orgId: string, serviceId: string): Promise<ComputeRoutingStateView> {
    const [svc, cfg] = await Promise.all([
      this.prisma.computeRegisteredService.findFirst({
        where: { id: serviceId, organizationId: orgId },
        include: { replicas: true },
      }),
      this.prisma.computeSchedulerConfig.findUnique({
        where: { organizationId: orgId },
      }),
    ]);
    if (!svc) throw notFound('Registered compute service');

    const now = new Date();
    const allowRemote = (id: string) => cfg?.serviceLoadBalancingEnabled && cfg.serviceReplicationEnabled &&
      canConsumeRemote(cfg, id, false) && (!svc.allowedDestinations.length || svc.allowedDestinations.includes(id));
    const routingReplicas = svc.replicas.map(r => svc.enabled && (r.isLocal || allowRemote(r.installationId)) &&
      r.leaseExpiresAt && r.leaseExpiresAt > now && r.weight > 0 ? r : { ...r, weight: 0, healthStatus: 'unhealthy' });
    const healthyEndpoints = routingReplicas
      .filter((r) => r.state === 'healthy' && r.healthStatus === 'healthy')
      .map((r) => ({
        replicaId: r.id,
        installationId: r.installationId,
        weight: r.weight,
        avgLatencyMs: r.avgLatencyMs,
        isLocal: r.isLocal,
      }));
    const drainingEndpoints = svc.replicas.filter((r) => r.state === 'draining').map((r) => r.id);
    const haproxyConfigPreview = renderHaproxyBackendConfig(svc.name, routingReplicas, svc.healthCheckPath);

    let backendKind = cfg?.routingBackend === 'haproxy' ? 'haproxy_exported' : 'servix_l7_builtin';
    let haproxyConfigPath: string | null = null;
    let lastAppliedAt: Date | null = null;
    let lastApplyError: string | null = null;

    if (backendKind === 'haproxy_exported') {
      const targetPath = join(HAPROXY_DIR, `servix-${svc.id}.cfg`);
      let previousContent: string | null = null;
      try {
        previousContent = await readFile(targetPath, 'utf8').catch(() => null);
        await mkdir(HAPROXY_DIR, { recursive: true, mode: 0o750 });
        const fullCfg = `defaults\n  mode http\n  timeout connect 5s\n  timeout client 30s\n  timeout server 30s\n\n${haproxyConfigPreview}\n`;
        await writeFile(targetPath, fullCfg, { mode: 0o640 });
        await exec('haproxy', ['-c', '-f', targetPath], { timeout: 5_000 });
        haproxyConfigPath = targetPath;
        lastAppliedAt = new Date();
      } catch (err) {
        // Rollback cleanly to previous valid config if validation or binary check failed
        if (previousContent != null) {
          await writeFile(targetPath, previousContent, { mode: 0o640 }).catch(() => undefined);
        } else {
          await rm(targetPath, { force: true }).catch(() => undefined);
        }
        lastApplyError = `HAProxy validation failed (${err instanceof Error ? err.message : String(err)}); kept built-in L7 router`;
        backendKind = 'servix_l7_builtin';
      }
    }

    const payload = {
      backendKind,
      healthyEndpoints: JSON.parse(JSON.stringify(healthyEndpoints)),
      drainingEndpoints,
      haproxyConfigPreview,
      haproxyConfigPath,
      lastAppliedAt,
      lastApplyError,
    };
    const row = await this.prisma.computeRoutingState
      .upsert({
        where: { serviceId: svc.id },
        create: { organizationId: orgId, serviceId: svc.id, revision: 1, ...payload },
        update: { revision: { increment: 1 }, ...payload },
      })
      .catch(async (err) => {
        if ((err as { code?: string })?.code === 'P2002') {
          return this.prisma.computeRoutingState.update({
            where: { serviceId: svc.id },
            data: { revision: { increment: 1 }, ...payload },
          });
        }
        throw err;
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

  /** Health-aware L7 request distribution across local and remote replicas with graceful draining, safe idempotent retry, and SSRF guards. */
  async routeHttpRequest(
    orgId: string,
    serviceId: string,
    input: { path: string; method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> },
  ): Promise<{
    routedReplicaId: string;
    installationId: string;
    isLocal: boolean;
    statusCode: number;
    latencyMs: number;
    body: Record<string, unknown> | string | null;
  }> {
    if (input.body !== undefined) {
      const payloadSize = typeof input.body === 'string' ? Buffer.byteLength(input.body) : Buffer.byteLength(JSON.stringify(input.body));
      if (payloadSize > MAX_INGRESS_BODY_BYTES) {
        throw badRequest('INGRESS_BODY_TOO_LARGE', `Request body exceeds bounded ingress limit (${MAX_INGRESS_BODY_BYTES} bytes)`);
      }
    }
    const sanitizedHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(input.headers ?? {})) {
      const lower = k.toLowerCase();
      if (ALLOWED_FORWARD_HEADERS.has(lower) && typeof v === 'string' && !/[\r\n]/.test(v)) {
        sanitizedHeaders[lower] = v.slice(0, 512);
      }
    }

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

    const candidates: SelectableEndpoint[] = svc.replicas
      .filter((r) => (r.isLocal || (cfg?.serviceLoadBalancingEnabled && cfg.serviceReplicationEnabled &&
        canConsumeRemote(cfg, r.installationId, false) && (!svc.allowedDestinations.length || svc.allowedDestinations.includes(r.installationId)))) && r.leaseExpiresAt && r.leaseExpiresAt > new Date())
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

    const method = (input.method ?? 'GET').toUpperCase();
    const idempotentRetryAllowed = method === 'GET' || method === 'HEAD';
    const tried = new Set<string>();
    const cleanPath = input.path.startsWith('/') ? input.path : `/${input.path}`;

    while (true) {
      const remaining = candidates.filter((c) => !tried.has(c.replicaId));
      this.rrCounter = (this.rrCounter + 1) % 1_000_000;
      const chosen = selectReplicaEndpoint(
        remaining,
        svc.routingStrategy as 'local_preferred' | 'weighted_health' | 'lowest_latency',
        this.rrCounter,
      );
      if (!chosen) {
        throw problem(503, 'NO_HEALTHY_REPLICAS', 'No healthy local or authorized remote replicas are available');
      }
      tried.add(chosen.replicaId);

      // A drain can begin after the routing table was read.
      const claimed = await this.prisma.computeServiceReplica.updateMany({
        where: { id: chosen.replicaId, state: 'healthy', healthStatus: 'healthy', leaseExpiresAt: { gt: new Date() } },
        data: { activeConnections: { increment: 1 } },
      });
      if (!claimed.count) continue;

      const started = performance.now();
      try {
        let statusCode = 200;
        let respBody: Record<string, unknown> | string | null = null;

        if (chosen.isLocal && chosen.endpointPort) {
          const res = await this.localLoopbackRequest(
            '127.0.0.1',
            chosen.endpointPort,
            method,
            cleanPath,
            input.body,
            sanitizedHeaders,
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
            body: { path: cleanPath, method, body: input.body, headers: sanitizedHeaders },
            timeoutMs: 10_000,
          });
          statusCode = forwarded.data.statusCode;
          respBody = forwarded.data.body;
        }

        const latencyMs = Math.max(1, Math.round(performance.now() - started));
        if (chosen.isLocal) this.latency.record(serviceId, statusCode, latencyMs, svc.targetLatencyMs);
        const newAvg =
          chosen.avgLatencyMs == null ? latencyMs : Math.round((chosen.avgLatencyMs * 0.7 + latencyMs * 0.3) * 10) / 10;
        const isErr = statusCode >= 500;
        await this.prisma.computeServiceReplica.update({
          where: { id: chosen.replicaId },
          data: {
            activeConnections: { decrement: 1 },
            requestsServed: { increment: 1 },
            ...(!isErr ? { avgLatencyMs: newAvg } : {}),
            ...(isErr ? { errorCount: { increment: 1 } } : {}),
          },
        }).catch(() => {
          // The response is authoritative. An ambiguous metrics commit cannot
          // safely be replayed or charged a second connection decrement.
          Logger.warn(`Routing metrics unconfirmed for replica ${chosen.replicaId}`, 'ComputeServiceLoadBalancer');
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
        if (chosen.isLocal) this.latency.record(serviceId, 503, 0, svc.targetLatencyMs);
        await this.prisma.computeServiceReplica.update({
          where: { id: chosen.replicaId },
          data: {
            activeConnections: { decrement: 1 },
            errorCount: { increment: 1 },
          },
        }).catch(() => undefined);
        await this.prisma.computeServiceReplica.updateMany({
          where: { id: chosen.replicaId, state: 'healthy' },
          data: { healthStatus: 'unhealthy', state: 'degraded' },
        }).catch(() => undefined);
        await this.syncRoutingTable(orgId, serviceId).catch(() => undefined);
        if (idempotentRetryAllowed && tried.size < candidates.length) {
          continue;
        }
        throw err;
      }
    }
  }

  localLoopbackRequest(
    host: string,
    port: number,
    method: string,
    path: string,
    body?: unknown,
    extraHeaders?: Record<string, string>,
  ): Promise<{ statusCode: number; body: Record<string, unknown> | string | null }> {
    return new Promise((resolve, reject) => {
      const payload = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
      const req = http.request(
        {
          host,
          port,
          method,
          path,
          timeout: 5_000,
          headers: {
            ...extraHeaders,
            ...(payload
              ? { 'content-type': extraHeaders?.['content-type'] ?? 'application/json', 'content-length': Buffer.byteLength(payload) }
              : {}),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          let received = 0;
          res.once('error', reject);
          res.once('aborted', () => reject(new Error('Replica response aborted')));
          res.once('close', () => {
            if (!res.complete) reject(new Error('Incomplete replica response'));
          });
          res.on('data', (c: Buffer) => {
            received += c.length;
            if (received > 2 * 1024 ** 2) {
              res.destroy(new Error('Replica response exceeded 2 MiB'));
              return;
            }
            chunks.push(c);
          });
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

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { useServerApi } from '@/lib/use-server-api';
import { useMe } from '@/features/profile/api/queries';
import { t } from '@/lib/i18n';
import {
  useRegisterComputeService,
  useRouteServiceTest,
  useScaleComputeService,
  useUpdateComputeService,
} from '../api/actions/use-phase5-actions';
import { useComputeServices } from '../api/queries';
import { formatBytes } from '../compute-format';
import { ComputeHeader } from './compute-header';

export function ComputeServicesView() {
  const { can } = useServerApi();
  const me = useMe().data;
  const canManage = me?.permissions.includes('compute:services:manage') && can('compute:services:manage');
  const canRoute = me?.permissions.includes('compute:services:route') && can('compute:services:route');
  const servicesQ = useComputeServices();
  const regMut = useRegisterComputeService();
  const updateMut = useUpdateComputeService();
  const scaleMut = useScaleComputeService();
  const routeMut = useRouteServiceTest();

  const [name, setName] = useState('stateless-api');
  const [image, setImage] = useState('node:24-alpine');
  const [imageDigest, setImageDigest] = useState('sha256:' + '0'.repeat(64));
  const [port, setPort] = useState(8080);
  const [routeResult, setRouteResult] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const submitService = () => {
    setErr(null);
    regMut.mutate(
      {
        name,
        image,
        imageDigest,
        servicePort: port,
        healthCheckPath: '/health',
        command: [],
        arguments: [],
        secretNames: [],
        cpuMillicores: 500,
        memoryBytes: 128 * 1024 * 1024,
        minReplicas: 1,
        maxReplicas: 4,
        targetLatencyMs: 250,
        scaleOutCpuPct: 75,
        scaleOutCooldownSec: 30,
        scaleInCooldownSec: 60,
        routingStrategy: 'local_preferred',
        allowedDestinations: [],
        stateOwnership: 'shared_stateless',
      },
      { onError: (e) => setErr(e instanceof Error ? e.message : t('Failed to register service')) },
    );
  };

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Service Replication & Load Balancing')}
        subtitle={t('Explicitly opt in stateless HTTP services for isolated replication across healthy peers, health-aware L7 request distribution, graceful draining, and optional HAProxy config export.')}
      />

      {canManage && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Register Stateless Replicable Service')}</h2>
          <div className="mt-[0.7rem] grid grid-cols-1 gap-[0.65rem] sm:grid-cols-4">
            <label className="block text-[0.78rem] text-ink-2">
              {t('Service Name')}
              <input value={name} onChange={(e) => setName(e.target.value)} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Container Image')}
              <input value={image} onChange={(e) => setImage(e.target.value)} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Immutable Digest')}
              <input value={imageDigest} onChange={(e) => setImageDigest(e.target.value)} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] font-mono text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Service Port')}
              <input type="number" min={80} max={65535} value={port} onChange={(e) => setPort(Number(e.target.value))} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
          </div>
          {err && <p className="mt-[0.5rem] text-[0.8rem] text-red">{err}</p>}
          <div className="mt-[0.75rem]">
            <button type="button" onClick={submitService} disabled={regMut.isPending} className="rounded-[0.4rem] bg-brand px-[0.9rem] py-[0.42rem] text-[0.8rem] font-semibold text-white hover:bg-brand/90">
              {t('Register Stateless Service')}
            </button>
          </div>
        </div>
      )}

      {routeResult && (
        <div className="rounded-[0.45rem] border border-green/40 bg-green/10 p-[0.75rem] text-[0.8rem] text-green">
          {routeResult}
        </div>
      )}

      <div className="space-y-[0.75rem]">
        {(servicesQ.data ?? []).map((svc) => (
          <div key={svc.id} className="rounded-card border border-line bg-panel p-[1rem]">
            <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
              <div>
                <h3 className="text-[0.95rem] font-semibold text-white">
                  {svc.name} <span className="font-mono text-[0.76rem] text-brand-2">:{svc.servicePort}{svc.healthCheckPath}</span>
                </h3>
                <p className="text-[0.76rem] text-ink-2">
                  {svc.routingStrategy} ({svc.routingState?.backendKind ?? 'servix_l7_builtin'}) · {t('Healthy')}: {svc.healthyReplicaCount}/{svc.activeReplicaCount} · {t('Draining')}: {svc.drainingReplicaCount} · {t('Avg Latency')}: {svc.avgResponseLatencyMs ?? '—'} ms · {t('Requests')}: {svc.totalRoutedRequests}
                </p>
                <p className="mt-[0.15rem] font-mono text-[0.72rem] text-ink-3">
                  {t('L7 Ingress')}: /api/v1/compute/services/{svc.id}/ingress{svc.routingState?.updatedAt ? ` · rev ${svc.routingState.revision}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-[0.45rem]">
                {canManage && (
                  <>
                    <button type="button" onClick={() => scaleMut.mutate({ id: svc.id, input: { demandLatencyMs: svc.targetLatencyMs + 200, drainAction: 'drain' } })} className="rounded border border-brand/50 bg-brand/15 px-[0.65rem] py-[0.28rem] text-[0.76rem] font-semibold text-brand-2">
                      {t('Scale Out Demand')}
                    </button>
                    <button type="button" onClick={() => scaleMut.mutate({ id: svc.id, input: { desiredRemoteReplicas: 0, drainAction: 'drain' } })} className="rounded border border-amber/50 bg-amber/15 px-[0.65rem] py-[0.28rem] text-[0.76rem] text-amber">
                      {t('Drain Remote Replicas')}
                    </button>
                    <button type="button" onClick={() => updateMut.mutate({ id: svc.id, input: { enabled: !svc.enabled } })} className="rounded border border-line px-[0.65rem] py-[0.28rem] text-[0.76rem] text-ink-2">
                      {svc.enabled ? t('Disable') : t('Enable')}
                    </button>
                  </>
                )}
                {canRoute && (
                  <button
                    type="button"
                    onClick={() =>
                      routeMut.mutate(
                        { id: svc.id, path: svc.healthCheckPath },
                        {
                          onSuccess: (r) =>
                            setRouteResult(`Routed HTTP 200->${r.statusCode} to replica ${r.routedReplicaId.slice(0, 8)} (${r.isLocal ? 'local' : r.installationId}) in ${r.latencyMs}ms`),
                        },
                      )
                    }
                    className="rounded border border-line-strong bg-field px-[0.65rem] py-[0.28rem] text-[0.76rem] text-white"
                  >
                    {t('Test Route')}
                  </button>
                )}
              </div>
            </div>

            {(svc.replicas?.length ?? 0) > 0 && (
              <div className="mt-[0.65rem] overflow-x-auto">
                <table className="w-full text-left text-[0.78rem]">
                  <thead>
                    <tr className="border-b border-line text-ink-3">
                      <th className="py-[0.35rem] pr-[0.5rem]">{t('Server')}</th>
                      <th className="py-[0.35rem] pr-[0.5rem]">{t('State')}</th>
                      <th className="py-[0.35rem] pr-[0.5rem]">{t('Health')}</th>
                      <th className="py-[0.35rem] pr-[0.5rem]">{t('Endpoint')}</th>
                      <th className="py-[0.35rem] pr-[0.5rem]">{t('Weight / Conns')}</th>
                      <th className="py-[0.35rem]">{t('Served / Errors')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {svc.replicas!.map((r) => (
                      <tr key={r.id} className="border-b border-line/50">
                        <td className="py-[0.35rem] pr-[0.5rem] text-white">{r.serverName ?? r.installationId} {r.isLocal ? '(local)' : '(remote)'}</td>
                        <td className="py-[0.35rem] pr-[0.5rem] font-mono text-[0.72rem] text-brand-2">{r.state}</td>
                        <td className="py-[0.35rem] pr-[0.5rem] text-ink-2">{r.healthStatus}</td>
                        <td className="py-[0.35rem] pr-[0.5rem] font-mono text-[0.72rem] text-ink-2">{r.endpointHost}:{r.endpointPort ?? '—'}</td>
                        <td className="py-[0.35rem] pr-[0.5rem] text-ink-2">w={r.weight} · {r.activeConnections} active</td>
                        <td className="py-[0.35rem] text-ink-2">{r.requestsServed} / {r.errorCount} ({formatBytes(svc.memoryBytes)})</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {svc.routingState?.haproxyConfigPreview && (
              <pre className="mt-[0.6rem] overflow-x-auto rounded border border-line bg-[#051020] p-[0.6rem] text-[0.72rem] text-ink-3">
                {svc.routingState.haproxyConfigPreview}
              </pre>
            )}
          </div>
        ))}
        {!(servicesQ.data?.length) && (
          <div className="rounded-card border border-line bg-panel p-[1rem] text-center text-[0.82rem] text-ink-3">
            {t('No replicable services registered yet.')}
          </div>
        )}
      </div>
    </section>
  );
}

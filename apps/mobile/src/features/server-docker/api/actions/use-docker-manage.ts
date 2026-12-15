// Author: RAUSHAN KUMAR CHAUDHARY
import type { ExecResult, PruneKind, PruneResult } from '@servix/types';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

export interface CreateContainerPayload {
  name: string;
  image: string;
  ports?: string[];
  volumes?: string[];
  env?: string[];
  restart?: 'no' | 'always' | 'unless-stopped' | 'on-failure';
  network?: string;
  command?: string;
  memoryMb?: number;
  cpus?: number;
  webUi?: string;
  gpu?: 'dri' | 'nvidia';
  nvidiaIds?: string[];
  devices?: string[];
  privileged?: boolean;
  capAdd?: string[];
  hostname?: string;
  user?: string;
  workdir?: string;
  shmMb?: number;
  extraHosts?: string[];
  labels?: string[];
}

export function useCreateContainer(serverId: string) {
  return useMobileScopedMutation<CreateContainerPayload, { id: string }>(
    serverId,
    (ctx, body) => {
      const payload: CreateContainerPayload = {
        name: body.name.trim(),
        image: body.image.trim(),
        ports: body.ports ?? [],
        volumes: body.volumes ?? [],
        env: body.env ?? [],
        restart: body.restart ?? 'unless-stopped',
      };
      if (body.network && body.network.trim() && body.network.trim() !== 'bridge') {
        payload.network = body.network.trim();
      }
      if (body.command && body.command.trim()) payload.command = body.command.trim();
      if (typeof body.memoryMb === 'number' && Number.isFinite(body.memoryMb)) payload.memoryMb = body.memoryMb;
      if (typeof body.cpus === 'number' && Number.isFinite(body.cpus)) payload.cpus = body.cpus;
      if (body.webUi && body.webUi.trim()) payload.webUi = body.webUi.trim();
      if (body.gpu) payload.gpu = body.gpu;
      if (body.nvidiaIds && body.nvidiaIds.length > 0) payload.nvidiaIds = body.nvidiaIds;
      if (body.devices && body.devices.length > 0) payload.devices = body.devices;
      if (body.privileged) payload.privileged = true;
      if (body.capAdd && body.capAdd.length > 0) payload.capAdd = body.capAdd;
      if (body.hostname && body.hostname.trim()) payload.hostname = body.hostname.trim();
      if (body.user && body.user.trim()) payload.user = body.user.trim();
      if (body.workdir && body.workdir.trim()) payload.workdir = body.workdir.trim();
      if (typeof body.shmMb === 'number' && Number.isFinite(body.shmMb)) payload.shmMb = body.shmMb;
      if (body.extraHosts && body.extraHosts.length > 0) payload.extraHosts = body.extraHosts;
      if (body.labels && body.labels.length > 0) payload.labels = body.labels;

      return peerAwareServerApi<{ id: string }>(ctx.serverId, ctx.peerId, '/server/docker/containers', {
        method: 'POST',
        body: JSON.stringify(payload),
        requiresStepUp: true,
        targetResource: payload.name,
      });
    },
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useUpdateContainer(serverId: string) {
  return useMobileScopedMutation<
    {
      id: string;
      name?: string;
      restart?: 'no' | 'always' | 'unless-stopped' | 'on-failure';
      memoryMb?: number | null;
      cpus?: number | null;
    },
    unknown
  >(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/docker/containers/update', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.name || body.id,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useExecInContainer(serverId: string) {
  return useMobileScopedMutation<{ id: string; command: string }, ExecResult>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi<ExecResult>(ctx.serverId, ctx.peerId, '/server/docker/containers/exec', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: body.id,
      }),
    () => undefined,
  );
}

export function usePullImage(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, image) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/docker/images/pull', {
        method: 'POST',
        body: JSON.stringify({ image }),
        targetResource: image,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useRemoveImage(serverId: string) {
  return useMobileScopedMutation<{ id: string; force?: boolean }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/docker/images/remove', {
        method: 'POST',
        body: JSON.stringify({ id: body.id, force: body.force ?? false }),
        requiresStepUp: true,
        targetResource: body.id,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useCreateVolume(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, name) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/docker/volumes', {
        method: 'POST',
        body: JSON.stringify({ name }),
        targetResource: name,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useRemoveVolume(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, name) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/docker/volumes/remove', {
        method: 'POST',
        body: JSON.stringify({ name }),
        requiresStepUp: true,
        targetResource: name,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useCreateNetwork(serverId: string) {
  return useMobileScopedMutation<{ name: string; driver?: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/docker/networks', {
        method: 'POST',
        body: JSON.stringify({ name: body.name, driver: body.driver ?? 'bridge' }),
        targetResource: body.name,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useRemoveNetwork(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, name) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/docker/networks/remove', {
        method: 'POST',
        body: JSON.stringify({ name }),
        requiresStepUp: true,
        targetResource: name,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useDockerPrune(serverId: string) {
  return useMobileScopedMutation<PruneKind, PruneResult>(
    serverId,
    (ctx, kind) =>
      peerAwareServerApi<PruneResult>(ctx.serverId, ctx.peerId, '/server/docker/prune', {
        method: 'POST',
        body: JSON.stringify({ kind }),
        requiresStepUp: true,
        targetResource: kind,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

export function useRestartDockerEngine(serverId: string) {
  return useMobileScopedMutation<void, unknown>(
    serverId,
    (ctx) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/docker/engine/restart', {
        method: 'POST',
        body: JSON.stringify({}),
        requiresStepUp: true,
        targetResource: 'docker-engine',
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}

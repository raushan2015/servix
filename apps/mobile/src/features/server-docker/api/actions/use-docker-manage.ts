import type { ExecResult, PruneKind, PruneResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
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
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateContainerPayload) => {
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

      return withStepUp(serverId, () =>
        serverApi<{ id: string }>(serverId, '/server/docker/containers', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      );
    },
    onSuccess: async () => {
      await invalidateDocker(qc, serverId);
    },
  });
}

export function useUpdateContainer(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      id: string;
      name?: string;
      restart?: 'no' | 'always' | 'unless-stopped' | 'on-failure';
      memoryMb?: number | null;
      cpus?: number | null;
    }) =>
      serverApi(serverId, '/server/docker/containers/update', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

export function useExecInContainer(serverId: string) {
  return useMutation({
    mutationFn: (body: { id: string; command: string }) =>
      withStepUp(serverId, () =>
        serverApi<ExecResult>(serverId, '/server/docker/containers/exec', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
  });
}

export function usePullImage(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (image: string) =>
      serverApi(serverId, '/server/docker/images/pull', {
        method: 'POST',
        body: JSON.stringify({ image }),
      }),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

export function useRemoveImage(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { id: string; force?: boolean }) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/docker/images/remove', {
          method: 'POST',
          body: JSON.stringify({ id: body.id, force: body.force ?? false }),
        }),
      ),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

export function useCreateVolume(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      serverApi(serverId, '/server/docker/volumes', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

export function useRemoveVolume(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/docker/volumes/remove', {
          method: 'POST',
          body: JSON.stringify({ name }),
        }),
      ),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

export function useCreateNetwork(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; driver?: string }) =>
      serverApi(serverId, '/server/docker/networks', {
        method: 'POST',
        body: JSON.stringify({ name: body.name, driver: body.driver ?? 'bridge' }),
      }),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

export function useRemoveNetwork(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/docker/networks/remove', {
          method: 'POST',
          body: JSON.stringify({ name }),
        }),
      ),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

export function useDockerPrune(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (kind: PruneKind) =>
      withStepUp(serverId, () =>
        serverApi<PruneResult>(serverId, '/server/docker/prune', {
          method: 'POST',
          body: JSON.stringify({ kind }),
        }),
      ),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

export function useRestartDockerEngine(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/docker/engine/restart', {
          method: 'POST',
          body: JSON.stringify({}),
        }),
      ),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}

import type { BenchmarkResult, StorageFsType } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

export function useRescanStorage(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      serverApi(serverId, '/server/storage/rescan', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).storage.all });
    },
  });
}

export function useMountPartition(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { device: string; mountPoint: string }) =>
      serverApi(serverId, '/server/storage/mount', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).storage.all });
    },
  });
}

export function useUnmountPartition(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (device: string) =>
      serverApi(serverId, '/server/storage/unmount', {
        method: 'POST',
        body: JSON.stringify({ device }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).storage.all });
    },
  });
}

export function useCreatePartition(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      disk: string;
      sizeMb?: number;
      fsType?: StorageFsType;
      label?: string;
    }) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/storage/partitions', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).storage.all });
    },
  });
}

export function useDeletePartition(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (device: string) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/storage/partitions/delete', {
          method: 'POST',
          body: JSON.stringify({ device }),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).storage.all });
    },
  });
}

export function useFormatStorage(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { device: string; fsType: StorageFsType; label?: string }) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/storage/format', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).storage.all });
    },
  });
}

export function useWipeDrive(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (disk: string) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/storage/wipe', {
          method: 'POST',
          body: JSON.stringify({ disk }),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).storage.all });
    },
  });
}

export function useCheckFilesystem(serverId: string) {
  return useMutation({
    mutationFn: (device: string) =>
      serverApi<{ ok: boolean; output: string }>(serverId, '/server/storage/check', {
        method: 'POST',
        body: JSON.stringify({ device }),
      }),
  });
}

export function useBenchmarkDrive(serverId: string) {
  return useMutation({
    mutationFn: (disk: string) =>
      serverApi<BenchmarkResult>(serverId, '/server/storage/benchmark', {
        method: 'POST',
        body: JSON.stringify({ disk }),
      }),
  });
}

export function useSmartSelfTest(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { disk: string; kind: 'short' | 'long' }) =>
      serverApi(serverId, '/server/storage/smart-test', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: (_, vars) => {
      const name = vars.disk.replace(/^\/dev\//, '');
      void qc.invalidateQueries({ queryKey: qk(serverId).storage.drive(name) });
    },
  });
}

// Author: RAUSHAN KUMAR CHAUDHARY
import type { BenchmarkResult, StorageFsType } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';

export function useRescanStorage(serverId: string) {
  return useMobileScopedMutation<void, unknown>(
    serverId,
    (ctx) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/storage/rescan', {
        method: 'POST',
        body: JSON.stringify({}),
        remoteActionLabel: 'Rescan storage devices',
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).storage.all }),
  );
}

export function useMountPartition(serverId: string) {
  return useMobileScopedMutation<{ device: string; mountPoint: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/storage/mount', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: `${body.device} → ${body.mountPoint}`,
        remoteActionLabel: `Mount ${body.device} at ${body.mountPoint}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).storage.all }),
  );
}

export function useUnmountPartition(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, device) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/storage/unmount', {
        method: 'POST',
        body: JSON.stringify({ device }),
        targetResource: device,
        remoteActionLabel: `Unmount ${device}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).storage.all }),
  );
}

export function useCreatePartition(serverId: string) {
  return useMobileScopedMutation<
    { disk: string; sizeMb?: number; fsType?: StorageFsType; label?: string },
    unknown
  >(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/storage/partitions', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: body.disk,
        remoteActionLabel: `Create partition on ${body.disk}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).storage.all }),
  );
}

export function useDeletePartition(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, device) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/storage/partitions/delete', {
        method: 'POST',
        body: JSON.stringify({ device }),
        requiresStepUp: true,
        targetResource: device,
        remoteActionLabel: `Delete partition ${device}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).storage.all }),
  );
}

export function useFormatStorage(serverId: string) {
  return useMobileScopedMutation<
    { device: string; fsType: StorageFsType; label?: string },
    unknown
  >(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/storage/format', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: body.device,
        remoteActionLabel: `Format ${body.device} as ${body.fsType}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).storage.all }),
  );
}

export function useWipeDrive(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, disk) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/storage/wipe', {
        method: 'POST',
        body: JSON.stringify({ disk }),
        requiresStepUp: true,
        targetResource: disk,
        remoteActionLabel: `Wipe partition table on ${disk}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).storage.all }),
  );
}

export function useCheckFilesystem(serverId: string) {
  return useMobileScopedMutation<string, { ok: boolean; output: string }>(
    serverId,
    (ctx, device) =>
      peerAwareServerApi<{ ok: boolean; output: string }>(
        ctx.serverId,
        ctx.peerId,
        '/server/storage/check',
        {
          method: 'POST',
          body: JSON.stringify({ device }),
          targetResource: device,
          remoteActionLabel: `Check filesystem on ${device}`,
        },
      ),
    () => undefined,
  );
}

export function useBenchmarkDrive(serverId: string) {
  return useMobileScopedMutation<string, BenchmarkResult>(
    serverId,
    (ctx, disk) =>
      peerAwareServerApi<BenchmarkResult>(ctx.serverId, ctx.peerId, '/server/storage/benchmark', {
        method: 'POST',
        body: JSON.stringify({ disk }),
        targetResource: disk,
        remoteActionLabel: `Benchmark drive ${disk}`,
      }),
    () => undefined,
  );
}

export function useSmartSelfTest(serverId: string) {
  return useMobileScopedMutation<{ disk: string; kind: 'short' | 'long' }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/storage/smart-test', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.disk,
        remoteActionLabel: `Run ${body.kind} SMART test on ${body.disk}`,
      }),
    (qc, ctx, _res, vars) => {
      const name = vars.disk.replace(/^\/dev\//, '');
      return qc.invalidateQueries({ queryKey: qk(ctx.scopeId).storage.drive(name) });
    },
  );
}

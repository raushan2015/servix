// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmOsFamily, VmTask } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';

export type VmActionType =
  | 'start'
  | 'shutdown'
  | 'reboot'
  | 'suspend'
  | 'resume'
  | 'autostart-on'
  | 'autostart-off';

export function useVmAction(serverId: string) {
  return useMobileScopedMutation<{ name: string; action: VmActionType }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/action', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.name,
        remoteActionLabel: `${body.action} VM ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useForceOffVm(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, name) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/force-off', {
        method: 'POST',
        body: JSON.stringify({ name }),
        requiresStepUp: true,
        targetResource: name,
        remoteActionLabel: `Force power off VM ${name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export interface CreateVmPayload {
  name: string;
  description?: string;
  osFamily?: VmOsFamily;
  vcpus: number;
  memoryMb: number;
  diskGb: number;
  pool?: string;
  iso?: string;
  network?: string;
  firmware?: 'bios' | 'uefi' | 'uefi-tpm';
  autostart?: boolean;
}

export function useCreateVm(serverId: string) {
  return useMobileScopedMutation<CreateVmPayload, VmTask>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi<VmTask>(ctx.serverId, ctx.peerId, '/server/vms', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: body.name,
        remoteActionLabel: `Create VM ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useDeleteVm(serverId: string) {
  return useMobileScopedMutation<{ name: string; removeStorage?: boolean }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/delete', {
        method: 'POST',
        body: JSON.stringify({
          name: body.name,
          removeStorage: body.removeStorage ?? true,
        }),
        requiresStepUp: true,
        targetResource: body.name,
        remoteActionLabel: `Delete VM ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useCloneVm(serverId: string) {
  return useMobileScopedMutation<{ name: string; newName: string }, VmTask>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi<VmTask>(ctx.serverId, ctx.peerId, '/server/vms/clone', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.name,
        remoteActionLabel: `Clone VM ${body.name} to ${body.newName}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useCreateVmSnapshot(serverId: string) {
  return useMobileScopedMutation<{ name: string; snapshot: string; description?: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/snapshots', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.name,
        remoteActionLabel: `Create snapshot ${body.snapshot} for VM ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useRevertVmSnapshot(serverId: string) {
  return useMobileScopedMutation<{ name: string; snapshot: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/snapshots/revert', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: `${body.name}@${body.snapshot}`,
        remoteActionLabel: `Revert VM ${body.name} to snapshot ${body.snapshot}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useDeleteVmSnapshot(serverId: string) {
  return useMobileScopedMutation<{ name: string; snapshot: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/snapshots/delete', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: `${body.name}@${body.snapshot}`,
        remoteActionLabel: `Delete snapshot ${body.snapshot} of VM ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useAddVmDisk(serverId: string) {
  return useMobileScopedMutation<{ name: string; sizeGb: number; pool?: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/disks', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.name,
        remoteActionLabel: `Add disk to VM ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useResizeVmDisk(serverId: string) {
  return useMobileScopedMutation<{ name: string; target: string; sizeGb: number }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/disks/resize', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: `${body.name}:${body.target}`,
        remoteActionLabel: `Resize disk ${body.target} on VM ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

export function useAddVmNic(serverId: string) {
  return useMobileScopedMutation<
    { name: string; kind: 'network' | 'bridge'; source: string },
    unknown
  >(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/vms/nics', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.name,
        remoteActionLabel: `Add network card to VM ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).vms.all }),
  );
}

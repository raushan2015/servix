import type { VmOsFamily, VmTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

export type VmActionType =
  | 'start'
  | 'shutdown'
  | 'reboot'
  | 'suspend'
  | 'resume'
  | 'autostart-on'
  | 'autostart-off';

export function useVmAction(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; action: VmActionType }) =>
      serverApi(serverId, '/server/vms/action', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useForceOffVm(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/vms/force-off', {
          method: 'POST',
          body: JSON.stringify({ name }),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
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
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateVmPayload) =>
      withStepUp(serverId, () =>
        serverApi<VmTask>(serverId, '/server/vms', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useDeleteVm(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; removeStorage?: boolean }) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/vms/delete', {
          method: 'POST',
          body: JSON.stringify({
            name: body.name,
            removeStorage: body.removeStorage ?? true,
          }),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useCloneVm(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; newName: string }) =>
      serverApi<VmTask>(serverId, '/server/vms/clone', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useCreateVmSnapshot(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; snapshot: string; description?: string }) =>
      serverApi(serverId, '/server/vms/snapshots', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useRevertVmSnapshot(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; snapshot: string }) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/vms/snapshots/revert', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useDeleteVmSnapshot(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; snapshot: string }) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/vms/snapshots/delete', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useAddVmDisk(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; sizeGb: number; pool?: string }) =>
      serverApi(serverId, '/server/vms/disks', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useResizeVmDisk(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; target: string; sizeGb: number }) =>
      serverApi(serverId, '/server/vms/disks/resize', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

export function useAddVmNic(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      name: string;
      kind: 'network' | 'bridge';
      source: string;
    }) =>
      serverApi(serverId, '/server/vms/nics', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).vms.all });
    },
  });
}

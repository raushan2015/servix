import type { ExecResult, FileShareLink } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

export function useMakeFolder(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) =>
      serverApi(serverId, '/server/files/mkdir', {
        method: 'POST',
        body: JSON.stringify({ path }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).files.all });
    },
  });
}

export function useCreateFile(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) =>
      serverApi(serverId, '/server/files/create', {
        method: 'POST',
        body: JSON.stringify({ path }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).files.all });
    },
  });
}

export function useWriteFile(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { path: string; content: string }) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/files/write', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: qk(serverId).files.all });
      void qc.invalidateQueries({ queryKey: qk(serverId).files.read(vars.path) });
    },
  });
}

export function useRenameEntry(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { path: string; name: string }) =>
      serverApi(serverId, '/server/files/rename', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).files.all });
    },
  });
}

export function useMoveEntry(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { path: string; to: string }) =>
      serverApi(serverId, '/server/files/move', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk(serverId).files.all });
      await qc.refetchQueries({ queryKey: qk(serverId).files.all, type: 'active' });
    },
  });
}

export function useCopyEntry(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { path: string; to: string }) =>
      serverApi(serverId, '/server/files/copy', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk(serverId).files.all });
      await qc.refetchQueries({ queryKey: qk(serverId).files.all, type: 'active' });
    },
  });
}

export function useDeleteEntry(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/files/delete', {
          method: 'POST',
          body: JSON.stringify({ path }),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).files.all });
    },
  });
}

export function useShareFile(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { path: string; hours?: number | null }) =>
      withStepUp(serverId, () =>
        serverApi<{ id: string; url: string; expiresAt: string | null }>(
          serverId,
          '/server/files/share',
          {
            method: 'POST',
            body: JSON.stringify({ path: body.path, hours: body.hours ?? 24 }),
          },
        ),
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk(serverId).files.shares });
    },
  });
}

export function useRevokeFileShare(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi(serverId, '/server/files/shares/revoke', {
        method: 'POST',
        body: JSON.stringify({ id }),
      }),
    onSuccess: async (_res, revokedId) => {
      qc.setQueryData<FileShareLink[]>(qk(serverId).files.shares, (prev) =>
        Array.isArray(prev) ? prev.filter((item) => item.id !== revokedId) : prev,
      );
      await qc.invalidateQueries({ queryKey: qk(serverId).files.shares });
    },
  });
}

export function useUploadFile(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      dir: string;
      name: string;
      data: Blob | ArrayBuffer | Uint8Array | string;
      overwrite?: boolean;
    }) =>
      withStepUp(serverId, () => {
        const params = new URLSearchParams({
          dir: body.dir,
          name: body.name,
          overwrite: body.overwrite ? '1' : '0',
        });
        return serverApi<{ path?: string; size?: number }>(
          serverId,
          `/server/files/upload?${params.toString()}`,
          {
            method: 'PUT',
            headers: { 'content-type': 'application/octet-stream' },
            body: body.data as BodyInit,
          },
        );
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).files.all });
    },
  });
}

export function useExecFileCommand(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { command: string; cwd: string }) =>
      withStepUp(serverId, async () => {
        try {
          return await serverApi<ExecResult>(serverId, '/server/files/exec', {
            method: 'POST',
            body: JSON.stringify(body),
          });
        } catch {
          const safeTarget = `'${(body.cwd || '/').replace(/'/g, "'\\''")}'`;
          return serverApi<ExecResult>(serverId, '/server/files/exec', {
            method: 'POST',
            body: JSON.stringify({
              cwd: '/home',
              command: `cd ${safeTarget} && ${body.command}`,
            }),
          });
        }
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).files.all });
    },
  });
}

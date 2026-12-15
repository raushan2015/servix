// Author: RAUSHAN KUMAR CHAUDHARY
import type { ExecResult, FileShareLink } from '@servix/types';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';

export function useMakeFolder(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, path) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/files/mkdir', {
        method: 'POST',
        body: JSON.stringify({ path }),
        targetResource: path,
        remoteActionLabel: `Create folder ${path}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all }),
  );
}

export function useCreateFile(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, path) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/files/create', {
        method: 'POST',
        body: JSON.stringify({ path }),
        targetResource: path,
        remoteActionLabel: `Create file ${path}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all }),
  );
}

export function useWriteFile(serverId: string) {
  return useMobileScopedMutation<{ path: string; content: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/files/write', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: body.path,
        remoteActionLabel: `Save file ${body.path}`,
      }),
    (qc, ctx, _data, vars) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all }),
        qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.read(vars.path) }),
      ]),
  );
}

export function useRenameEntry(serverId: string) {
  return useMobileScopedMutation<{ path: string; name: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/files/rename', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.path,
        remoteActionLabel: `Rename ${body.path} to ${body.name}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all }),
  );
}

export function useMoveEntry(serverId: string) {
  return useMobileScopedMutation<{ path: string; to: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/files/move', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: `${body.path} → ${body.to}`,
        remoteActionLabel: `Move ${body.path} to ${body.to}`,
      }),
    async (qc, ctx) => {
      await qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all });
      await qc.refetchQueries({ queryKey: qk(ctx.scopeId).files.all, type: 'active' });
    },
  );
}

export function useCopyEntry(serverId: string) {
  return useMobileScopedMutation<{ path: string; to: string }, unknown>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/files/copy', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: `${body.path} → ${body.to}`,
        remoteActionLabel: `Copy ${body.path} to ${body.to}`,
      }),
    async (qc, ctx) => {
      await qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all });
      await qc.refetchQueries({ queryKey: qk(ctx.scopeId).files.all, type: 'active' });
    },
  );
}

export function useDeleteEntry(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, path) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/files/delete', {
        method: 'POST',
        body: JSON.stringify({ path }),
        requiresStepUp: true,
        targetResource: path,
        remoteActionLabel: `Delete ${path}`,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all }),
  );
}

export function useShareFile(serverId: string) {
  return useMobileScopedMutation<
    { path: string; hours?: number | null },
    { id: string; url: string; expiresAt: string | null }
  >(
    serverId,
    (ctx, body) =>
      peerAwareServerApi<{ id: string; url: string; expiresAt: string | null }>(
        ctx.serverId,
        ctx.peerId,
        '/server/files/share',
        {
          method: 'POST',
          body: JSON.stringify({ path: body.path, hours: body.hours ?? 24 }),
          requiresStepUp: true,
          targetResource: body.path,
          remoteActionLabel: `Create share link for ${body.path}`,
        },
      ),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.shares }),
  );
}

export function useRevokeFileShare(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, id) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/files/shares/revoke', {
        method: 'POST',
        body: JSON.stringify({ id }),
        targetResource: id,
        remoteActionLabel: `Revoke share link ${id}`,
      }),
    async (qc, ctx, _res, revokedId) => {
      qc.setQueryData<FileShareLink[]>(qk(ctx.scopeId).files.shares, (prev) =>
        Array.isArray(prev) ? prev.filter((item) => item.id !== revokedId) : prev,
      );
      await qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.shares });
    },
  );
}

export function useUploadFile(serverId: string) {
  return useMobileScopedMutation<
    {
      dir: string;
      name: string;
      data: Blob | ArrayBuffer | Uint8Array | string;
      overwrite?: boolean;
    },
    { path?: string; size?: number }
  >(
    serverId,
    (ctx, body) => {
      const params = new URLSearchParams({
        dir: body.dir,
        name: body.name,
        overwrite: body.overwrite ? '1' : '0',
      });
      const uploadPath = ctx.peerId
        ? `/connect/peers/${encodeURIComponent(ctx.peerId)}/files/upload?${params.toString()}`
        : `/server/files/upload?${params.toString()}`;
      return serverApi<{ path?: string; size?: number }>(ctx.serverId, uploadPath, {
        method: 'PUT',
        headers: { 'content-type': 'application/octet-stream' },
        body: body.data as BodyInit,
      });
    },
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all }),
  );
}

export function useExecFileCommand(serverId: string) {
  return useMobileScopedMutation<{ command: string; cwd: string }, ExecResult>(
    serverId,
    async (ctx, body) => {
      try {
        return await peerAwareServerApi<ExecResult>(ctx.serverId, ctx.peerId, '/server/files/exec', {
          method: 'POST',
          body: JSON.stringify(body),
          requiresStepUp: true,
          targetResource: body.cwd,
          remoteActionLabel: `Run command in ${body.cwd}`,
        });
      } catch {
        const safeTarget = `'${(body.cwd || '/').replace(/'/g, "'\\''")}'`;
        return peerAwareServerApi<ExecResult>(ctx.serverId, ctx.peerId, '/server/files/exec', {
          method: 'POST',
          body: JSON.stringify({
            cwd: '/home',
            command: `cd ${safeTarget} && ${body.command}`,
          }),
          requiresStepUp: true,
          targetResource: body.cwd,
          remoteActionLabel: `Run command in ${body.cwd}`,
        });
      }
    },
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).files.all }),
  );
}

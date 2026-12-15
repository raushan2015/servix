// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FileEntry } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { ApiError } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateFiles } from '../invalidate';

async function put(serverId: string, dir: string, file: File, overwrite: boolean): Promise<FileEntry> {
  const qs = `dir=${encodeURIComponent(dir)}&name=${encodeURIComponent(file.name)}&overwrite=${overwrite ? 1 : 0}`;
  const endpoint =
    serverId !== 'local'
      ? `/api/v1/connect/peers/${encodeURIComponent(serverId)}/files/upload?${qs}`
      : `/api/v1/server/files/upload?${qs}`;
  const res = await fetch(endpoint, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'content-type': 'application/octet-stream' },
    body: file,
  });
  const body = (await res.json().catch(() => ({}))) as { detail?: string; code?: string } & FileEntry;
  if (!res.ok) throw new ApiError(res.status, body.detail ?? res.statusText, body.code);
  return body;
}

/**
 * Upload files into a folder (streamed). An existing name is only replaced
 * after the user agrees (and confirms their password).
 */
export function useUploadFiles() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  return useMutation({
    mutationFn: async ({ dir, files, confirmReplace }: { dir: string; files: File[]; confirmReplace: (name: string) => boolean }) => {
      const targetId = activeIdRef.current;
      const done: FileEntry[] = [];
      for (const file of files) {
        try {
          done.push(await put(targetId, dir, file, false));
        } catch (e) {
          if (!(e instanceof ApiError && e.code === 'FILE_EXISTS') || !confirmReplace(file.name)) throw e;
          done.push(await withStepUp(() => put(targetId, dir, file, true)));
        }
      }
      return { targetId, done };
    },
    onSettled: (data) => {
      if (data) return invalidateFiles(qc, data.targetId);
      return invalidateFiles(qc, activeIdRef.current);
    },
  });
}

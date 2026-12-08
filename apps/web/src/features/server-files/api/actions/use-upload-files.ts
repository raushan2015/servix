'use client';

import type { FileEntry } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateFiles } from '../invalidate';

async function put(dir: string, file: File, overwrite: boolean): Promise<FileEntry> {
  const res = await fetch(`/api/v1/server/files/upload?dir=${encodeURIComponent(dir)}&name=${encodeURIComponent(file.name)}&overwrite=${overwrite ? 1 : 0}`, {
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
  return useMutation({
    mutationFn: async ({ dir, files, confirmReplace }: { dir: string; files: File[]; confirmReplace: (name: string) => boolean }) => {
      const done: FileEntry[] = [];
      for (const file of files) {
        try {
          done.push(await put(dir, file, false));
        } catch (e) {
          if (!(e instanceof ApiError && e.code === 'FILE_EXISTS') || !confirmReplace(file.name)) throw e;
          done.push(await withStepUp(() => put(dir, file, true)));
        }
      }
      return done;
    },
    onSettled: () => invalidateFiles(qc),
  });
}

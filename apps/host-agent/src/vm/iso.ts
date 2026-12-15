// Author: RAUSHAN KUMAR CHAUDHARY
import { createWriteStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { VmTask } from '@servix/types';
import { env } from '../env.js';
import { AgentError } from '../http.js';
import { runningTask, startTask } from './tasks.js';
import { resolveIsoUrl, template } from './templates.js';
import { virsh, vmName } from './virsh.js';

/**
 * Download an ISO into a storage pool: stream to the agent's state volume,
 * then `vol-upload` it into the pool (libvirt owns the pool's folder).
 */
export function downloadIso(input: { url?: unknown; template?: unknown; pool: unknown }): VmTask {
  const pool = vmName(input.pool);
  const t = typeof input.template === 'string' ? template(input.template) : undefined;
  if (input.template && !t) throw new AgentError(400, 'INVALID_INPUT', 'Unknown template');
  if (t && !t.isoUrl)
    throw new AgentError(
      400,
      'NO_PUBLIC_ISO',
      `${t.name} has no public ISO — download it from the vendor and put it in a storage location`,
    );
  const direct = typeof input.url === 'string' ? input.url.trim() : '';
  if (!t && !/^https:\/\/[^\s]+\.iso(\?[^\s]*)?$/i.test(direct))
    throw new AgentError(400, 'INVALID_INPUT', 'Give an https:// link to an .iso file');
  const title = `Download ${t?.name ?? direct.split('/').pop()?.split('?')[0]} ISO`;
  if (runningTask(title))
    throw new AgentError(409, 'IN_PROGRESS', 'That ISO is already downloading');

  return startTask('iso-download', title, async (update) => `${(await fetchIso(t ? await resolveIsoUrl(t) : direct, pool, update)).file} saved to ${pool}`);
}

/** Fetches an ISO into a storage pool and says where it is. `update` is given the share done (0–95) and a line of text. */
export async function fetchIso(url: string | null, pool: string, update: (progress: number | null, message?: string) => void): Promise<{ file: string; path: string }> {
  {
    if (!url) throw new Error('Could not find the current ISO on the download page');
    const file = decodeURIComponent(new URL(url).pathname.split('/').pop()!).replace(
      /[^\w.-]/g,
      '_',
    );
    const dir = join(env.stateDir, 'iso-downloads');
    await mkdir(dir, { recursive: true });
    const tmp = join(dir, file);
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`Download failed (HTTP ${res.status})`);
      const total = Number(res.headers.get('content-length')) || 0;
      let got = 0;
      const meter = new Transform({
        transform(chunk: Buffer, _e, cb) {
          got += chunk.length;
          update(
            total ? Math.min(95, Math.round((got / total) * 95)) : null,
            `${(got / 1024 ** 3).toFixed(2)} GB downloaded`,
          );
          cb(null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(res.body as never), meter, createWriteStream(tmp));
      const size = (await stat(tmp)).size;
      update(96, 'Copying into the storage location');
      await virsh(['vol-delete', file, '--pool', pool]).catch(() => undefined);
      await virsh(['vol-create-as', pool, file, String(size), '--format', 'raw']);
      await virsh(['vol-upload', file, tmp, '--pool', pool], 60 * 60_000);
      return { file, path: (await virsh(['vol-path', file, '--pool', pool])).trim() };
    } finally {
      await rm(tmp, { force: true });
    }
  }
}

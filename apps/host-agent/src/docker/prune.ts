// Author: RAUSHAN KUMAR CHAUDHARY
import type { PruneKind, PruneResult } from '@servix/types';
import { bad } from '../http.js';
import { engineJson } from './engine.js';

interface Pruned {
  ContainersDeleted?: string[] | null;
  ImagesDeleted?: { Deleted?: string; Untagged?: string }[] | null;
  VolumesDeleted?: string[] | null;
  NetworksDeleted?: string[] | null;
  CachesDeleted?: string[] | null;
  SpaceReclaimed?: number;
}

/** One entry per image, not per layer: its tags when it had any, else the image itself. */
function imagesRemoved(list: { Deleted?: string; Untagged?: string }[]): string[] {
  const tags = list.filter((i) => i.Untagged && !i.Untagged.includes('@sha256:')).map((i) => i.Untagged!);
  return tags.length ? tags : list.filter((i) => i.Deleted).map((i) => i.Deleted!);
}

const PATHS: Record<PruneKind, string> = {
  containers: '/containers/prune',
  images: '/images/prune',
  volumes: '/volumes/prune',
  networks: '/networks/prune',
  cache: '/build/prune',
};
/** What "unused" means for each kind: every image without a container (not only untagged layers), named volumes too. */
const FILTERS: Partial<Record<PruneKind, Record<string, string[]>>> = { images: { dangling: ['false'] }, volumes: { all: ['true'] } };

/**
 * Delete what nothing uses: stopped containers, images without a container,
 * volumes no container mounts, networks without containers, the build cache.
 * `label` narrows it to things carrying that label.
 */
export async function prune(kind: string, label?: string): Promise<PruneResult> {
  if (!(kind in PATHS)) throw bad('INVALID_INPUT', 'Unknown clean-up');
  const k = kind as PruneKind;
  if (label !== undefined && !/^[A-Za-z0-9][A-Za-z0-9_.=/-]{0,200}$/.test(label)) throw bad('INVALID_INPUT', 'Invalid label');
  const filters = { ...(FILTERS[k] ?? {}), ...(label ? { label: [label] } : {}) };
  const query = k === 'cache' ? `?all=true${label ? `&filters=${encodeURIComponent(JSON.stringify({ label: [label] }))}` : ''}` : Object.keys(filters).length ? `?filters=${encodeURIComponent(JSON.stringify(filters))}` : '';
  const r = (await engineJson<Pruned | null>('POST', `${PATHS[k]}${query}`, undefined, 10 * 60_000)) ?? {};
  const removed = r.ContainersDeleted ?? r.VolumesDeleted ?? r.NetworksDeleted ?? r.CachesDeleted ?? imagesRemoved(r.ImagesDeleted ?? []);
  return { kind: k, removed: removed.length, reclaimed: r.SpaceReclaimed ?? 0 };
}

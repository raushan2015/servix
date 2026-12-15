// Author: RAUSHAN KUMAR CHAUDHARY
import type { ImageItem, NetworkItem, VolumeItem } from '@servix/types';
import { bad } from '../http.js';
import { CREATED_BY } from './container-extras.js';
import { engineJson, ref } from './engine.js';

interface DiskUsage {
  Volumes: { Name: string; UsageData?: { Size: number } }[];
}

/**
 * `docker system df` is the only source of volume sizes and takes many seconds
 * on a host with hundreds of volumes. Lists never wait for it twice: the last
 * answer is served while one refresh runs in the background.
 */
let dfCache: { at: number; data: DiskUsage } | null = null;
let dfStale = false;
let dfRefresh: Promise<DiskUsage> | null = null;
function refreshDf(): Promise<DiskUsage> {
  dfRefresh ??= engineJson<DiskUsage>('GET', '/system/df?type=volume', undefined, 120_000)
    .then((data) => {
      dfCache = { at: Date.now(), data };
      dfStale = false;
      return data;
    })
    .finally(() => {
      dfRefresh = null;
    });
  return dfRefresh;
}
/** Volume name → bytes. Empty until the first measurement finishes. */
async function volumeSizes(wait: boolean): Promise<Map<string, number>> {
  if (!dfCache || dfStale || Date.now() - dfCache.at > 60_000) {
    const r = refreshDf();
    if (!dfCache && wait) await r.catch(() => undefined);
    else r.catch(() => undefined);
  }
  return new Map((dfCache?.data.Volumes ?? []).filter((v) => v.UsageData && v.UsageData.Size >= 0).map((v) => [v.Name, v.UsageData!.Size]));
}
export const invalidateDf = () => {
  dfStale = true;
};
// Measured once at start, so the first page load does not wait for it.
void volumeSizes(false);

interface RawImage {
  Id: string;
  RepoTags: string[] | null;
  Size: number;
  Created: number;
}
interface RawUser {
  Id: string;
  Names: string[];
  ImageID: string;
  Mounts?: { Type: string; Name?: string; Destination: string }[];
}
const rawImages = () => engineJson<RawImage[]>('GET', '/images/json');
const rawUsers = () => engineJson<RawUser[]>('GET', '/containers/json?all=1');

/** Image and volume totals for the summary tiles (volume size is the last measurement). */
export async function usageTotals(): Promise<{ images: { count: number; size: number }; volumes: { count: number; size: number } }> {
  const [images, volumes, sizes] = await Promise.all([rawImages(), engineJson<{ Volumes: unknown[] | null }>('GET', '/volumes'), volumeSizes(true)]);
  return {
    images: { count: images.length, size: images.reduce((a, i) => a + i.Size, 0) },
    volumes: { count: volumes.Volumes?.length ?? 0, size: [...sizes.values()].reduce((a, b) => a + b, 0) },
  };
}

export async function listImages(): Promise<ImageItem[]> {
  const [images, users] = await Promise.all([rawImages(), rawUsers()]);
  const used = new Map<string, number>();
  for (const c of users) used.set(c.ImageID, (used.get(c.ImageID) ?? 0) + 1);
  return images.flatMap((i) => {
    const tags = i.RepoTags?.filter((t) => t !== '<none>:<none>') ?? [];
    const list = tags.length ? tags : ['<none>:<none>'];
    return list.map((t) => {
      const at = t.lastIndexOf(':');
      return { id: i.Id.replace('sha256:', '').slice(0, 12), repository: t.slice(0, at), tag: t.slice(at + 1), size: i.Size, createdAt: new Date(i.Created * 1000).toISOString(), containers: used.get(i.Id) ?? 0 };
    });
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function removeImage(id: string, force: boolean): Promise<void> {
  if (!/^[a-z0-9][a-z0-9._/:@-]{0,254}$/i.test(id)) throw bad('INVALID_INPUT', 'Invalid image');
  await engineJson('DELETE', `/images/${encodeURIComponent(id)}?force=${force ? 1 : 0}`);
  invalidateDf();
}

export async function listVolumes(): Promise<VolumeItem[]> {
  const [vols, users, sizes] = await Promise.all([
    engineJson<{ Volumes: { Name: string; Driver: string; Mountpoint: string; CreatedAt?: string }[] | null }>('GET', '/volumes'),
    rawUsers(),
    volumeSizes(true),
  ]);
  return (vols.Volumes ?? []).map((v) => ({
    name: v.Name,
    driver: v.Driver,
    size: sizes.get(v.Name) ?? null,
    mountpoint: v.Mountpoint,
    usedBy: users.flatMap((c) => (c.Mounts ?? []).filter((m) => m.Type === 'volume' && m.Name === v.Name).map((m) => ({ container: c.Names[0]?.replace(/^\//, '') ?? c.Id.slice(0, 12), destination: m.Destination }))),
    createdAt: v.CreatedAt ?? null,
  })).sort((a, b) => (b.size ?? 0) - (a.size ?? 0) || a.name.localeCompare(b.name));
}

export async function createVolume(name: string): Promise<void> {
  await engineJson('POST', '/volumes/create', { Name: decodeURIComponent(ref(name)), Labels: CREATED_BY });
  invalidateDf();
}

export async function removeVolume(name: string): Promise<void> {
  await engineJson('DELETE', `/volumes/${ref(name)}`);
  invalidateDf();
}

export async function listNetworks(): Promise<NetworkItem[]> {
  const nets = await engineJson<{ Id: string; Name: string; Driver: string; Scope: string; Internal: boolean; IPAM: { Config: { Subnet?: string; Gateway?: string }[] | null } }[]>('GET', '/networks');
  const detailed = await Promise.all(nets.map((n) => engineJson<{ Containers: Record<string, unknown> | null }>('GET', `/networks/${n.Id}`).catch(() => ({ Containers: null }))));
  return nets
    .map((n, i) => ({
      id: n.Id.slice(0, 12),
      name: n.Name,
      driver: n.Driver,
      scope: n.Scope,
      subnet: n.IPAM.Config?.[0]?.Subnet ?? null,
      gateway: n.IPAM.Config?.[0]?.Gateway ?? null,
      containers: Object.keys(detailed[i]!.Containers ?? {}).length,
      internal: n.Internal,
    }))
    .sort((a, b) => b.containers - a.containers || a.name.localeCompare(b.name));
}

export async function createNetwork(name: string, driver: string): Promise<void> {
  if (!['bridge', 'overlay', 'macvlan', 'ipvlan'].includes(driver)) throw bad('INVALID_INPUT', 'Unsupported driver');
  await engineJson('POST', '/networks/create', { Name: decodeURIComponent(ref(name)), Driver: driver, Labels: CREATED_BY });
}

export async function removeNetwork(name: string): Promise<void> {
  if (['bridge', 'host', 'none'].includes(name)) throw bad('PROTECTED', 'Built-in networks cannot be removed');
  await engineJson('DELETE', `/networks/${ref(name)}`);
}

// Author: RAUSHAN KUMAR CHAUDHARY
import { host, read } from '../fs-util.js';

/** uid/gid → names from the host's /etc/passwd and /etc/group (cached 60 s). */
let cache: { at: number; users: Map<number, string>; groups: Map<number, string> } | null = null;

async function load() {
  if (cache && Date.now() - cache.at < 60_000) return cache;
  const parse = (text: string | null) => new Map((text ?? '').split('\n').map((l) => l.split(':')).filter((f) => f.length > 2).map((f) => [Number(f[2]), f[0]!] as [number, string]));
  cache = { at: Date.now(), users: parse(await read(host('/etc/passwd'))), groups: parse(await read(host('/etc/group'))) };
  return cache;
}

export async function owner(uid: number, gid: number): Promise<{ owner: string; group: string }> {
  const c = await load();
  return { owner: c.users.get(uid) ?? String(uid), group: c.groups.get(gid) ?? String(gid) };
}

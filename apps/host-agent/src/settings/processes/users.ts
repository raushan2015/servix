// Author: RAUSHAN KUMAR CHAUDHARY
import { host, read } from '../../fs-util.js';

let cache: { at: number; byUid: Map<number, string> } | null = null;

/** uid → user name from the host's /etc/passwd (refreshed every minute). */
export async function userNames(): Promise<Map<number, string>> {
  if (cache && Date.now() - cache.at < 60_000) return cache.byUid;
  const byUid = new Map<number, string>();
  for (const line of ((await read(host('/etc/passwd'))) ?? '').split('\n')) {
    const [name, , uid] = line.split(':');
    if (name && uid && /^\d+$/.test(uid) && !byUid.has(Number(uid))) byUid.set(Number(uid), name);
  }
  cache = { at: Date.now(), byUid };
  return byUid;
}

export const userName = (names: Map<number, string>, uid: number) => names.get(uid) ?? String(uid);

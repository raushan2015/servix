// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbAccessLevel, SmbAccessSummary, SmbShare, SmbSummary, SmbUser } from '@servix/types';
import { hostCmd } from './cmd.js';
import { listGroups, listUsers } from './accounts.js';
import { serviceStatus, throughput } from './service.js';
import { listShares } from './shares.js';
import { connections } from './status.js';

const RANK: Record<SmbAccessLevel, number> = { none: 0, read: 1, write: 2, full: 3 };

/** Shares with live connection counts. */
export async function sharesWithConnections(): Promise<SmbShare[]> {
  const conns = await connections();
  const byShare = new Map<string, number>();
  for (const c of conns) for (const s of c.shares) byShare.set(s.toLowerCase(), (byShare.get(s.toLowerCase()) ?? 0) + 1);
  return listShares(byShare);
}

export async function summary(): Promise<SmbSummary> {
  const service = await serviceStatus();
  if (!service.installed) return { service, totalShares: 0, activeShares: 0, disabledShares: 0, totalSizeBytes: 0, capacityBytes: 0, connections: 0, devices: 0, readBps: 0, writeBps: 0 };
  const [shares, conns] = await Promise.all([listShares(), connections()]);
  // Capacity: each filesystem the shares live on, counted once.
  const paths = shares.filter((s) => s.pathExists).map((s) => s.path);
  let capacity = 0;
  if (paths.length) {
    const r = await hostCmd(['df', '-B1', '--output=source,size', ...paths]);
    const seen = new Map<string, number>();
    for (const l of r.out.trim().split('\n').slice(1)) {
      const [src, size] = l.trim().split(/\s+/);
      if (src) seen.set(src, Number(size) || 0);
    }
    capacity = [...seen.values()].reduce((a, b) => a + b, 0);
  }
  const t = service.running ? throughput() : { readBps: 0, writeBps: 0 };
  return {
    service,
    totalShares: shares.length,
    activeShares: shares.filter((s) => s.enabled).length,
    disabledShares: shares.filter((s) => !s.enabled).length,
    totalSizeBytes: shares.reduce((a, s) => a + (s.sizeBytes ?? 0), 0),
    capacityBytes: capacity,
    connections: conns.length,
    devices: new Set(conns.map((c) => c.ip)).size,
    readBps: Math.round(t.readBps),
    writeBps: Math.round(t.writeBps),
  };
}

/** Users with the shares each can open (and how). */
export async function usersWithAccess(): Promise<SmbUser[]> {
  const [users, shares] = await Promise.all([listUsers(), listShares()]);
  return users.map((u) => ({
    ...u,
    access: shares
      .map((s) => {
        let best: SmbAccessLevel = 'none';
        let denied = false;
        for (const g of s.grants) {
          const hit = g.kind === 'everyone' || g.kind === 'users' || (g.kind === 'user' && g.name === u.name) || (g.kind === 'group' && u.groups.includes(g.name));
          if (!hit) continue;
          if (g.level === 'none' && g.kind !== 'everyone' && g.kind !== 'users') denied = true;
          if (RANK[g.level] > RANK[best]) best = g.level;
        }
        return { share: s.name, level: denied ? ('none' as const) : best };
      })
      .filter((a) => a.level !== 'none'),
  }));
}

/** Access Summary card: how many users/groups hold each level on a share. */
export async function accessSummary(share: SmbShare): Promise<SmbAccessSummary[]> {
  const [users, groups] = await Promise.all([usersWithAccess(), listGroups()]);
  const levels: SmbAccessLevel[] = ['full', 'write', 'read', 'none'];
  return levels.map((level) => ({
    level,
    users: users.filter((u) => (u.access.find((a) => a.share === share.name)?.level ?? 'none') === level).length,
    groups:
      level === 'none'
        ? groups.filter((g) => !share.grants.some((x) => x.kind === 'group' && x.name === g.name && x.level !== 'none')).length
        : share.grants.filter((x) => x.kind === 'group' && x.level === level).length,
  }));
}

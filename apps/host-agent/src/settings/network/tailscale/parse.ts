// Author: RAUSHAN KUMAR CHAUDHARY
import type { TailscaleOverview, TailscalePeer } from '@servix/types';

interface Node {
  ID?: string;
  HostName?: string;
  DNSName?: string;
  TailscaleIPs?: string[] | null;
  OS?: string;
  Online?: boolean;
  LastSeen?: string;
  ExitNode?: boolean;
  ExitNodeOption?: boolean;
  CurAddr?: string;
  Relay?: string;
  Active?: boolean;
}

export interface TsStatus {
  Version?: string;
  BackendState?: string;
  AuthURL?: string;
  Self?: Node;
  Health?: string[] | null;
  CurrentTailnet?: { Name?: string } | null;
  Peer?: Record<string, Node> | null;
}

export interface TsPrefs {
  RouteAll?: boolean;
  AdvertiseRoutes?: string[] | null;
  RunSSH?: boolean;
  ShieldsUp?: boolean;
}

const STATES: Record<string, TailscaleOverview['state']> = { Running: 'running', Stopped: 'stopped', NeedsLogin: 'needs-login', NeedsMachineAuth: 'needs-login', Starting: 'starting', NoState: 'starting' };
const EXIT = ['0.0.0.0/0', '::/0'];
const dns = (n?: string) => (n ?? '').replace(/\.$/, '');
/** Tailscale writes "never" as year 1. */
const date = (v?: string) => (v && !v.startsWith('0001-') ? v : null);

/** `tailscale status --json` and `tailscale debug prefs` as the page shows them. Pure (tested). */
export function tailscaleOverview(status: TsStatus | null, prefs: TsPrefs | null): Omit<TailscaleOverview, 'installed'> {
  const routes = prefs?.AdvertiseRoutes ?? [];
  const peers = Object.values(status?.Peer ?? {})
    .map(
      (p): TailscalePeer => ({
        id: p.ID ?? p.DNSName ?? '',
        name: p.HostName || dns(p.DNSName).split('.')[0] || 'Unknown',
        dnsName: dns(p.DNSName),
        addresses: p.TailscaleIPs ?? [],
        os: p.OS ?? '',
        online: p.Online === true,
        lastSeen: date(p.LastSeen),
        exitNode: p.ExitNode === true,
        exitNodeOption: p.ExitNodeOption === true,
        direct: p.CurAddr ? true : p.Active && p.Relay ? false : null,
      }),
    )
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  return {
    state: status ? (STATES[status.BackendState ?? ''] ?? 'stopped') : 'no-service',
    authUrl: status?.AuthURL || null,
    version: status?.Version?.split('-')[0] ?? null,
    tailnet: status?.CurrentTailnet?.Name ?? null,
    self: status?.Self?.TailscaleIPs?.length ? { name: status.Self.HostName ?? '', dnsName: dns(status.Self.DNSName), addresses: status.Self.TailscaleIPs } : null,
    acceptRoutes: prefs?.RouteAll === true,
    advertiseExitNode: EXIT.every((r) => routes.includes(r)),
    advertisedRoutes: routes.filter((r) => !EXIT.includes(r)),
    ssh: prefs?.RunSSH === true,
    shieldsUp: prefs?.ShieldsUp === true,
    health: status?.Health ?? [],
    peers,
  };
}

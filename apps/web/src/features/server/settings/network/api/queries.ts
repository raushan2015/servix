// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BluetoothOverview, InterfaceConfig, NetTrafficPoint, NetworkOverview, TailscaleOverview, WifiOverview, WireguardOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useNetworkOverview = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.network.overview),
    queryFn: () => api<NetworkOverview>('/server/network'),
    refetchInterval: 10_000,
    enabled: !!activeId,
  });
};

export const useInterfaceTraffic = (name: string | null) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.network.traffic(name ?? '')),
    queryFn: () => api<NetTrafficPoint[]>(`/server/network/traffic?name=${encodeURIComponent(name!)}`),
    enabled: !!activeId && !!name,
    refetchInterval: 10_000,
  });
};

export const useInterfaceConfig = (name: string | null) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.network.config(name ?? '')),
    queryFn: () => api<InterfaceConfig>(`/server/network/config?name=${encodeURIComponent(name!)}`),
    enabled: !!activeId && !!name,
  });
};

/** Wi-Fi adapters, the networks the chosen one hears and the saved ones; `rescan` asks the adapter to listen again first. */
export const useWifiOverview = (name: string | null, on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.network.wifi(name ?? '')),
    queryFn: () => api<WifiOverview>(`/server/network/wifi${name ? `?name=${encodeURIComponent(name)}` : ''}`),
    enabled: !!activeId && on,
    refetchInterval: 8000,
  });
};

/** The Bluetooth adapter and the devices it knows; refreshed quickly while its window is open so a search fills the list. */
export const useBluetoothOverview = (fast: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.network.bluetooth),
    queryFn: () => api<BluetoothOverview>('/server/network/bluetooth'),
    refetchInterval: fast ? 2500 : 60_000,
    enabled: !!activeId,
  });
};

/** WireGuard tunnels with their devices; refreshed often while open so connections and traffic move. */
export const useWireguardOverview = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.network.wireguard),
    queryFn: () => api<WireguardOverview>('/server/network/wireguard'),
    enabled: !!activeId && on,
    refetchInterval: 5000,
  });
};

/** Tailscale's state, settings and the devices of the tailnet. */
export const useTailscaleOverview = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.network.tailscale),
    queryFn: () => api<TailscaleOverview>('/server/network/tailscale'),
    enabled: !!activeId && on,
    refetchInterval: 5000,
  });
};

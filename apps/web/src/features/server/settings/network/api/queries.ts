'use client';

import type { BluetoothOverview, InterfaceConfig, NetTrafficPoint, NetworkOverview, TailscaleOverview, WifiOverview, WireguardOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useNetworkOverview = () => useQuery({ queryKey: qk.network.overview, queryFn: () => api<NetworkOverview>('/server/network'), refetchInterval: 10_000 });
export const useInterfaceTraffic = (name: string | null) => useQuery({ queryKey: qk.network.traffic(name ?? ''), queryFn: () => api<NetTrafficPoint[]>(`/server/network/traffic?name=${encodeURIComponent(name!)}`), enabled: !!name, refetchInterval: 10_000 });
export const useInterfaceConfig = (name: string | null) => useQuery({ queryKey: qk.network.config(name ?? ''), queryFn: () => api<InterfaceConfig>(`/server/network/config?name=${encodeURIComponent(name!)}`), enabled: !!name });

/** Wi-Fi adapters, the networks the chosen one hears and the saved ones; `rescan` asks the adapter to listen again first. */
export const useWifiOverview = (name: string | null, on: boolean) =>
  useQuery({ queryKey: qk.network.wifi(name ?? ''), queryFn: () => api<WifiOverview>(`/server/network/wifi${name ? `?name=${encodeURIComponent(name)}` : ''}`), enabled: on, refetchInterval: 8000 });

/** The Bluetooth adapter and the devices it knows; refreshed quickly while its window is open so a search fills the list. */
export const useBluetoothOverview = (fast: boolean) => useQuery({ queryKey: qk.network.bluetooth, queryFn: () => api<BluetoothOverview>('/server/network/bluetooth'), refetchInterval: fast ? 2500 : 60_000 });

/** WireGuard tunnels with their devices; refreshed often while open so connections and traffic move. */
export const useWireguardOverview = (on: boolean) => useQuery({ queryKey: qk.network.wireguard, queryFn: () => api<WireguardOverview>('/server/network/wireguard'), enabled: on, refetchInterval: 5000 });

/** Tailscale's state, settings and the devices of the tailnet. */
export const useTailscaleOverview = (on: boolean) => useQuery({ queryKey: qk.network.tailscale, queryFn: () => api<TailscaleOverview>('/server/network/tailscale'), enabled: on, refetchInterval: 5000 });

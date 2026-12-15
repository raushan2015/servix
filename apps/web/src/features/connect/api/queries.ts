// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type {
  ConnectEventView,
  ConnectIdentityView,
  ConnectPeerView,
  ConnectPermissionRequestView,
  ConnectRequestView,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useConnectIdentity = (enabled = true) =>
  useQuery({
    queryKey: qk.connect.identity,
    queryFn: () => api<ConnectIdentityView>('/connect/identity'),
    enabled,
    staleTime: 30_000,
  });

export const useConnectPeers = (enabled = true) =>
  useQuery({
    queryKey: qk.connect.peers,
    queryFn: () => api<ConnectPeerView[]>('/connect/peers'),
    enabled,
    refetchInterval: 15_000,
  });

export const useConnectRequests = (enabled = true) =>
  useQuery({
    queryKey: qk.connect.requests,
    queryFn: () => api<ConnectRequestView[]>('/connect/requests'),
    enabled,
    refetchInterval: 10_000,
  });

export const useConnectPermissionRequests = (enabled = true) =>
  useQuery({
    queryKey: qk.connect.permissionRequests,
    queryFn: () => api<ConnectPermissionRequestView[]>('/connect/permission-requests'),
    enabled,
    refetchInterval: 10_000,
  });

export const useConnectEvents = (limit = 50, enabled = true) =>
  useQuery({
    queryKey: qk.connect.events(limit),
    queryFn: () => api<ConnectEventView[]>(`/connect/events?limit=${limit}`),
    enabled,
    refetchInterval: 20_000,
  });

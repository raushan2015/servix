// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ComputeView } from './compute-view';

const mockPermissions = [
  'compute:capacity:read', 'compute:workloads:read', 'compute:assistance:monitor',
  'compute:policy:read', 'compute:policy:manage', 'compute:scheduler:manage', 'compute:plans:manage',
  'server:read', 'server:manage', 'compute:services:manage', 'compute:migrations:read', 'compute:migrations:manage',
];
const mockConfig = { configRevision: 1, appliedSharingRevision: 1, resourceSharingEnabled: true,
  mode: 'manual', consumptionEnabled: true, serviceReplicationEnabled: true, migrationEnabled: true };
const mockApi = jest.fn(async (path: string, options?: { body?: string }) => {
  if (path === '/compute/peer-grants') return [{ id: 'grant', peerId: 'peer', peerDisplayName: 'remote', enabled: true,
    maxCpuMillicores: 300, allowedWorkloadCategories: ['diagnostic'], allowedRuntimes: ['restricted_host'] }];
  if (path === '/compute/scheduler') return mockConfig;
  if (path === '/compute/policy') return {
    policy: { enabled: false, policyRevision: 1, criticalServices: [], allowedRuntimes: ['restricted_host'], allowedWorkloadCategories: ['diagnostic'], minCpuHeadroomPct: 25,
      minAvailableMemoryBytes: 1000000000, maxStorageBytes: 1000000000 },
    capacity: { eligible: false, reasonCodes: ['CONTRIBUTION_DISABLED'], effectiveCpuMillicores: 4000,
      nonSharedCpuDemandMillicores: 2000, sharedCpuUsageMillicores: 400, totalMemoryBytes: 8000000000 },
  };
  if (path === '/compute/plans/dry-run') return { compatible: true, chosenPlan: 'local_only' };
  if (path === '/compute/pool') return { nodes: [{ installationId: 'first', serverName: 'demo', isLocal: true, connectionState: 'local',
    capacity: { eligible: false, reasonCodes: [], effectiveCpuMillicores: 4000, nonSharedCpuDemandMillicores: 1000, sharedCpuUsageMillicores: 0 } },
    { installationId: 'second', serverName: 'Other server',
    connectionState: 'online', peerId: 'second' }] };
  if (path === '/server/docker/containers') return [
    { id: '1'.repeat(64), name: 'notes', state: 'running' }, { id: 'b', name: 'stopped', state: 'exited' },
    { id: 'c', name: 'backup', state: 'paused' }, { id: 'd', name: 'photos', state: 'running' },
  ];
  if (path === '/compute/services') return [{ id: 'web', name: 'Website', enabled: true,
    healthyReplicaCount: 1, maxReplicas: 2, replicas: [{ state: 'healthy', isLocal: true }] }];
  if (path === '/compute/migrations/dry-run') return { compatible: true };
  return options?.body ? JSON.parse(options.body) : [];
});
jest.mock('@/components/app-header', () => ({ AppHeader: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({}) }));
jest.mock('@/features/profile/api/queries', () => ({ hasPermission: (_: unknown, key: string) => mockPermissions.includes(key), useMe: () => ({ data: { permissions: mockPermissions, areas: ['docker'] } }) }));
jest.mock('@/features/servers/server-context', () => ({
  useOptionalCurrentServer: () => ({ serverId: 'test', activePeerId: null }),
  useCurrentServer: () => ({ serverId: 'test', server: { name: 'demo' }, trustedPeers: [] }),
}));
jest.mock('@/lib/use-server-api', () => ({
  useMobileServerApi: () => ({ can: () => true, api: mockApi, scopeId: 'test' }),
}));
jest.mock('@/lib/api', () => ({ serverApi: (_id: string, path: string) => mockApi(path) }));

async function setup() {
  mockApi.mockClear();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  const view = await render(<QueryClientProvider client={client}><ComputeView /></QueryClientProvider>);
  await view.findByText('Sharing is on');
  return view;
}

function sent(path: string) {
  const call = mockApi.mock.calls.find(([url, init]) => url === path && init?.body);
  return call?.[1]?.body ? JSON.parse(call[1].body) : null;
}

it('keeps technical controls out of Home and asks before stopping shared work', async () => {
  const view = await setup();
  expect(view.queryByText('Scheduler')).toBeNull();
  expect(view.getByText('Your apps 50%')).toBeTruthy();
  await fireEvent.press(view.getByText('Stop sharing'));
  expect(sent('/compute/sharing')).toBeNull();
  await fireEvent.press(view.getByText('Cancel'));
  await fireEvent.press(view.getByText('Stop sharing'));
  await fireEvent.press(view.getByText('Stop sharing'));
  await waitFor(() => expect(sent('/compute/sharing')).toEqual({ resourceSharingEnabled: false, drainAction: 'drain' }));
});

it('shows proposed limits and saves only the selected ceilings', async () => {
  const view = await setup();
  await fireEvent.press(view.getByRole('tab', { name: 'Sharing settings' }));
  await fireEvent.press(await view.findByText('Gentle'));
  expect(view.getByText('1 core')).toBeTruthy();
  expect(sent('/compute/policy')).toBeNull();
  await fireEvent.press(view.getByText('Save changes'));
  await waitFor(() => expect(sent('/compute/policy')).toEqual({ enabled: true, maxCpuMillicores: 1000, maxMemoryBytes: 2000000000 }));
});

it('requires a new preview after a change and runs only on the selected server', async () => {
  const view = await setup();
  await fireEvent.press(view.getByRole('tab', { name: 'Run a task' }));
  const toggle = () => view.getByRole('button', { name: 'Run a quick test' });
  expect(view.queryByText('Preview plan')).toBeNull();
  expect(view.getByText('Manage tasks')).toBeTruthy();
  await fireEvent.press(toggle());
  const start = () => view.queryByRole('button', { name: 'Start test' });
  expect(start()).toBeNull();
  await fireEvent.press(view.getByRole('radio', { name: 'Compress files' }));
  await fireEvent.press(toggle());
  expect(view.queryByText('Preview plan')).toBeNull();
  await fireEvent.press(toggle());
  expect(sent('/compute/plans')).toBeNull();
  await fireEvent.press(view.getByText('Preview plan'));
  await waitFor(() => expect(start()).toBeEnabled());
  await fireEvent.press(view.getByRole('radio', { name: 'This server only' }));
  expect(start()).toBeNull();
  await fireEvent.press(view.getByText('Preview plan'));
  await waitFor(() => expect(start()).toBeEnabled());
  await fireEvent.press(start()!);
  await waitFor(() => expect(sent('/compute/plans')).toMatchObject({ adapterId: 'file_processing', distributionStrategy: 'local_only', dataLocality: 'strict_local' }));
});

it('shows connected servers and checks the destination before moving an app', async () => {
  const view = await setup();
  await fireEvent.press(view.getByRole('tab', { name: 'My servers' }));
  expect(await view.findByText('Other server')).toBeTruthy();
  await fireEvent.press(view.getByRole('tab', { name: 'Apps' }));
  await fireEvent.press(await view.findByText('More copies'));
  await fireEvent.press(view.getByText('Apply changes'));
  await waitFor(() => expect(sent('/compute/services/web/scale')).toEqual({ desiredRemoteReplicas: 1, drainAction: 'drain' }));
  await fireEvent.press(view.getByText('Other server'));
  expect(view.queryByText('Move to Other server')).toBeNull();
  await fireEvent.press(view.getByText('Check first'));
  await fireEvent.press(await view.findByText('Move to Other server'));
  await waitFor(() => expect(sent('/compute/migrations')).toMatchObject({
    targetKind: 'service', targetId: 'web', destinationPeerId: 'second', expectedConfigRevision: 1,
    stopSourceAfterSuccess: true, live: false,
  }));
});

it('confirms removal and preserves the limits of the revoked grant', async () => {
  const view = await setup();
  await fireEvent.press(view.getByRole('tab', { name: 'Sharing settings' }));
  await fireEvent.press(await view.findByText('Remove access'));
  expect(sent('/compute/peer-grants/peer')).toBeNull();
  await fireEvent.press(view.getByText('Remove access'));
  await waitFor(() => expect(sent('/compute/peer-grants/peer')).toMatchObject({ enabled: false, maxCpuMillicores: 300 }));
});

it('shows the advanced tools only after opening Advanced', async () => {
  const view = await setup();
  await fireEvent.press(view.getByText('Advanced'));
  expect(view.getByText('Health checks')).toBeTruthy();
});

it('uses permitted pool data for a viewer without fetching policy details or showing write controls', async () => {
  const original = mockPermissions.splice(3);
  try {
    const view = await setup();
    expect(await view.findByText('Your apps 25%')).toBeTruthy();
    expect(view.queryByText('Stop sharing')).toBeNull();
    expect(view.queryByText('Add a server')).toBeNull();
    expect(mockApi.mock.calls.some(([path]) => path === '/compute/policy')).toBe(false);
  } finally {
    mockPermissions.push(...original);
  }
});

it('shows every running container and checks the selected container before a move', async () => {
  const view = await setup();
  await fireEvent.press(view.getByRole('tab', { name: 'Apps' }));
  await fireEvent.press(await view.findByText('notes'));
  expect(view.getByText('photos')).toBeTruthy();
  expect(view.queryByText('backup')).toBeNull();
  expect(view.queryByText('stopped')).toBeNull();
  expect(view.getByText(/environment variables/)).toBeTruthy();
  await fireEvent.press(view.getAllByText('Other server')[0]!);
  await fireEvent.press(view.getAllByText('Check first')[0]!);
  const plan = { targetKind: 'container', targetId: '1'.repeat(64), destinationPeerId: 'second',
    strategy: 'restart_relocation', expectedConfigRevision: 1, live: false, stopSourceAfterSuccess: true };
  await waitFor(() => expect(sent('/compute/migrations/dry-run')).toEqual(plan));
  expect(sent('/compute/migrations')).toBeNull();
  await fireEvent.press(await view.findByText('Move to Other server'));
  await waitFor(() => expect(sent('/compute/migrations')).toEqual(plan));
});

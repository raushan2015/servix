// Author: RAUSHAN KUMAR CHAUDHARY
import { CONNECT_PROTOCOL_VERSION } from '@servix/types';
import { serverApi } from './api';
import {
  onMobileRemoteConfirmRequest,
  registerMobileRemoteTarget,
} from './remote-confirm';
import { peerAwareServerApi, scopedServerId } from './server-aware-api';

jest.mock('./api', () => ({
  serverApi: jest.fn(),
}));

const mockedServerApi = serverApi as jest.MockedFunction<typeof serverApi>;

describe('peerAwareServerApi', () => {
  beforeEach(() => {
    mockedServerApi.mockReset();
    registerMobileRemoteTarget(scopedServerId('srv-1', 'peer-2'), {
      id: 'peer-2',
      installationId: 'inst-peer-2',
      name: 'Production Peer',
      fingerprint: 'aa:bb:cc:dd',
      roleLabel: 'production',
      customRoleLabel: null,
      supportsRemoteAdmin: true,
    });
  });

  it('dispatches Phase 2 write operations through /connect/peers/:id/operations with destructive confirmation', async () => {
    const offConfirm = onMobileRemoteConfirmRequest((pending) => {
      expect(pending.request.serverName).toBe('Production Peer');
      expect(pending.request.installationId).toBe('inst-peer-2');
      expect(pending.request.roleLabel).toBe('production');
      pending.resolve();
    });

    mockedServerApi.mockResolvedValueOnce({
      operationUuid: 'op-123',
      replayed: false,
      expectedDisconnect: false,
      status: 'completed',
      data: { archived: true },
    });

    const result = await peerAwareServerApi<{ archived: boolean }>(
      'srv-1',
      'peer-2',
      '/chats/chat-9',
      {
        method: 'DELETE',
        operationUuid: '11111111-1111-4111-8111-111111111111',
      },
    );

    offConfirm();
    expect(result).toEqual({ archived: true });
    expect(mockedServerApi).toHaveBeenCalledTimes(1);
    const [calledServerId, calledPath, calledInit] = mockedServerApi.mock.calls[0]!;
    expect(calledServerId).toBe('srv-1');
    expect(calledPath).toBe('/connect/peers/peer-2/operations/delete.chats.by_id');
    const body = JSON.parse(String(calledInit?.body));
    expect(body).toMatchObject({
      operationUuid: '11111111-1111-4111-8111-111111111111',
      params: { id: 'chat-9' },
      confirmation: {
        installationId: 'inst-peer-2',
        displayName: 'Production Peer',
        targetResource: '/chats/chat-9',
      },
    });
  });

  it.each(['drain', 'reclaim'])('targets the selected Compute provider for %s', async drainAction => {
    const offConfirm = onMobileRemoteConfirmRequest(({ request, resolve }) => {
      expect(request.installationId).toBe('inst-peer-2');
      resolve();
    });
    const input = { resourceSharingEnabled: false, drainAction };
    mockedServerApi.mockResolvedValueOnce({ status: 'completed', data: { resourceSharingEnabled: false } });
    try {
      const response = await peerAwareServerApi('srv-1', 'peer-2', '/compute/sharing', {
        method: 'PUT', body: JSON.stringify(input),
      });
      expect(response).toEqual({ resourceSharingEnabled: false });
      expect(mockedServerApi).toHaveBeenCalledTimes(1);
      const [server, path, init] = mockedServerApi.mock.calls[0]!;
      expect(server).toBe('srv-1');
      expect(path).toBe('/connect/peers/peer-2/operations/put.compute.sharing');
      expect(JSON.parse(String(init?.body))).toMatchObject({
        body: input, confirmation: { installationId: 'inst-peer-2', targetResource: '/compute/sharing' },
      });
    } finally {
      offConfirm();
    }
  });

  it('never falls back to local serverApi when an operation is unsupported for remote execution', async () => {
    await expect(
      peerAwareServerApi('srv-1', 'peer-2', '/arbitrary/unregistered/path', { method: 'POST' }),
    ).rejects.toThrow('This capability is not available for remote servers');
    expect(mockedServerApi).not.toHaveBeenCalled();
  });

  it('aborts destructive operations if confirmation is declined', async () => {
    const offConfirm = onMobileRemoteConfirmRequest((pending) => {
      pending.reject(new Error('Cancelled by admin'));
    });

    await expect(
      peerAwareServerApi('srv-1', 'peer-2', '/chats/chat-9', { method: 'DELETE' }),
    ).rejects.toThrow('Cancelled by admin');
    offConfirm();
    expect(mockedServerApi).not.toHaveBeenCalled();
  });

  it('falls back to Phase 1 remote endpoint for legacy v1.0 peers on GET reads', async () => {
    registerMobileRemoteTarget(scopedServerId('srv-1', 'legacy-peer'), {
      id: 'legacy-peer',
      installationId: 'inst-legacy',
      name: 'Legacy Peer',
      fingerprint: '11:22',
      roleLabel: 'backup',
      customRoleLabel: null,
      supportsRemoteAdmin: false,
    });
    mockedServerApi.mockResolvedValueOnce({ hostname: 'legacy', version: CONNECT_PROTOCOL_VERSION });

    await peerAwareServerApi('srv-1', 'legacy-peer', '/server/overview', {
      capability: 'server.overview',
      window: '5m',
    });

    expect(mockedServerApi).toHaveBeenCalledWith(
      'srv-1',
      '/connect/peers/legacy-peer/remote?capability=server.overview&window=5m',
    );
  });
});

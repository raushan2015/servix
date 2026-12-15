// Author: RAUSHAN KUMAR CHAUDHARY
import { expect, it, vi } from 'vitest';
import {
  generateEd25519Identity,
  generatePeerSecret,
} from '../../src/modules/connect/shared/connect-crypto.js';
import { PeerClientService } from '../../src/modules/connect/shared/peer-client.service.js';

it.each([{ accepted: true }, { sealed: 'invalid' }])(
  'rejects unauthenticated success before credential promotion (%j)',
  async (body) => {
    const update = vi.fn().mockResolvedValue({});
    const client = new PeerClientService(
      {} as never,
      { connectPeer: { update } } as never,
      { open: generatePeerSecret } as never,
      { unsealPrivateKey: () => generateEd25519Identity().privateKeyPem } as never,
    );
    vi.spyOn(client, 'requestJson')
      .mockResolvedValueOnce({
        status: 401,
        body: { code: 'PEER_CREDENTIAL_INVALID' },
        latencyMs: 1,
      })
      .mockResolvedValueOnce({ status: 200, body, latencyMs: 1 });
    await expect(
      client.callTrustedPeer({
        identity: { installationId: 'a' } as never,
        peer: {
          trustStatus: 'trusted',
          peerInstallationId: 'b',
          primaryAddress: 'https://example.test',
          peerSecretSealed: 'current',
          pendingSecretSealed: 'pending',
          credentialVersion: 1,
        } as never,
        method: 'POST',
        path: '/test',
      }),
    ).rejects.toThrow();
    expect(client.requestJson).toHaveBeenCalledTimes(2);
    expect(update).not.toHaveBeenCalled();
  },
);

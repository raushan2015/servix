// Author: RAUSHAN KUMAR CHAUDHARY
import {
  REMOTE_OPERATIONS,
  REMOTE_OPERATIONS_BY_ID,
  matchRemoteOperation,
  renderOperationPath,
} from '@servix/types';
import { describe, expect, it } from 'vitest';

describe('Servix Connect Phase 2 Remote Operation Registry', () => {
  it('contains only server-scoped paths and excludes tenant/local/connect control routes', () => {
    expect(REMOTE_OPERATIONS.length).toBeGreaterThan(500);
    for (const op of REMOTE_OPERATIONS) {
      expect(op.path.startsWith('/connect')).toBe(false);
      expect(op.path.startsWith('/auth')).toBe(false);
      expect(op.path.startsWith('/me')).toBe(false);
      expect(op.path.startsWith('/setup')).toBe(false);
      expect(op.path.startsWith('/organizations')).toBe(false);
      expect(op.path.startsWith('/health')).toBe(false);
      expect(REMOTE_OPERATIONS_BY_ID[op.operationId]).toBe(op);
    }
  });

  it('matches docker, services, power, and chat operations with params and query', () => {
    const dockerList = matchRemoteOperation('GET', '/server/docker/containers?all=1');
    expect(dockerList?.spec.operationId).toBe('get.server.docker.containers');
    expect(dockerList?.spec.scope).toBe('docker:read');
    expect(dockerList?.query).toEqual({ all: '1' });

    const chatDel = matchRemoteOperation('DELETE', '/chats/chat-123');
    expect(chatDel?.spec.operationId).toBe('delete.chats.by_id');
    expect(chatDel?.spec.destructive).toBe(true);
    expect(chatDel?.params).toEqual({ id: 'chat-123' });

    const reboot = matchRemoteOperation('POST', '/server/boot/reboot');
    expect(reboot?.spec.operationId).toBe('post.server.boot.reboot');
    expect(reboot?.spec.stepUp).toBe(true);
    expect(reboot?.spec.destructive).toBe(true);
    expect(reboot?.spec.expectedDisconnect).toBe(true);
  });

  it('rejects arbitrary, local-only, and unregistered paths', () => {
    expect(matchRemoteOperation('GET', '/connect/peers')).toBeNull();
    expect(matchRemoteOperation('POST', '/me/step-up')).toBeNull();
    expect(matchRemoteOperation('POST', '/arbitrary/exec')).toBeNull();
  });

  it('renders parameterized paths and encodes query parameters safely', () => {
    const rendered = renderOperationPath(
      '/server/docker/containers/:id/restart',
      { id: 'app/web' },
      { t: 5 },
    );
    expect(rendered).toBe('/server/docker/containers/app%2Fweb/restart?t=5');
  });
});

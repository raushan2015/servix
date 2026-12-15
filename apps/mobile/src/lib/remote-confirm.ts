// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectRoleLabel } from '@servix/types';

export interface MobileRemoteTargetDescriptor {
  id: string;
  installationId: string;
  name: string;
  fingerprint: string | null;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  supportsRemoteAdmin: boolean;
}

export interface MobileRemoteConfirmRequest {
  serverId: string;
  serverName: string;
  installationId: string;
  fingerprint: string | null;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  operationId: string;
  title: string;
  targetResource?: string;
  expectedDisconnect?: boolean;
}

type PendingMobileConfirm = {
  request: MobileRemoteConfirmRequest;
  resolve: () => void;
  reject: (err: Error) => void;
};

let confirmListener: ((pending: PendingMobileConfirm) => void) | null = null;
const registeredTargets = new Map<string, MobileRemoteTargetDescriptor>();

export function registerMobileRemoteTarget(scopedKey: string, target: MobileRemoteTargetDescriptor): void {
  registeredTargets.set(scopedKey, target);
}

export function getMobileRemoteTarget(scopedKey: string): MobileRemoteTargetDescriptor | undefined {
  return registeredTargets.get(scopedKey);
}

export function onMobileRemoteConfirmRequest(fn: (pending: PendingMobileConfirm) => void): () => void {
  confirmListener = fn;
  return () => {
    if (confirmListener === fn) confirmListener = null;
  };
}

export function requestMobileRemoteConfirm(request: MobileRemoteConfirmRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!confirmListener) {
      reject(new Error('Remote confirmation prompt is not mounted'));
      return;
    }
    confirmListener({ request, resolve, reject });
  });
}

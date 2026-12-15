// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  HermesMessagingActionResult,
  HermesMessagingOverview,
  HermesWhatsAppOnboardingStatus,
} from '@servix/types';
import type {
  ApplyHermesWhatsAppInput,
  ApproveHermesPairingInput,
  ControlHermesGatewayInput,
  RevokeHermesPairingInput,
  StartHermesWhatsAppInput,
  UpdateHermesPlatformInput,
} from '@servix/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMobileServerApi } from '@/lib/use-server-api';

/** Queries and mutations for managing Hermes Agent's messaging gateway & platforms on mobile. */
export function useHermesMessagingController(serverId: string, enabled: boolean, waPairingId: string | null) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  const key = ['server', scopeId, 'ai-agents', 'hermes', 'messaging'] as const;
  const hermesKey = ['server', scopeId, 'ai-agents', 'hermes'] as const;

  const query = useQuery({
    queryKey: key,
    queryFn: () => api<HermesMessagingOverview>('/ai-agents/hermes/messaging'),
    enabled: Boolean(serverId && enabled),
    refetchInterval: (q) => (enabled && q.state.data?.gateway.running ? 10_000 : false),
  });

  const waQuery = useQuery({
    queryKey: ['server', scopeId, 'ai-agents', 'hermes', 'whatsapp', waPairingId] as const,
    queryFn: () =>
      api<HermesWhatsAppOnboardingStatus>(
        `/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(waPairingId!)}`,
      ),
    enabled: Boolean(serverId && waPairingId),
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return !s || s === 'starting' || s === 'installing' || s === 'waiting' ? 2000 : false;
    },
  });

  const syncOverview = (next?: HermesMessagingOverview) => {
    if (next) qc.setQueryData(key, next);
    void qc.invalidateQueries({ queryKey: hermesKey });
  };

  const controlGateway = useMutation({
    mutationFn: (input: ControlHermesGatewayInput) =>
      api<HermesMessagingOverview>('/ai-agents/hermes/messaging/gateway', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: 'hermes-gateway',
        remoteActionLabel: `${input.action} Hermes messaging gateway`,
      }),
    onSuccess: (next) => syncOverview(next),
  });

  const updatePlatform = useMutation({
    mutationFn: ({ platform, ...body }: UpdateHermesPlatformInput & { platform: string }) =>
      api<HermesMessagingOverview>(`/ai-agents/hermes/messaging/platforms/${encodeURIComponent(platform)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
        targetResource: platform,
        remoteActionLabel: `Update Hermes ${platform} platform`,
      }),
    onSuccess: (next) => syncOverview(next),
  });

  const testPlatform = useMutation({
    mutationFn: (platform: string) =>
      api<HermesMessagingActionResult>(`/ai-agents/hermes/messaging/platforms/${encodeURIComponent(platform)}/test`, {
        method: 'POST',
        body: '{}',
        targetResource: platform,
        remoteActionLabel: `Test Hermes ${platform} platform`,
      }),
  });

  const installCatalog = useMutation({
    mutationFn: (name: string) =>
      api<HermesMessagingActionResult>(`/ai-agents/hermes/messaging/catalog/${encodeURIComponent(name)}/install`, {
        method: 'POST',
        body: '{}',
        targetResource: name,
        remoteActionLabel: `Install Hermes catalog adapter ${name}`,
      }),
    onSuccess: (res) => {
      syncOverview(res.overview);
      void qc.invalidateQueries({ queryKey: key });
    },
  });

  const approvePairing = useMutation({
    mutationFn: (input: ApproveHermesPairingInput) =>
      api<HermesMessagingActionResult>('/ai-agents/hermes/messaging/pairing/approve', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.platform}:${input.code}`,
        remoteActionLabel: `Approve Hermes ${input.platform} pairing`,
      }),
    onSuccess: (res) => {
      syncOverview(res.overview);
      void qc.invalidateQueries({ queryKey: key });
    },
  });

  const revokePairing = useMutation({
    mutationFn: (input: RevokeHermesPairingInput) =>
      api<HermesMessagingActionResult>('/ai-agents/hermes/messaging/pairing/revoke', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.platform}:${input.userId}`,
        remoteActionLabel: `Revoke Hermes ${input.platform} pairing`,
      }),
    onSuccess: (res) => {
      syncOverview(res.overview);
      void qc.invalidateQueries({ queryKey: key });
    },
  });

  const startWa = useMutation({
    mutationFn: (input: StartHermesWhatsAppInput) =>
      api<HermesWhatsAppOnboardingStatus>('/ai-agents/hermes/messaging/whatsapp/onboarding/start', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.mode || 'whatsapp',
        remoteActionLabel: 'Start Hermes WhatsApp onboarding',
      }),
  });

  const applyWa = useMutation({
    mutationFn: ({ pairingId, ...body }: ApplyHermesWhatsAppInput & { pairingId: string }) =>
      api<HermesMessagingOverview>(
        `/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(pairingId)}/apply`,
        {
          method: 'POST',
          body: JSON.stringify(body),
          targetResource: pairingId,
          remoteActionLabel: 'Apply Hermes WhatsApp pairing',
        },
      ),
    onSuccess: (next) => syncOverview(next),
  });

  const cancelWa = useMutation({
    mutationFn: (pairingId: string) =>
      api<{ ok: boolean }>(
        `/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(pairingId)}`,
        {
          method: 'DELETE',
          targetResource: pairingId,
          remoteActionLabel: 'Cancel Hermes WhatsApp onboarding',
        },
      ),
  });

  return {
    query,
    waQuery,
    controlGateway,
    updatePlatform,
    testPlatform,
    installCatalog,
    approvePairing,
    revokePairing,
    startWa,
    applyWa,
    cancelWa,
  };
}

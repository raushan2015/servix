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
import { serverApi } from '@/lib/api';

/** Queries and mutations for managing Hermes Agent's messaging gateway & platforms on mobile. */
export function useHermesMessagingController(serverId: string, enabled: boolean, waPairingId: string | null) {
  const qc = useQueryClient();
  const key = ['server', serverId, 'ai-agents', 'hermes', 'messaging'] as const;
  const hermesKey = ['server', serverId, 'ai-agents', 'hermes'] as const;

  const query = useQuery({
    queryKey: key,
    queryFn: () => serverApi<HermesMessagingOverview>(serverId, '/ai-agents/hermes/messaging'),
    enabled: Boolean(serverId && enabled),
    refetchInterval: (q) => (enabled && q.state.data?.gateway.running ? 10_000 : false),
  });

  const waQuery = useQuery({
    queryKey: ['server', serverId, 'ai-agents', 'hermes', 'whatsapp', waPairingId] as const,
    queryFn: () =>
      serverApi<HermesWhatsAppOnboardingStatus>(
        serverId,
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
      serverApi<HermesMessagingOverview>(serverId, '/ai-agents/hermes/messaging/gateway', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (next) => syncOverview(next),
  });

  const updatePlatform = useMutation({
    mutationFn: ({ platform, ...body }: UpdateHermesPlatformInput & { platform: string }) =>
      serverApi<HermesMessagingOverview>(serverId, `/ai-agents/hermes/messaging/platforms/${encodeURIComponent(platform)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    onSuccess: (next) => syncOverview(next),
  });

  const testPlatform = useMutation({
    mutationFn: (platform: string) =>
      serverApi<HermesMessagingActionResult>(serverId, `/ai-agents/hermes/messaging/platforms/${encodeURIComponent(platform)}/test`, {
        method: 'POST',
        body: '{}',
      }),
  });

  const installCatalog = useMutation({
    mutationFn: (name: string) =>
      serverApi<HermesMessagingActionResult>(serverId, `/ai-agents/hermes/messaging/catalog/${encodeURIComponent(name)}/install`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: (res) => {
      syncOverview(res.overview);
      void qc.invalidateQueries({ queryKey: key });
    },
  });

  const approvePairing = useMutation({
    mutationFn: (input: ApproveHermesPairingInput) =>
      serverApi<HermesMessagingActionResult>(serverId, '/ai-agents/hermes/messaging/pairing/approve', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (res) => {
      syncOverview(res.overview);
      void qc.invalidateQueries({ queryKey: key });
    },
  });

  const revokePairing = useMutation({
    mutationFn: (input: RevokeHermesPairingInput) =>
      serverApi<HermesMessagingActionResult>(serverId, '/ai-agents/hermes/messaging/pairing/revoke', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (res) => {
      syncOverview(res.overview);
      void qc.invalidateQueries({ queryKey: key });
    },
  });

  const startWa = useMutation({
    mutationFn: (input: StartHermesWhatsAppInput) =>
      serverApi<HermesWhatsAppOnboardingStatus>(serverId, '/ai-agents/hermes/messaging/whatsapp/onboarding/start', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  });

  const applyWa = useMutation({
    mutationFn: ({ pairingId, ...body }: ApplyHermesWhatsAppInput & { pairingId: string }) =>
      serverApi<HermesMessagingOverview>(
        serverId,
        `/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(pairingId)}/apply`,
        { method: 'POST', body: JSON.stringify(body) },
      ),
    onSuccess: (next) => syncOverview(next),
  });

  const cancelWa = useMutation({
    mutationFn: (pairingId: string) =>
      serverApi<{ ok: boolean }>(
        serverId,
        `/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(pairingId)}`,
        { method: 'DELETE' },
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

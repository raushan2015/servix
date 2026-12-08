'use client';

import type { AiAgentsOverview, HermesConfigOverview, HermesMessagingOverview, HermesWhatsAppOnboardingStatus, RuntimeTask } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** This server as the installer sees it, and every AI agent Servix can put on it. */
export const useAiAgents = (enabled = true) => useQuery({ queryKey: qk.aiAgents, queryFn: () => api<AiAgentsOverview>('/ai-agents'), staleTime: 60_000, enabled });

/** Managed Hermes Agent runtime configuration, active providers, backups, and per-user session count. */
export const useHermesConfig = (enabled = true) =>
  useQuery({ queryKey: qk.aiAgentHermes, queryFn: () => api<HermesConfigOverview>('/ai-agents/hermes'), staleTime: 30_000, enabled });

/** Managed Hermes Agent messaging gateway state, platforms, and pairing requests. */
export const useHermesMessaging = (enabled = true) =>
  useQuery({
    queryKey: qk.aiAgentHermesMessaging,
    queryFn: () => api<HermesMessagingOverview>('/ai-agents/hermes/messaging'),
    staleTime: 5_000,
    refetchInterval: (q) => (enabled && q.state.data?.gateway.running ? 10_000 : false),
    enabled,
  });

/** Polls an active WhatsApp Web QR pairing session while waiting for scan or completion. */
export const useHermesWhatsAppStatus = (pairingId: string | null) =>
  useQuery({
    queryKey: qk.aiAgentHermesWhatsApp(pairingId ?? ''),
    queryFn: () => api<HermesWhatsAppOnboardingStatus>(`/ai-agents/hermes/messaging/whatsapp/onboarding/${pairingId}`),
    enabled: !!pairingId,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return !s || s === 'starting' || s === 'installing' || s === 'waiting' ? 2000 : false;
    },
  });

/** An install or an update under way; polled while it runs. */
export const useInstallTask = (id: string | null) =>
  useQuery({
    queryKey: qk.aiAgentTask(id ?? ''),
    queryFn: () => api<RuntimeTask>(`/ai-agents/tasks/${id}`),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.state === 'running' || !q.state.data ? 1500 : false),
  });

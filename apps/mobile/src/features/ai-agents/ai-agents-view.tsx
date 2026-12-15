// Author: RAUSHAN KUMAR CHAUDHARY
import type { AiAgentsOverview, AiAgentTool, HermesConfigOverview, RuntimeTask } from '@servix/types';
import type { ConfigureHermesProviderInput, ResetHermesSessionsInput, SetHermesModelInput } from '@servix/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowUpCircle, CheckCircle2, Gauge, PackageCheck, RefreshCw, Terminal } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
} from '@/features/server-settings/shared';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useMobileServerApi } from '@/lib/use-server-api';
import { agentTheme } from './agent-themes';
import { AgentCard } from './components/agent-card';
import { AgentLimits } from './components/agent-limits';
import { HermesConfigSheet } from './components/hermes-config-sheet';
import { HermesMessagingSheet } from './components/hermes-messaging-sheet';
import { HermesRuntimeCard } from './components/hermes-runtime-card';

type FilterTab = 'all' | 'installed' | 'available';

export function AiAgentsView() {
  const router = useRouter();
  const qc = useQueryClient();
  const { server, serverId } = useCurrentServer();
  const { scopeId, api, can } = useMobileServerApi(serverId);
  const meQuery = useMe(serverId);
  const canManage =
    (!meQuery.data || hasPermission(meQuery.data, 'server:manage')) && can('ai:agents');
  const canOpenTerminal = can('terminal:access');

  const [prevScope, setPrevScope] = useState(scopeId);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [selectedTool, setSelectedTool] = useState<AiAgentTool | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<AiAgentTool | null>(null);
  const [confirmInstall, setConfirmInstall] = useState<{
    tools: string[];
    update: boolean;
    title: string;
    message: string;
    confirmLabel: string;
  } | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [configuringHermes, setConfiguringHermes] = useState(false);
  const [messagingHermes, setMessagingHermes] = useState(false);
  const [hermesError, setHermesError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [now, setNow] = useState(() => Date.now());

  if (prevScope !== scopeId) {
    setPrevScope(scopeId);
    setSelectedTool(null);
    setConfirmRemove(null);
    setConfirmInstall(null);
    setActiveTaskId(null);
    setConfiguringHermes(false);
    setMessagingHermes(false);
    setHermesError(null);
    setFeedback(null);
  }

  const agentsQuery = useQuery({
    queryKey: ['server', scopeId, 'ai-agents'],
    queryFn: () => api<AiAgentsOverview>('/ai-agents'),
    enabled: Boolean(serverId && canManage),
  });

  const hermesQuery = useQuery({
    queryKey: ['server', scopeId, 'ai-agents', 'hermes'],
    queryFn: () => api<HermesConfigOverview>('/ai-agents/hermes'),
    enabled: Boolean(serverId && canManage),
  });

  const taskQuery = useQuery({
    queryKey: ['server', scopeId, 'ai-agents', 'task', activeTaskId],
    queryFn: () => api<RuntimeTask>(`/ai-agents/tasks/${activeTaskId}`),
    enabled: Boolean(serverId && activeTaskId),
    refetchInterval: (q) => (q.state.data?.state === 'running' ? 2000 : false),
  });

  useEffect(() => {
    if (taskQuery.data?.state === 'done' || taskQuery.data?.state === 'failed') {
      void qc.invalidateQueries({ queryKey: ['server', scopeId, 'ai-agents'] });
      void qc.invalidateQueries({ queryKey: ['server', scopeId, 'ai-agents', 'hermes'] });
    }
  }, [taskQuery.data?.id, taskQuery.data?.state, qc, scopeId]);

  const effectiveNow = Math.max(now, agentsQuery.dataUpdatedAt || 0);

  const invalidateHermes = () => {
    void qc.invalidateQueries({ queryKey: ['server', scopeId, 'ai-agents'] });
    void qc.invalidateQueries({ queryKey: ['server', scopeId, 'ai-agents', 'hermes'] });
  };

  const refreshFresh = useMutation({
    mutationFn: () => api<AiAgentsOverview>('/ai-agents?fresh=true'),
    onSuccess: (freshData) => {
      qc.setQueryData(['server', scopeId, 'ai-agents'], freshData);
      void qc.invalidateQueries({ queryKey: ['server', scopeId, 'ai-agents', 'hermes'] });
      setNow(Date.now());
      setFeedback({ tone: 'ok', text: t('Checked latest versions for all AI agents.') });
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Refresh failed.'),
      }),
  });

  const installMutation = useMutation({
    mutationFn: (payload: { tools: string[]; update: boolean }) =>
      api<RuntimeTask>('/ai-agents/install', {
        method: 'POST',
        body: JSON.stringify(payload),
        targetResource: payload.tools.join(', '),
        remoteActionLabel: payload.update ? 'Update AI agents' : 'Install AI agents',
      }),
    onSuccess: (task) => {
      setConfirmInstall(null);
      setActiveTaskId(task.id);
      setSelectedTool(null);
      setFeedback({ tone: 'ok', text: t('Started: {title}', { title: task.title }) });
    },
    onError: (err) => {
      setConfirmInstall(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not start installation.'),
      });
    },
  });

  const signOutMutation = useMutation({
    mutationFn: (toolKey: string) =>
      api(`/ai-agents/${encodeURIComponent(toolKey)}/sign-out`, {
        method: 'POST',
        body: '{}',
        targetResource: toolKey,
        remoteActionLabel: `Sign out AI agent ${toolKey}`,
      }),
    onSuccess: () => {
      setSelectedTool(null);
      setFeedback({ tone: 'ok', text: t('Signed out of AI agent account.') });
      void qc.invalidateQueries({ queryKey: ['server', scopeId, 'ai-agents'] });
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Sign out failed.'),
      }),
  });

  const removeMutation = useMutation({
    mutationFn: (toolKey: string) =>
      api(`/ai-agents/${encodeURIComponent(toolKey)}`, {
        method: 'DELETE',
        targetResource: toolKey,
        remoteActionLabel: `Remove AI agent ${toolKey}`,
      }),
    onSuccess: () => {
      setConfirmRemove(null);
      setSelectedTool(null);
      setFeedback({ tone: 'ok', text: t('AI agent removed from server.') });
      void qc.invalidateQueries({ queryKey: ['server', scopeId, 'ai-agents'] });
    },
    onError: (err) => {
      setConfirmRemove(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not remove AI agent.'),
      });
    },
  });

  const configureHermesMutation = useMutation({
    mutationFn: (payload: ConfigureHermesProviderInput) =>
      api<HermesConfigOverview>('/ai-agents/hermes/providers', {
        method: 'POST',
        body: JSON.stringify(payload),
        targetResource: payload.provider,
        remoteActionLabel: `Configure Hermes provider ${payload.provider}`,
      }),
    onSuccess: (next) => {
      setHermesError(null);
      qc.setQueryData(['server', scopeId, 'ai-agents', 'hermes'], next);
      invalidateHermes();
      setFeedback({ tone: 'ok', text: t('Hermes provider saved.') });
    },
    onError: (err) => setHermesError(err instanceof Error ? err.message : t('Could not save Hermes provider.')),
  });

  const setHermesModelMutation = useMutation({
    mutationFn: (payload: SetHermesModelInput) =>
      api<HermesConfigOverview>('/ai-agents/hermes/model', {
        method: 'PATCH',
        body: JSON.stringify(payload),
        targetResource: payload.defaultModel,
        remoteActionLabel: 'Set Hermes default model',
      }),
    onSuccess: (next) => {
      setHermesError(null);
      qc.setQueryData(['server', scopeId, 'ai-agents', 'hermes'], next);
      invalidateHermes();
      setFeedback({ tone: 'ok', text: t('Hermes default model updated.') });
    },
    onError: (err) => setHermesError(err instanceof Error ? err.message : t('Could not update Hermes model.')),
  });

  const removeHermesProviderMutation = useMutation({
    mutationFn: (provider: string) =>
      api<HermesConfigOverview>(`/ai-agents/hermes/providers/${encodeURIComponent(provider)}`, {
        method: 'DELETE',
        targetResource: provider,
        remoteActionLabel: `Remove Hermes provider ${provider}`,
      }),
    onSuccess: (next) => {
      setHermesError(null);
      qc.setQueryData(['server', scopeId, 'ai-agents', 'hermes'], next);
      invalidateHermes();
    },
    onError: (err) => setHermesError(err instanceof Error ? err.message : t('Could not remove Hermes provider.')),
  });

  const resetHermesSessionsMutation = useMutation({
    mutationFn: (payload: ResetHermesSessionsInput) =>
      api<{ cleared: number }>('/ai-agents/hermes/sessions/reset', {
        method: 'POST',
        body: JSON.stringify(payload),
        targetResource: payload.scope ?? 'mine',
        remoteActionLabel: 'Reset Hermes sessions',
      }),
    onSuccess: (res) => {
      setHermesError(null);
      void qc.invalidateQueries({ queryKey: ['server', scopeId, 'ai-agents', 'hermes'] });
      setFeedback({ tone: 'ok', text: t('Cleared {count} Hermes chat sessions.', { count: res.cleared }) });
    },
    onError: (err) => setHermesError(err instanceof Error ? err.message : t('Could not reset Hermes sessions.')),
  });

  if (!canManage) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="ai-agents" title={t('AI Agents')} subtitle={server.name} />
        <View style={styles.centered}>
          <EmptyState
            title={t('Access restricted')}
            description={t('AI Agents requires the server:manage permission.')}
          />
        </View>
      </View>
    );
  }

  const data = agentsQuery.data;
  const tools = data?.tools ?? [];
  const hermesTool = tools.find((item) => item.key === 'hermes');
  const installedTools = tools.filter((item) => item.installed);
  const signedInCount = tools.filter((item) => item.installed && item.signedIn).length;
  const withLimitsCount = tools.filter((item) => (item.limits?.length ?? 0) > 0).length;
  const updatableTools = tools.filter((item) => item.updateAvailable);

  const visibleTools = tools.filter((item) => {
    if (filter === 'installed') return item.installed;
    if (filter === 'available') return !item.installed;
    return true;
  });

  const activeTool = selectedTool ? (tools.find((x) => x.key === selectedTool.key) ?? selectedTool) : null;

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="ai-agents" title={t('AI Agents')} subtitle={server.name} />
      <RemotePeerBanner />

      <SettingsSectionShell
        loading={agentsQuery.isPending && !data}
        error={agentsQuery.isError && !data ? agentsQuery.error : null}
        onRetry={() => void agentsQuery.refetch()}
        refreshing={agentsQuery.isRefetching || refreshFresh.isPending}
        onRefresh={() => refreshFresh.mutate()}
        feedback={feedback}
        onDismissFeedback={() => setFeedback(null)}
      >
        {data ? (
          <>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryPill, styles.emeraldPill]}>
                <CheckCircle2 size={13} color="#6ee7b7" />
                <Text style={[styles.summaryText, { color: '#6ee7b7' }]}>
                  {t('{count} signed in', { count: signedInCount })}
                </Text>
              </View>
              <View style={[styles.summaryPill, styles.skyPill]}>
                <PackageCheck size={13} color="#7dd3fc" />
                <Text style={[styles.summaryText, { color: '#7dd3fc' }]}>
                  {t('{installed}/{total} installed', { installed: installedTools.length, total: tools.length })}
                </Text>
              </View>
              {withLimitsCount > 0 ? (
                <View style={[styles.summaryPill, styles.fuchsiaPill]}>
                  <Gauge size={13} color="#f0abfc" />
                  <Text style={[styles.summaryText, { color: '#f0abfc' }]}>
                    {t('{count} with live limits', { count: withLimitsCount })}
                  </Text>
                </View>
              ) : null}
              {updatableTools.length > 0 ? (
                <View style={[styles.summaryPill, styles.amberPill]}>
                  <ArrowUpCircle size={13} color="#fcd34d" />
                  <Text style={[styles.summaryText, { color: '#fcd34d' }]}>
                    {t('{count} updates', { count: updatableTools.length })}
                  </Text>
                </View>
              ) : null}
            </View>

            <Card style={styles.actionsCard}>
              <Text style={sectionStyles.mutedText}>
                {`${data.server.os.name} · ${data.server.arch} · ${data.server.toolsDir}`}
              </Text>
              <View style={sectionStyles.rowActions}>
                <Button
                  label={t('Check Updates')}
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw size={13} color="#c4b5fd" />}
                  style={styles.checkBtn}
                  loading={refreshFresh.isPending}
                  onPress={() => refreshFresh.mutate()}
                />
                {updatableTools.length > 0 ? (
                  <Button
                    label={t('Update All ({count})', { count: updatableTools.length })}
                    size="sm"
                    icon={<ArrowUpCircle size={13} color={colors.white} />}
                    style={styles.updateAllBtn}
                    loading={installMutation.isPending}
                    onPress={() =>
                      setConfirmInstall({
                        tools: updatableTools.map((u) => u.key),
                        update: true,
                        title: t('Update {count} AI agents?', { count: updatableTools.length }),
                        message: t('Install updates for: {names}.', {
                          names: updatableTools.map((u) => u.name).join(', '),
                        }),
                        confirmLabel: t('Update All'),
                      })
                    }
                  />
                ) : null}
                {canOpenTerminal ? (
                  <Button
                    label={t('Terminal')}
                    size="sm"
                    variant="secondary"
                    icon={<Terminal size={13} color="#67e8f9" />}
                    style={styles.terminalBtn}
                    onPress={() => router.push(`/${serverId}/terminal` as never)}
                  />
                ) : null}
              </View>
            </Card>

            {taskQuery.data ? (
              <Card style={sectionStyles.cardPad}>
                <View style={sectionStyles.rowActions}>
                  <Text style={sectionStyles.sectionTitle}>{taskQuery.data.title}</Text>
                  <StatusPill
                    label={taskQuery.data.state}
                    tone={
                      taskQuery.data.state === 'done'
                        ? 'success'
                        : taskQuery.data.state === 'failed'
                          ? 'danger'
                          : 'warning'
                    }
                  />
                </View>
                {taskQuery.data.steps.map((step, idx) => (
                  <Text key={`${step.title}-${idx}`} style={sectionStyles.mutedText}>
                    {`• ${step.title}: ${step.state}${step.detail ? ` (${step.detail})` : ''}`}
                  </Text>
                ))}
                {taskQuery.data.log ? (
                  <Text style={sectionStyles.monoText} numberOfLines={8}>
                    {taskQuery.data.log.slice(-600)}
                  </Text>
                ) : null}
              </Card>
            ) : null}

            {hermesTool ? (
              <HermesRuntimeCard
                tool={hermesTool}
                config={hermesQuery.data}
                busy={installMutation.isPending || taskQuery.data?.state === 'running'}
                resetting={resetHermesSessionsMutation.isPending}
                onInstall={() =>
                  setConfirmInstall({
                    tools: ['hermes'],
                    update: false,
                    title: t('Enable Hermes Agent?'),
                    message: t('Install the managed Hermes Agent runtime isolated under servix-hermes on this server?'),
                    confirmLabel: t('Enable Hermes'),
                  })
                }
                onUpdate={() =>
                  setConfirmInstall({
                    tools: ['hermes'],
                    update: true,
                    title: t('Update Hermes Agent?'),
                    message: t('Back up HERMES_HOME and update Hermes Agent from GitHub stable releases?'),
                    confirmLabel: t('Update'),
                  })
                }
                onConfigure={() => {
                  setMessagingHermes(false);
                  setHermesError(null);
                  setConfiguringHermes(true);
                }}
                onMessaging={() => {
                  setConfiguringHermes(false);
                  setMessagingHermes(true);
                }}
                onResetSessions={() => resetHermesSessionsMutation.mutate({ scope: 'mine' })}
              />
            ) : null}

            <FilterPills<FilterTab>
              value={filter}
              onChange={setFilter}
              options={[
                { key: 'all', label: `${t('All')} (${tools.length})` },
                { key: 'installed', label: `${t('Installed')} (${installedTools.length})` },
                { key: 'available', label: `${t('Available')} (${tools.length - installedTools.length})` },
              ]}
            />

            <View style={styles.cardsList}>
              {visibleTools.map((tool) => (
                <AgentCard key={tool.key} tool={tool} now={effectiveNow} onPress={() => setSelectedTool(tool)} />
              ))}
            </View>
          </>
        ) : null}
      </SettingsSectionShell>

      <Sheet
        visible={Boolean(activeTool)}
        onClose={() => setSelectedTool(null)}
        title={activeTool?.name ?? t('AI Agent')}
      >
        {activeTool ? (
          <View style={sectionStyles.sheetStack}>
            <AgentLimits limits={activeTool.limits ?? []} now={effectiveNow} theme={agentTheme(activeTool.key)} />
            <Card padded={false}>
              <ListRow title={t('Vendor')} subtitle={activeTool.vendor} borderBottom />
              <ListRow
                title={t('Version')}
                subtitle={
                  activeTool.version
                    ? `${activeTool.version}${activeTool.latest ? ` (${t('Latest')}: ${activeTool.latest})` : ''}`
                    : t('Not installed')
                }
                borderBottom
              />
              {activeTool.account ? (
                <ListRow title={t('Account')} subtitle={activeTool.account} borderBottom />
              ) : null}
              <ListRow title={t('Billing')} subtitle={activeTool.billing || '—'} />
            </Card>
            <View style={sectionStyles.rowActions}>
              {activeTool.key === 'hermes' && activeTool.installed && !activeTool.broken ? (
                <Button
                  label={t('Configure Providers')}
                  size="sm"
                  onPress={() => {
                    setSelectedTool(null);
                    setHermesError(null);
                    setConfiguringHermes(true);
                  }}
                />
              ) : null}
              <Button
                label={
                  !activeTool.installed
                    ? t('Install')
                    : activeTool.broken
                      ? t('Repair')
                      : activeTool.updateAvailable
                        ? t('Update')
                        : t('Reinstall')
                }
                size="sm"
                loading={installMutation.isPending}
                onPress={() => {
                  const actionLabel = !activeTool.installed
                    ? t('Install')
                    : activeTool.broken
                      ? t('Repair')
                      : activeTool.updateAvailable
                        ? t('Update')
                        : t('Reinstall');
                  setConfirmInstall({
                    tools: [activeTool.key],
                    update: activeTool.installed,
                    title: t('{action} {name}?', {
                      action: actionLabel,
                      name: activeTool.name,
                    }),
                    message: t('{action} {name} ({vendor}) on this server?', {
                      action: actionLabel,
                      name: activeTool.name,
                      vendor: activeTool.vendor,
                    }),
                    confirmLabel: actionLabel,
                  });
                }}
              />
              {activeTool.installed && canOpenTerminal ? (
                <Button
                  label={t('Terminal')}
                  size="sm"
                  variant="secondary"
                  style={styles.terminalBtn}
                  onPress={() => {
                    setSelectedTool(null);
                    router.push(`/${serverId}/terminal` as never);
                  }}
                />
              ) : null}
              {activeTool.installed && !activeTool.server && activeTool.signedIn ? (
                <Button
                  label={t('Sign Out')}
                  size="sm"
                  variant="secondary"
                  loading={signOutMutation.isPending}
                  onPress={() => signOutMutation.mutate(activeTool.key)}
                />
              ) : null}
              {activeTool.installed && canOpenTerminal ? (
                <Button
                  label={t('Remove')}
                  size="sm"
                  variant="danger"
                  onPress={() => setConfirmRemove(activeTool)}
                />
              ) : null}
            </View>
          </View>
        ) : null}
      </Sheet>

      <HermesConfigSheet
        visible={configuringHermes}
        config={hermesQuery.data ?? null}
        savingProvider={configureHermesMutation.isPending}
        savingModel={setHermesModelMutation.isPending}
        removingProvider={removeHermesProviderMutation.isPending}
        resettingSessions={resetHermesSessionsMutation.isPending}
        error={hermesError}
        onClose={() => setConfiguringHermes(false)}
        onSaveProvider={async (payload) => {
          await configureHermesMutation.mutateAsync(payload);
        }}
        onSaveModel={async (payload) => {
          await setHermesModelMutation.mutateAsync(payload);
        }}
        onRemoveProvider={(provider) => removeHermesProviderMutation.mutate(provider)}
        onResetSessions={(payload) => resetHermesSessionsMutation.mutate(payload)}
      />

      <HermesMessagingSheet
        serverId={serverId}
        visible={messagingHermes}
        onClose={() => setMessagingHermes(false)}
        onFeedback={(tone, text) => setFeedback({ tone, text })}
      />

      <ConfirmSheet
        visible={Boolean(confirmInstall)}
        title={confirmInstall?.title ?? ''}
        message={confirmInstall?.message ?? ''}
        confirmLabel={confirmInstall?.confirmLabel ?? t('Install')}
        loading={installMutation.isPending}
        onCancel={() => setConfirmInstall(null)}
        onConfirm={() => {
          if (confirmInstall) {
            installMutation.mutate({ tools: confirmInstall.tools, update: confirmInstall.update });
          }
        }}
      />

      <ConfirmSheet
        visible={Boolean(confirmRemove)}
        title={t('Remove AI agent?')}
        message={t('Remove {name} from this server? You can reinstall it anytime.', {
          name: confirmRemove?.name ?? '',
        })}
        confirmLabel={t('Remove')}
        danger
        loading={removeMutation.isPending}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          if (confirmRemove) removeMutation.mutate(confirmRemove.key);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  emeraldPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  skyPill: {
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  fuchsiaPill: {
    backgroundColor: 'rgba(217, 70, 239, 0.14)',
    borderColor: 'rgba(232, 121, 249, 0.35)',
  },
  amberPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  summaryText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  actionsCard: {
    padding: spacing.md,
    gap: spacing.sm,
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  checkBtn: {
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    borderColor: 'rgba(167, 139, 250, 0.4)',
  },
  updateAllBtn: {
    backgroundColor: '#ea580c',
    borderColor: '#fb923c',
  },
  terminalBtn: {
    backgroundColor: 'rgba(6, 182, 212, 0.14)',
    borderColor: 'rgba(34, 211, 238, 0.4)',
  },
  cardsList: {
    gap: spacing.md,
  },
});

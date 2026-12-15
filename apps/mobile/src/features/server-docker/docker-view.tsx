// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Box,
  Database,
  Download,
  Layers,
  Network,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ListRow } from '@/components/list-row';
import { OfflineBanner } from '@/components/offline-banner';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { hasAreaAccess, hasPermission, useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { GaugeRingSvg } from '@/features/server/components/gauge-ring-svg';
import { useExecFileCommand } from '@/features/server-files/api/actions/use-file-actions';
import { useCurrentServer } from '@/features/servers/server-context';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useCheckImageUpdates } from './api/actions/use-check-image-updates';
import { useContainerAction } from './api/actions/use-container-action';
import {
  useCreateNetwork,
  useCreateVolume,
  useDockerPrune,
  usePullImage,
  useRemoveImage,
  useRemoveNetwork,
  useRemoveVolume,
  useRestartDockerEngine,
} from './api/actions/use-docker-manage';
import {
  useContainers,
  useDockerImages,
  useDockerNetworks,
  useDockerSummary,
  useDockerUpdates,
  useDockerVolumes,
} from './api/queries';
import { ContainerRow } from './components/container-row';
import { CreateContainerSheet } from './components/create-container-sheet';

type FilterKind = 'all' | 'running' | 'stopped';
type DockerTab = 'overview' | 'containers' | 'images' | 'volumes' | 'networks';

export interface DockerViewProps {
  serverId: string;
  initialTab?: DockerTab;
  onOpenContainer: (containerId: string) => void;
}

export function DockerView({
  serverId,
  initialTab = 'overview',
  onOpenContainer,
}: DockerViewProps) {
  const { server, activePeer, isRemotePeer, hasScope } = useCurrentServer();
  const [activeTab, setActiveTab] = useState<DockerTab>(initialTab);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKind>('all');

  const [createContainerOpen, setCreateContainerOpen] = useState(false);
  const [pullImageOpen, setPullImageOpen] = useState(false);
  const [pullImageName, setPullImageName] = useState('nginx:alpine');
  const [createVolOpen, setCreateVolOpen] = useState(false);
  const [newVolName, setNewVolName] = useState('');
  const [createNetOpen, setCreateNetOpen] = useState(false);
  const [newNetName, setNewNetName] = useState('');
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [dockerFeedback, setDockerFeedback] = useState<string | null>(null);

  const meQuery = useMe(serverId);
  const allowed = !meQuery.data || hasAreaAccess(meQuery.data, 'docker');
  const canOperate =
    hasPermission(meQuery.data, 'server:operate') && (!isRemotePeer || hasScope('docker:manage'));
  const canManage =
    (!meQuery.data || hasPermission(meQuery.data, 'server:manage')) &&
    (!isRemotePeer || hasScope('docker:manage'));
  const canInspectDetail =
    !isRemotePeer || (Boolean(activePeer?.supportsRemoteAdmin) && hasScope('docker:read'));

  const execInstallMutation = useExecFileCommand(serverId);

  const summaryQuery = useDockerSummary(serverId);
  const containersQuery = useContainers(serverId);
  const updatesQuery = useDockerUpdates(serverId);
  const imagesQuery = useDockerImages(serverId, activeTab === 'images');
  const volumesQuery = useDockerVolumes(serverId, activeTab === 'volumes');
  const networksQuery = useDockerNetworks(serverId, activeTab === 'networks');

  const actionMutation = useContainerAction(serverId);
  const checkUpdatesMutation = useCheckImageUpdates(serverId);
  const pullMutation = usePullImage(serverId);
  const removeImageMutation = useRemoveImage(serverId);
  const createVolMutation = useCreateVolume(serverId);
  const removeVolMutation = useRemoveVolume(serverId);
  const createNetMutation = useCreateNetwork(serverId);
  const removeNetMutation = useRemoveNetwork(serverId);
  const pruneMutation = useDockerPrune(serverId);
  const restartEngineMutation = useRestartDockerEngine(serverId);

  const filtered = useMemo(() => {
    const list = containersQuery.data ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((c) => {
      if (filter === 'running' && c.state !== 'running') return false;
      if (filter === 'stopped' && c.state === 'running') return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.image.toLowerCase().includes(q);
    });
  }, [containersQuery.data, filter, search]);

  const liveMetrics = useMemo(() => {
    const list = containersQuery.data ?? [];
    let cpuSum = 0;
    let memSum = 0;
    for (const c of list) {
      if (c.cpuPct != null) cpuSum += c.cpuPct;
      if (c.memUsed != null) memSum += c.memUsed;
    }
    const memTotal = summaryQuery.data?.engine.memTotal ?? 8 * 1024 ** 3;
    const memPct = memTotal > 0 ? Math.min(100, Math.round((memSum / memTotal) * 100)) : 0;
    return {
      cpuPct: Math.min(100, Math.round(cpuSum)),
      memPct,
      memSum,
      memTotal,
    };
  }, [containersQuery.data, summaryQuery.data]);

  if (!allowed) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="docker" title={t('Docker')} />
        <View style={styles.content}>
          <ErrorState
            title={t('Access restricted')}
            message={t('Your role does not allow this')}
          />
        </View>
      </View>
    );
  }

  const summary = summaryQuery.data;
  const dockerNotInstalled =
    (summary && !summary.engine.running && !summary.engine.version) ||
    (containersQuery.isError && !containersQuery.data && !summary?.engine.running);
  const dockerStopped = Boolean(summary && !summary.engine.running && summary.engine.version);

  if (dockerNotInstalled || dockerStopped) {
    return (
      <View style={styles.screen}>
        <AppHeader
          activeNav="docker"
          title={t('Docker')}
          subtitle={server.name}
          badge={
            <View style={styles.headerBadge}>
              <Layers size={15} color={colors.brand2} />
            </View>
          }
        />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card style={styles.statusCard}>
            <Text style={styles.unavailableTitle}>
              {dockerStopped
                ? t('Docker daemon is stopped')
                : t('Docker is not installed')}
            </Text>
            <Text style={styles.unavailableMessage}>
              {dockerStopped
                ? t('Docker ({version}) is installed on {server}, but the service is not running.', {
                    version: summary?.engine.version ?? '',
                    server: server.name,
                  })
                : t('Docker is not installed on {server}. Install Docker to manage containers, images, volumes, and networks.', {
                    server: server.name,
                  })}
            </Text>
            {installFeedback ? (
              <Text style={styles.feedbackOutput}>{installFeedback}</Text>
            ) : null}
            <View style={styles.unavailableActions}>
              {canManage ? (
                dockerStopped ? (
                  <Button
                    label={t('Start Docker')}
                    loading={restartEngineMutation.isPending}
                    onPress={() => {
                      setInstallFeedback(null);
                      restartEngineMutation.mutate(undefined, {
                        onSuccess: () => {
                          setInstallFeedback(t('Docker daemon started.'));
                          void summaryQuery.refetch();
                          void containersQuery.refetch();
                        },
                        onError: (err) =>
                          setInstallFeedback(
                            err instanceof Error ? err.message : t('Could not start Docker.'),
                          ),
                      });
                    }}
                  />
                ) : (
                  <Button
                    label={t('Install Docker')}
                    loading={execInstallMutation.isPending}
                    onPress={() => {
                      setInstallFeedback(t('Installing Docker… this may take a minute.'));
                      execInstallMutation.mutate(
                        {
                          cwd: '/root',
                          command: 'curl -fsSL https://get.docker.com | sh && systemctl enable --now docker',
                        },
                        {
                          onSuccess: (res) => {
                            setInstallFeedback(
                              res.exitCode === 0
                                ? t('Docker installed and started.')
                                : res.output || t('Docker install exited with code {code}', { code: res.exitCode ?? 1 }),
                            );
                            void summaryQuery.refetch();
                            void containersQuery.refetch();
                          },
                          onError: (err) =>
                            setInstallFeedback(
                              err instanceof Error ? err.message : t('Could not install Docker.'),
                            ),
                        },
                      );
                    }}
                  />
                )
              ) : null}
              <Button
                label={t('Refresh')}
                variant="secondary"
                onPress={() => {
                  void summaryQuery.refetch();
                  void containersQuery.refetch();
                }}
              />
            </View>
          </Card>
        </ScrollView>
      </View>
    );
  }

  if (containersQuery.isPending && !containersQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="docker" title={t('Docker')} />
        <View style={styles.content}>
          <Skeleton height={64} />
          <Skeleton height={90} />
          <Skeleton height={90} />
          <Skeleton height={90} />
        </View>
      </View>
    );
  }

  if (containersQuery.isError && !containersQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="docker" title={t('Docker')} />
        <View style={styles.content}>
          <ErrorState
            title={t('Could not load containers')}
            message={
              containersQuery.error instanceof Error
                ? containersQuery.error.message
                : t('Request failed')
            }
            onRetry={() => void containersQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <AppHeader
        activeNav="docker"
        title={t('Docker')}
        subtitle={activePeer?.displayName ?? server.name}
        badge={
          <View style={styles.headerBadge}>
            <Layers size={15} color={colors.brand2} />
          </View>
        }
        rightSlot={
          canManage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Create Container')}
              onPress={() => setCreateContainerOpen(true)}
              style={styles.headerIconBtn}
            >
              <Plus size={18} color={colors.white} />
            </Pressable>
          ) : null
        }
      />

      <OfflineBanner lastUpdatedAt={containersQuery.dataUpdatedAt} />
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.xs }}>
        <RemotePeerBanner />
      </View>

      {dockerFeedback ? (
        <View style={styles.dockerFeedbackBar}>
          <Text style={styles.dockerFeedbackText}>{dockerFeedback}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Dismiss')}
            onPress={() => setDockerFeedback(null)}
          >
            <Text style={styles.dockerFeedbackDismiss}>✕</Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={containersQuery.isRefetching}
            onRefresh={() => {
              void summaryQuery.refetch();
              void containersQuery.refetch();
              void updatesQuery.refetch();
              if (activeTab === 'images') void imagesQuery.refetch();
              if (activeTab === 'volumes') void volumesQuery.refetch();
              if (activeTab === 'networks') void networksQuery.refetch();
            }}
          />
        }
      >
        {activeTab !== 'overview' ? (
          <Button
            label={t('Back to Overview')}
            size="sm"
            variant="secondary"
            onPress={() => setActiveTab('overview')}
          />
        ) : null}

        {/* 4 Top Coloured KPI Cards */}
        {summary ? (
          <View style={styles.kpiRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setActiveTab('containers')}
              style={[
                styles.kpiCard,
                { borderColor: '#1d4d8c', backgroundColor: '#0a1c36' },
              ]}
            >
              <Box size={15} color={colors.brand2} />
              <Text style={styles.kpiLabel}>{t('Containers')}</Text>
              <Text style={styles.kpiVal}>{summary.containers.total}</Text>
              <Text style={[styles.kpiSub, { color: colors.green }]}>
                {summary.containers.running} {t('Running')}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setActiveTab('images')}
              style={[
                styles.kpiCard,
                { borderColor: '#4a3394', backgroundColor: '#171130' },
              ]}
            >
              <Layers size={15} color={colors.purple} />
              <Text style={styles.kpiLabel}>{t('Images')}</Text>
              <Text style={styles.kpiVal}>{summary.images.count}</Text>
              <Text style={styles.kpiSub}>{bytes(summary.images.size)}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setActiveTab('volumes')}
              style={[
                styles.kpiCard,
                { borderColor: '#195e73', backgroundColor: '#09222c' },
              ]}
            >
              <Database size={15} color={colors.cyan} />
              <Text style={styles.kpiLabel}>{t('Volumes')}</Text>
              <Text style={styles.kpiVal}>{summary.volumes.count}</Text>
              <Text style={styles.kpiSub}>{bytes(summary.volumes.size)}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setActiveTab('networks')}
              style={[
                styles.kpiCard,
                { borderColor: '#4c2882', backgroundColor: '#19102c' },
              ]}
            >
              <Network size={15} color="#c084fc" />
              <Text style={styles.kpiLabel}>{t('Networks')}</Text>
              <Text style={styles.kpiVal}>{summary.networks.count}</Text>
              <Text style={styles.kpiSub}>
                {summary.networks.connected} {t('active')}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Docker Engine + Quick Actions on Overview Tab */}
        {activeTab === 'overview' && summary ? (
          <>
            <Card style={styles.engineCard}>
              <View style={styles.engineHeader}>
                <View>
                  <Text style={styles.cardTitle}>{t('Docker Engine')}</Text>
                  <View style={styles.engineStatusRow}>
                    <View
                      style={[
                        styles.stateDot,
                        {
                          backgroundColor: summary.engine.running
                            ? colors.green
                            : colors.red,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.engineStatusText,
                        {
                          color: summary.engine.running
                            ? colors.green
                            : colors.red,
                        },
                      ]}
                    >
                      {summary.engine.running ? t('Running') : t('Stopped')}
                    </Text>
                  </View>
                </View>
                <Text style={styles.versionText}>
                  {summary.engine.version ? `v${summary.engine.version}` : ''}
                </Text>
              </View>

              <View style={styles.ringsRow}>
                <View style={styles.ringCol}>
                  <GaugeRingSvg
                    pct={liveMetrics.cpuPct}
                    color={colors.green}
                    label={t('CPU')}
                    size={54}
                  />
                  <Text style={styles.ringLabel}>{t('CPU')}</Text>
                </View>
                <View style={styles.ringCol}>
                  <GaugeRingSvg
                    pct={liveMetrics.memPct}
                    color={colors.brand}
                    label={t('Memory')}
                    size={54}
                  />
                  <Text style={styles.ringLabel}>{t('Memory')}</Text>
                  <Text style={styles.ringSub}>
                    {bytes(liveMetrics.memSum)} / {bytes(liveMetrics.memTotal)}
                  </Text>
                </View>
                <View style={styles.ringCol}>
                  <GaugeRingSvg
                    pct={Math.min(
                      100,
                      Math.round(
                        ((summary.images.size + summary.volumes.size) /
                          (64 * 1024 ** 3)) *
                          100,
                      ),
                    )}
                    color={colors.amber}
                    label={t('Disk')}
                    size={54}
                  />
                  <Text style={styles.ringLabel}>{t('Disk (Docker)')}</Text>
                  <Text style={styles.ringSub}>
                    {bytes(summary.images.size + summary.volumes.size)}
                  </Text>
                </View>
              </View>
            </Card>

            <Card style={styles.quickCard}>
              <Text style={styles.cardTitle}>{t('Quick Actions')}</Text>
              <View style={styles.quickGrid}>
                {canManage ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setCreateContainerOpen(true)}
                      style={styles.quickBtn}
                    >
                      <Plus size={16} color={colors.brand2} />
                      <Text style={styles.quickBtnText}>{t('Create Container')}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setPullImageOpen(true)}
                      style={styles.quickBtn}
                    >
                      <Download size={16} color={colors.brand2} />
                      <Text style={styles.quickBtnText}>{t('Pull Image')}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => pruneMutation.mutate('containers')}
                      style={styles.quickBtn}
                    >
                      <Trash2 size={16} color={colors.amber} />
                      <Text style={styles.quickBtnText}>{t('Prune Unused')}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => restartEngineMutation.mutate()}
                      style={styles.quickBtn}
                    >
                      <RotateCw size={16} color={colors.green} />
                      <Text style={styles.quickBtnText}>{t('Restart Docker')}</Text>
                    </Pressable>
                  </>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('containers')}
                  style={styles.quickBtn}
                >
                  <Box size={16} color={colors.brand2} />
                  <Text style={styles.quickBtnText}>{t('Containers')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('images')}
                  style={styles.quickBtn}
                >
                  <Layers size={16} color={colors.purple} />
                  <Text style={styles.quickBtnText}>{t('Images')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('volumes')}
                  style={styles.quickBtn}
                >
                  <Database size={16} color={colors.cyan} />
                  <Text style={styles.quickBtnText}>{t('Volumes')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('networks')}
                  style={styles.quickBtn}
                >
                  <Network size={16} color="#c084fc" />
                  <Text style={styles.quickBtnText}>{t('Networks')}</Text>
                </Pressable>
              </View>
            </Card>
          </>
        ) : null}

        {/* Containers List (Shown on both Overview and Containers tab) */}
        {activeTab === 'overview' || activeTab === 'containers' ? (
          <>
            <View style={styles.toolbar}>
              <TextField
                placeholder={t('Search containers…')}
                accessibilityLabel={t('Search containers')}
                value={search}
                onChangeText={setSearch}
              />

              <View style={styles.filterBar}>
                <View style={styles.filterTabs}>
                  {(['all', 'running', 'stopped'] as const).map((f) => (
                    <Pressable
                      key={f}
                      accessibilityRole="button"
                      onPress={() => setFilter(f)}
                      style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
                    >
                      <Text
                        style={[
                          styles.filterText,
                          filter === f && styles.filterTextActive,
                        ]}
                      >
                        {f === 'all'
                          ? t('All')
                          : f === 'running'
                            ? t('Running')
                            : t('Stopped')}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {canOperate ? (
                  <Button
                    label={
                      updatesQuery.data?.checking || checkUpdatesMutation.isPending
                        ? t('Checking…')
                        : t('Check updates')
                    }
                    variant="secondary"
                    size="sm"
                    loading={
                      updatesQuery.data?.checking || checkUpdatesMutation.isPending
                    }
                    onPress={() => checkUpdatesMutation.mutate()}
                  />
                ) : null}
              </View>
            </View>

            {filtered.length === 0 ? (
              <EmptyState
                title={t('No containers found')}
                description={
                  search
                    ? t('No container matches your search.')
                    : t('There are no Docker containers in this view.')
                }
              />
            ) : (
              <View style={styles.list}>
                {filtered.map((item) => (
                  <ContainerRow
                    key={item.id}
                    container={item}
                    canOperate={canOperate}
                    busyAction={actionMutation.isPending}
                    onPress={() => {
                      if (canInspectDetail) onOpenContainer(item.id);
                    }}
                    onAction={(action) => {
                      if (canOperate) actionMutation.mutate({ id: item.id, name: item.name, action });
                    }}
                  />
                ))}
              </View>
            )}
          </>
        ) : null}

        {/* Images Tab */}
        {activeTab === 'images' ? (
          <View style={styles.list}>
            {canManage ? (
              <Button
                label={t('Pull Image')}
                size="sm"
                onPress={() => setPullImageOpen(true)}
              />
            ) : null}
            <Card padded={false}>
              {(imagesQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyPad}>
                  <Text style={styles.mutedText}>{t('No Docker images found.')}</Text>
                </View>
              ) : (
                (imagesQuery.data ?? []).map((img, idx) => (
                  <ListRow
                    key={img.id}
                    title={`${img.repository}:${img.tag}`}
                    subtitle={`${bytes(img.size)} · ${img.containers} ${t('containers')}`}
                    borderBottom={idx < (imagesQuery.data?.length ?? 0) - 1}
                    trailing={
                      canManage ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            removeImageMutation.mutate({ id: img.id, force: false })
                          }
                        >
                          <Trash2 size={15} color={colors.red} />
                        </Pressable>
                      ) : null
                    }
                  />
                ))
              )}
            </Card>
          </View>
        ) : null}

        {/* Volumes Tab */}
        {activeTab === 'volumes' ? (
          <View style={styles.list}>
            {canManage ? (
              <Button
                label={t('Create Volume')}
                size="sm"
                onPress={() => setCreateVolOpen(true)}
              />
            ) : null}
            <Card padded={false}>
              {(volumesQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyPad}>
                  <Text style={styles.mutedText}>{t('No Docker volumes found.')}</Text>
                </View>
              ) : (
                (volumesQuery.data ?? []).map((vol, idx) => (
                  <ListRow
                    key={vol.name}
                    title={vol.name}
                    subtitle={`${vol.driver}${vol.size != null ? ` · ${bytes(vol.size)}` : ''} · ${vol.usedBy.length} ${t('in use')}`}
                    borderBottom={idx < (volumesQuery.data?.length ?? 0) - 1}
                    trailing={
                      canManage ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => removeVolMutation.mutate(vol.name)}
                        >
                          <Trash2 size={15} color={colors.red} />
                        </Pressable>
                      ) : null
                    }
                  />
                ))
              )}
            </Card>
          </View>
        ) : null}

        {/* Networks Tab */}
        {activeTab === 'networks' ? (
          <View style={styles.list}>
            {canManage ? (
              <Button
                label={t('Create Network')}
                size="sm"
                onPress={() => setCreateNetOpen(true)}
              />
            ) : null}
            <Card padded={false}>
              {(networksQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyPad}>
                  <Text style={styles.mutedText}>{t('No Docker networks found.')}</Text>
                </View>
              ) : (
                (networksQuery.data ?? []).map((net, idx) => (
                  <ListRow
                    key={net.id}
                    title={net.name}
                    subtitle={`${net.driver}${net.subnet ? ` · ${net.subnet}` : ''} · ${net.containers} ${t('containers')}`}
                    borderBottom={idx < (networksQuery.data?.length ?? 0) - 1}
                    trailing={
                      canManage &&
                      net.name !== 'bridge' &&
                      net.name !== 'host' &&
                      net.name !== 'none' ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => removeNetMutation.mutate(net.name)}
                        >
                          <Trash2 size={15} color={colors.red} />
                        </Pressable>
                      ) : null
                    }
                  />
                ))
              )}
            </Card>
          </View>
        ) : null}
      </ScrollView>

      {/* Floating + Create Container Button */}
      {canManage && (activeTab === 'overview' || activeTab === 'containers') ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setCreateContainerOpen(true)}
          style={styles.fabBtn}
        >
          <Plus size={14} color={colors.white} />
          <Text style={styles.fabText}>{t('Create Container')}</Text>
        </Pressable>
      ) : null}

      {/* Create Container Wizard Sheet */}
      <CreateContainerSheet
        visible={createContainerOpen}
        serverId={serverId}
        onClose={() => setCreateContainerOpen(false)}
        onCreated={(name) => {
          setDockerFeedback(t('Created container "{name}"', { name }));
          setActiveTab('containers');
          void containersQuery.refetch();
          void summaryQuery.refetch();
        }}
      />

      {/* Pull Image Sheet */}
      <Sheet
        visible={pullImageOpen}
        onClose={() => setPullImageOpen(false)}
        title={t('Pull Docker Image')}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Image (repository:tag)')}
            placeholder="redis:7-alpine"
            value={pullImageName}
            onChangeText={setPullImageName}
          />
          <Button
            label={t('Pull Image')}
            loading={pullMutation.isPending}
            disabled={!pullImageName.trim()}
            onPress={() => {
              pullMutation.mutate(pullImageName.trim(), {
                onSuccess: () => setPullImageOpen(false),
              });
            }}
          />
        </View>
      </Sheet>

      {/* Create Volume Sheet */}
      <Sheet
        visible={createVolOpen}
        onClose={() => setCreateVolOpen(false)}
        title={t('Create Volume')}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Volume Name')}
            placeholder="app_data"
            value={newVolName}
            onChangeText={setNewVolName}
          />
          <Button
            label={t('Create Volume')}
            loading={createVolMutation.isPending}
            disabled={!newVolName.trim()}
            onPress={() => {
              createVolMutation.mutate(newVolName.trim(), {
                onSuccess: () => {
                  setNewVolName('');
                  setCreateVolOpen(false);
                },
              });
            }}
          />
        </View>
      </Sheet>

      {/* Create Network Sheet */}
      <Sheet
        visible={createNetOpen}
        onClose={() => setCreateNetOpen(false)}
        title={t('Create Network')}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Network Name')}
            placeholder="app_net"
            value={newNetName}
            onChangeText={setNewNetName}
          />
          <Button
            label={t('Create Network')}
            loading={createNetMutation.isPending}
            disabled={!newNetName.trim()}
            onPress={() => {
              createNetMutation.mutate(
                { name: newNetName.trim(), driver: 'bridge' },
                {
                  onSuccess: () => {
                    setNewNetName('');
                    setCreateNetOpen(false);
                  },
                },
              );
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.sm,
    gap: spacing.sm,
    paddingBottom: 64,
  },
  headerBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    backgroundColor: colors.navPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtn: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 6,
  },
  kpiCard: {
    flex: 1,
    borderRadius: radii.card,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  kpiLabel: {
    color: colors.ink2,
    fontSize: 9.5,
    fontWeight: '600',
  },
  kpiVal: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  kpiSub: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '600',
  },
  engineCard: {
    gap: spacing.sm,
  },
  engineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  engineStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  stateDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  engineStatusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  versionText: {
    color: colors.ink2,
    fontSize: 11,
    fontFamily: 'monospace',
  },
  ringsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    paddingVertical: 2,
  },
  ringCol: {
    alignItems: 'center',
    gap: 3,
  },
  ringLabel: {
    color: colors.ink2,
    fontSize: 10,
    fontWeight: '600',
  },
  ringSub: {
    color: colors.muted,
    fontSize: 9,
  },
  quickCard: {
    gap: spacing.xs,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickBtn: {
    width: '23%',
    flexGrow: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickBtnText: {
    color: colors.ink,
    fontSize: 9.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  toolbar: {
    gap: 6,
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: colors.panel2,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 2,
    gap: 2,
  },
  filterBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  filterBtnActive: {
    backgroundColor: colors.purpleDeep,
  },
  filterText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.white,
  },
  list: {
    gap: 6,
  },
  emptyPad: {
    padding: spacing.md,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 11.5,
  },
  fabBtn: {
    position: 'absolute',
    right: 12,
    bottom: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.purpleDeep,
    borderWidth: 1,
    borderColor: colors.purple,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  fabText: {
    color: colors.white,
    fontSize: 11.5,
    fontWeight: '700',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 6,
    paddingHorizontal: spacing.xs,
    backgroundColor: colors.topbar,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  bottomTab: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  bottomTabActive: {
    backgroundColor: '#1b143b',
  },
  bottomTabLabel: {
    color: colors.muted,
    fontSize: 9.5,
    fontWeight: '600',
  },
  bottomTabLabelActive: {
    color: colors.white,
    fontWeight: '700',
  },
  sheetStack: {
    gap: spacing.sm,
  },
  statusCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  unavailableTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  unavailableMessage: {
    color: colors.ink2,
    fontSize: 12.5,
    lineHeight: 18,
  },
  feedbackOutput: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 11.5,
    backgroundColor: colors.panel2,
    padding: spacing.sm,
    borderRadius: radii.sm,
  },
  unavailableActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  dockerFeedbackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: colors.green,
  },
  dockerFeedbackText: {
    flex: 1,
    color: colors.green,
    fontSize: 12.5,
    fontWeight: '600',
  },
  dockerFeedbackDismiss: {
    color: colors.green,
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
});

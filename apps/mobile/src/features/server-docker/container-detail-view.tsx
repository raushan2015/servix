// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { copyToClipboard } from '@/lib/clipboard';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Box,
  Edit3,
  Play,
  RefreshCw,
  Terminal,
  Trash2,
} from 'lucide-react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ErrorState } from '@/components/error-state';
import { ListRow } from '@/components/list-row';
import { Section } from '@/components/section';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { SparklineSvg } from '@/features/server/components/sparkline-svg';
import { bytes, dateTime } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useContainerAction } from './api/actions/use-container-action';
import {
  useExecInContainer,
  useUpdateContainer,
} from './api/actions/use-docker-manage';
import { useRemoveContainer } from './api/actions/use-remove-container';
import { useUpdateContainerImage } from './api/actions/use-update-container-image';
import { useContainer, useContainerLogs } from './api/queries';
import { containerStateTone } from './components/container-row';

const LOG_TAILS = [100, 250, 500] as const;
const DETAIL_TABS = [
  { key: 'overview', label: tk('Overview') },
  { key: 'logs', label: tk('Logs') },
  { key: 'console', label: tk('Console') },
  { key: 'stats', label: tk('Stats') },
  { key: 'files', label: tk('Mounts') },
] as const;

type DetailTab = (typeof DETAIL_TABS)[number]['key'];

export interface ContainerDetailViewProps {
  serverId: string;
  containerId: string;
  onRemoved?: () => void;
}

export function ContainerDetailView({
  serverId,
  containerId,
  onRemoved,
}: ContainerDetailViewProps) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [tail, setTail] = useState<number>(250);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editRestart, setEditRestart] = useState<
    'no' | 'always' | 'unless-stopped' | 'on-failure'
  >('unless-stopped');

  const [execInput, setExecInput] = useState('ls -la');
  const [execOutput, setExecOutput] = useState<string>('');

  const { isRemotePeer, hasScope } = useOptionalCurrentServer() ?? { isRemotePeer: false, hasScope: () => true };
  const meQuery = useMe(serverId);
  const canOperate =
    hasPermission(meQuery.data, 'server:operate') && (!isRemotePeer || hasScope('docker:manage'));
  const canManage =
    hasPermission(meQuery.data, 'server:manage') && (!isRemotePeer || hasScope('docker:manage'));
  const canConsole =
    hasPermission(meQuery.data, 'server:manage') && (!isRemotePeer || hasScope('docker:console'));

  const containerQuery = useContainer(serverId, containerId);
  const logsQuery = useContainerLogs(serverId, containerId, tail);
  const actionMutation = useContainerAction(serverId);
  const removeMutation = useRemoveContainer(serverId);
  const updateImageMutation = useUpdateContainerImage(serverId);
  const updateContainerMutation = useUpdateContainer(serverId);
  const execMutation = useExecInContainer(serverId);

  if (containerQuery.isPending && !containerQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="containers" title={t('Container')} />
        <View style={styles.content}>
          <Skeleton height={100} />
          <Skeleton height={120} />
          <Skeleton height={180} />
        </View>
      </View>
    );
  }

  if (containerQuery.isError || !containerQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="containers" title={t('Container')} />
        <View style={styles.content}>
          <ErrorState
            title={t('Could not load container')}
            message={
              containerQuery.error instanceof Error
                ? containerQuery.error.message
                : t('Container not found')
            }
            onRetry={() => void containerQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const c = containerQuery.data;
  const cpuHistory = (c.history ?? []).map((h) => h.cpu);
  const memHistory = (c.history ?? []).map((h) => h.mem);
  const isRunning = c.state === 'running';
  const isPaused = c.state === 'paused';

  const handleRunExec = () => {
    const cmd = execInput.trim();
    if (!cmd) return;
    execMutation.mutate(
      { id: c.id, command: cmd },
      {
        onSuccess: (res) => {
          setExecOutput(
            `$ ${cmd}\n${res.output || t('(Exit code {code})', { code: res.exitCode ?? 0 })}`,
          );
        },
        onError: (err) => {
          setExecOutput(
            `$ ${cmd}\n${err instanceof Error ? err.message : t('Command failed')}`,
          );
        },
      },
    );
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        showBack
        activeNav="containers"
        title={c.name}
        subtitle={`${c.state} (${c.status})`}
        badge={
          <View style={styles.headerBadge}>
            <Box size={14} color={colors.purple} />
          </View>
        }
      />

      {/* 5 Top Mode Tabs */}
      <View style={styles.topTabsBar}>
        {DETAIL_TABS.map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              onPress={() => setTab(item.key)}
              style={[styles.topTabBtn, active && styles.topTabBtnActive]}
            >
              <Text style={[styles.topTabText, active && styles.topTabTextActive]}>
                {t(item.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={containerQuery.isRefetching}
            onRefresh={() => {
              void containerQuery.refetch();
              void logsQuery.refetch();
            }}
          />
        }
      >
        {/* Hero Card */}
        <Card style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.titles}>
              <Text style={styles.name}>{c.name}</Text>
              <Text style={styles.image}>image: {c.image}</Text>
            </View>
            <StatusPill label={c.state} tone={containerStateTone(c.state)} />
          </View>

          {canOperate ? (
            <View style={styles.actionsRow}>
              {!isRunning && !isPaused ? (
                <Button
                  label={t('Start')}
                  size="sm"
                  loading={actionMutation.isPending}
                  onPress={() => actionMutation.mutate({ id: c.id, action: 'start' })}
                />
              ) : null}
              {isRunning ? (
                <>
                  <Button
                    label={t('Restart')}
                    size="sm"
                    variant="secondary"
                    loading={actionMutation.isPending}
                    onPress={() => actionMutation.mutate({ id: c.id, action: 'restart' })}
                  />
                  <Button
                    label={t('Stop')}
                    size="sm"
                    variant="danger"
                    loading={actionMutation.isPending}
                    onPress={() => actionMutation.mutate({ id: c.id, action: 'stop' })}
                  />
                  <Button
                    label={t('Pause')}
                    size="sm"
                    variant="ghost"
                    loading={actionMutation.isPending}
                    onPress={() => actionMutation.mutate({ id: c.id, action: 'pause' })}
                  />
                </>
              ) : null}
              {isPaused ? (
                <Button
                  label={t('Unpause')}
                  size="sm"
                  loading={actionMutation.isPending}
                  onPress={() => actionMutation.mutate({ id: c.id, action: 'unpause' })}
                />
              ) : null}
            </View>
          ) : null}
        </Card>

        {tab === 'overview' ? (
          <>
            {/* Container Information */}
            <Card padded={false}>
              <View style={styles.cardTitlePad}>
                <Text style={styles.cardSectionTitle}>{t('Container Information')}</Text>
              </View>
              <ListRow title={t('ID')} subtitle={c.shortId} borderBottom />
              <ListRow title={t('Image')} subtitle={c.image} borderBottom />
              <ListRow title={t('Created')} subtitle={dateTime(c.createdAt)} borderBottom />
              <ListRow title={t('Status')} subtitle={c.status} borderBottom />
              <ListRow
                title={t('Restart Policy')}
                subtitle={c.restartPolicy || 'no'}
              />
            </Card>

            {/* Resource Usage (Live) */}
            <Card style={styles.card}>
              <Text style={styles.cardSectionTitle}>{t('Resource Usage (Live)')}</Text>
              <View style={styles.statsRow}>
                <View style={styles.statCol}>
                  <Text style={styles.statLabel}>{t('CPU')}</Text>
                  <Text style={[styles.statVal, { color: colors.green }]}>
                    {c.cpuPct != null ? `${c.cpuPct.toFixed(1)}%` : '0.0%'}
                  </Text>
                  <SparklineSvg
                    values={cpuHistory}
                    max={100}
                    color={colors.green}
                    label={t('CPU Usage')}
                  />
                </View>
                <View style={styles.statCol}>
                  <Text style={styles.statLabel}>{t('Memory')}</Text>
                  <Text style={[styles.statVal, { color: colors.brand2 }]}>
                    {bytes(c.memUsed)}
                    {c.memLimit ? ` / ${bytes(c.memLimit)}` : ''}
                  </Text>
                  <SparklineSvg
                    values={memHistory}
                    color={colors.brand}
                    label={t('Memory Usage')}
                  />
                </View>
              </View>
            </Card>

            {/* Configuration Summary */}
            <Card padded={false}>
              <View style={styles.cardTitlePad}>
                <Text style={styles.cardSectionTitle}>{t('Configuration')}</Text>
              </View>
              <ListRow
                title={t('Ports')}
                subtitle={
                  c.ports.length > 0 ? c.ports.join(', ') : t('No published ports')
                }
                borderBottom
              />
              <ListRow
                title={t('Volumes')}
                subtitle={t('{count} mounts', { count: c.mounts.length })}
                borderBottom
                onPress={() => setTab('files')}
              />
              <ListRow
                title={t('Environment')}
                subtitle={t('{count} variables', { count: c.envKeys.length })}
                borderBottom
              />
              <ListRow
                title={t('Networks')}
                subtitle={
                  c.networks.map((n) => n.name).join(', ') || t('Default bridge')
                }
              />
            </Card>
          </>
        ) : null}

        {/* Logs Tab (Also shown in overview bottom for quick inspection) */}
        {tab === 'overview' || tab === 'logs' ? (
          <Section
            title={t('Container Logs')}
            action={
              <View style={styles.tailPicker}>
                {LOG_TAILS.map((n) => (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    onPress={() => setTail(n)}
                    style={[styles.tailBtn, tail === n && styles.tailBtnActive]}
                  >
                    <Text
                      style={[
                        styles.tailBtnText,
                        tail === n && styles.tailBtnTextActive,
                      ]}
                    >
                      {n}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (logsQuery.data?.logs) {
                      void copyToClipboard(logsQuery.data.logs);
                    }
                  }}
                  style={styles.tailBtn}
                >
                  <Text style={styles.tailBtnText}>{t('Copy')}</Text>
                </Pressable>
              </View>
            }
          >
            <Card style={styles.logsCard}>
              <ScrollView horizontal nestedScrollEnabled>
                <Text style={styles.logsText}>
                  {logsQuery.data?.logs?.trim() || t('No log output.')}
                </Text>
              </ScrollView>
            </Card>
          </Section>
        ) : null}

        {/* Console Tab (Exec inside container) */}
        {tab === 'console' ? (
          <Card style={styles.card}>
            <Text style={styles.cardSectionTitle}>{t('Container Console (Exec)')}</Text>
            {!canConsole ? (
              <Text style={styles.logsText}>
                {t('Container console access (docker:console) is not enabled for this server.')}
              </Text>
            ) : (
              <>
            <View style={styles.quickExecRow}>
              {['ls -la', 'env', 'ps aux', 'df -h', 'whoami'].map((cmd) => (
                <Pressable
                  key={cmd}
                  accessibilityRole="button"
                  onPress={() => setExecInput(cmd)}
                  style={styles.quickExecChip}
                >
                  <Text style={styles.quickExecText}>{cmd}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.execInputRow}>
              <TextInput
                value={execInput}
                onChangeText={setExecInput}
                onSubmitEditing={handleRunExec}
                placeholder="sh -c 'ls -la'"
                placeholderTextColor={colors.muted}
                style={styles.execInput}
              />
              <Pressable
                accessibilityRole="button"
                disabled={execMutation.isPending}
                onPress={handleRunExec}
                style={styles.execRunBtn}
              >
                <Play size={13} color={colors.white} />
                <Text style={styles.execRunText}>{t('Run')}</Text>
              </Pressable>
            </View>
            <View style={styles.execOutputBox}>
              <Text style={styles.logsText}>
                {execOutput || t('Run a command inside {name} to inspect output.', { name: c.name })}
              </Text>
            </View>
              </>
            )}
          </Card>
        ) : null}

        {/* Stats Tab */}
        {tab === 'stats' ? (
          <Card style={styles.card}>
            <Text style={styles.cardSectionTitle}>{t('Live Resource History')}</Text>
            <ListRow
              title={t('CPU Usage')}
              subtitle={c.cpuPct != null ? `${c.cpuPct.toFixed(2)}%` : '—'}
              borderBottom
            />
            <ListRow
              title={t('Memory Usage')}
              subtitle={`${bytes(c.memUsed)} / ${c.memLimit ? bytes(c.memLimit) : t('Unlimited')}`}
              borderBottom
            />
            <ListRow
              title={t('Writable Layer')}
              subtitle={c.sizeRw != null ? bytes(c.sizeRw) : '—'}
              borderBottom
            />
            <ListRow
              title={t('Root Filesystem Size')}
              subtitle={c.sizeRoot != null ? bytes(c.sizeRoot) : '—'}
            />
          </Card>
        ) : null}

        {/* Mounts / Files Tab */}
        {tab === 'files' ? (
          <Card padded={false}>
            <View style={styles.cardTitlePad}>
              <Text style={styles.cardSectionTitle}>{t('Networks & Mounts')}</Text>
            </View>
            {c.networks.map((net) => (
              <ListRow
                key={`net-${net.name}`}
                title={`${t('Network')}: ${net.name}`}
                subtitle={`${net.ip ?? '—'}${net.gateway ? ` · GW ${net.gateway}` : ''}`}
                borderBottom
              />
            ))}
            {c.mounts.map((m, idx) => (
              <ListRow
                key={`mount-${m.destination}-${idx}`}
                title={m.destination}
                subtitle={`${m.source} (${m.rw ? 'rw' : 'ro'})`}
                borderBottom={idx < c.mounts.length - 1}
              />
            ))}
          </Card>
        ) : null}

        {/* Bottom 4-Button Management Grid */}
        {canManage ? (
          <View style={styles.bottomActionsGrid}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setEditName(c.name);
                setEditOpen(true);
              }}
              style={styles.bottomActBtn}
            >
              <Edit3 size={15} color={colors.ink} />
              <Text style={styles.bottomActText}>{t('Edit')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => updateImageMutation.mutate({ id: c.id, name: c.name })}
              style={styles.bottomActBtn}
            >
              <RefreshCw size={15} color={colors.brand2} />
              <Text style={styles.bottomActText}>{t('Update Image')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTab('console')}
              style={styles.bottomActBtn}
            >
              <Terminal size={15} color={colors.purple} />
              <Text style={styles.bottomActText}>{t('Console')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirmRemove(true)}
              style={[styles.bottomActBtn, styles.bottomActDanger]}
            >
              <Trash2 size={15} color={colors.red} />
              <Text style={[styles.bottomActText, { color: colors.red }]}>
                {t('Remove')}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {/* Edit Container Sheet */}
      <Sheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        title={t('Edit Container')}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Container Name')}
            value={editName}
            onChangeText={setEditName}
          />
          <Text style={styles.statLabel}>{t('Restart Policy')}</Text>
          <View style={styles.quickExecRow}>
            {(['unless-stopped', 'always', 'on-failure', 'no'] as const).map((pol) => (
              <Pressable
                key={pol}
                accessibilityRole="button"
                onPress={() => setEditRestart(pol)}
                style={[
                  styles.quickExecChip,
                  editRestart === pol && styles.tailBtnActive,
                ]}
              >
                <Text style={styles.quickExecText}>{pol}</Text>
              </Pressable>
            ))}
          </View>
          <Button
            label={t('Save Changes')}
            loading={updateContainerMutation.isPending}
            onPress={() => {
              updateContainerMutation.mutate(
                {
                  id: c.id,
                  name: editName.trim() || c.name,
                  restart: editRestart,
                },
                { onSuccess: () => setEditOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={confirmRemove}
        title={t('Remove container')}
        message={t('Remove container {name}? Its writable layer will be deleted.', {
          name: c.name,
        })}
        confirmLabel={t('Remove')}
        danger
        loading={removeMutation.isPending}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => {
          removeMutation.mutate(
            { id: c.id, force: isRunning },
            {
              onSuccess: () => {
                setConfirmRemove(false);
                onRemoved?.();
              },
            },
          );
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
  flex1: {
    flex: 1,
  },
  content: {
    padding: spacing.sm,
    gap: spacing.sm,
    paddingBottom: 28,
  },
  headerBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    backgroundColor: '#211844',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTabsBar: {
    flexDirection: 'row',
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    backgroundColor: colors.topbar,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 4,
  },
  topTabBtn: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: radii.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  topTabBtnActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  topTabText: {
    color: colors.ink2,
    fontSize: 10.5,
    fontWeight: '600',
  },
  topTabTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  card: {
    gap: spacing.sm,
  },
  cardTitlePad: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 4,
  },
  cardSectionTitle: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titles: {
    flex: 1,
  },
  name: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  image: {
    color: colors.ink2,
    fontSize: 11,
    marginTop: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statCol: {
    flex: 1,
    gap: 2,
  },
  statLabel: {
    color: colors.muted,
    fontSize: 10.5,
  },
  statVal: {
    color: colors.ink,
    fontSize: 13.5,
    fontWeight: '800',
  },
  tailPicker: {
    flexDirection: 'row',
    backgroundColor: colors.panel2,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 2,
    gap: 2,
  },
  tailBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  tailBtnActive: {
    backgroundColor: colors.purpleDeep,
  },
  tailBtnText: {
    color: colors.muted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  tailBtnTextActive: {
    color: colors.white,
  },
  logsCard: {
    backgroundColor: colors.topbar,
    maxHeight: 280,
  },
  logsText: {
    color: colors.ink2,
    fontFamily: 'monospace',
    fontSize: 11,
    lineHeight: 16,
  },
  quickExecRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickExecChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  quickExecText: {
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 10.5,
  },
  execInputRow: {
    flexDirection: 'row',
    gap: 6,
  },
  execInput: {
    flex: 1,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing.sm,
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 11.5,
  },
  execRunBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brand,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    height: 34,
  },
  execRunText: {
    color: colors.white,
    fontSize: 11.5,
    fontWeight: '700',
  },
  execOutputBox: {
    backgroundColor: '#020810',
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.sm,
    minHeight: 110,
  },
  bottomActionsGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  bottomActBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  bottomActDanger: {
    backgroundColor: '#290f19',
    borderColor: colors.red,
  },
  bottomActText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '600',
  },
  sheetStack: {
    gap: spacing.sm,
  },
});

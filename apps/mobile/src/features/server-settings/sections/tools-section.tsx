// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, ServerToolGroup, ServerToolsOverview } from '@servix/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ListRow } from '@/components/list-row';
import { StatusPill } from '@/components/status-pill';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

type ServerToolItem = ServerToolsOverview['tools'][number];

const GROUP_ORDER: { group: ServerToolGroup; label: () => string }[] = [
  { group: 'Storage', label: () => t('Storage') },
  { group: 'File sharing', label: () => t('File sharing') },
  { group: 'Network', label: () => t('Network') },
  { group: 'Security', label: () => t('Security') },
  { group: 'Backup', label: () => t('Backup') },
  { group: 'Containers', label: () => t('Containers') },
  { group: 'Virtual machines', label: () => t('Virtual machines') },
  { group: 'System', label: () => t('System') },
];

interface ActiveInstallState {
  taskId: string;
  title: string;
  total: number;
}

interface InstallProgress {
  percent: number;
  completed: number;
  total: number;
  currentItem: string | null;
}

function deriveInstallProgress(task: HostTask | undefined, totalItems: number): InstallProgress {
  const total = Math.max(1, totalItems);
  if (!task) return { percent: 10, completed: 0, total, currentItem: null };
  if (task.state === 'done') return { percent: 100, completed: total, total, currentItem: null };

  const log = task.log ?? '';
  if (total > 1) {
    let completed = 0;
    let currentItem: string | null = null;
    for (const rawLine of log.split('\n')) {
      const line = rawLine.trim();
      if (!line.startsWith('== ')) continue;
      if (line.endsWith(': installed') || line.endsWith(': FAILED')) completed += 1;
      else currentItem = line.slice(3).trim() || null;
    }
    const clamped = Math.min(total, completed);
    if (task.state === 'failed') {
      return {
        percent: Math.max(12, Math.round((clamped / total) * 100)),
        completed: clamped,
        total,
        currentItem,
      };
    }
    const partial = currentItem ? 0.35 : 0.1;
    const percent = Math.min(95, Math.max(8, Math.round(((clamped + partial) / total) * 100)));
    return { percent, completed: clamped, total, currentItem };
  }

  if (task.state === 'failed') return { percent: 100, completed: 0, total: 1, currentItem: null };
  const lower = log.toLowerCase();
  if (
    /setting up|unpacking|installing\s*:|verifying|running scriptlet|configuring|triggers for/.test(
      lower,
    )
  ) {
    return { percent: 78, completed: 0, total: 1, currentItem: null };
  }
  if (/get:|fetching|downloading|retrieving|need to get|total download/.test(lower)) {
    return { percent: 48, completed: 0, total: 1, currentItem: null };
  }
  if (log.trim().length > 0) return { percent: 24, completed: 0, total: 1, currentItem: null };
  return { percent: 12, completed: 0, total: 1, currentItem: null };
}

export function ToolsSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('packages:manage');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [pendingTools, setPendingTools] = useState<ServerToolItem[] | null>(null);
  const [activeInstall, setActiveInstall] = useState<ActiveInstallState | null>(null);
  const [showLog, setShowLog] = useState(false);
  const completedTaskRef = useRef<string | null>(null);

  const toolsQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'tools'],
    queryFn: () => api<ServerToolsOverview>('/server/settings/tools'),
    enabled: Boolean(serverId && canRead),
  });

  const taskQuery = useQuery({
    queryKey: ['server', scopeId, 'tasks', activeInstall?.taskId ?? ''],
    queryFn: () => api<HostTask>(`/server/tasks/${activeInstall!.taskId}`),
    enabled: Boolean(activeInstall?.taskId && canRead),
    refetchInterval: (q) =>
      !q.state.data || q.state.data.state === 'running' ? 2_000 : false,
  });

  const liveTask = taskQuery.data;
  const isInstalling = Boolean(activeInstall && (!liveTask || liveTask.state === 'running'));
  const progress = activeInstall
    ? deriveInstallProgress(liveTask, activeInstall.total)
    : null;

  useEffect(() => {
    if (!activeInstall || !liveTask || liveTask.state === 'running') return;
    if (completedTaskRef.current === activeInstall.taskId) return;
    completedTaskRef.current = activeInstall.taskId;
    void invalidate(['server', scopeId, 'settings', 'tools']);
  }, [activeInstall, liveTask, invalidate, scopeId]);

  const installTools = useMutation({
    mutationFn: (items: ServerToolItem[]) =>
      api<HostTask>('/server/settings/tools/install', {
        method: 'POST',
        body: JSON.stringify({ keys: items.map((item) => item.key) }),
        requiresStepUp: true,
        targetResource: items.map((i) => i.key).join(', '),
        remoteActionLabel: `Install server tools (${items.map((i) => i.name).join(', ')})`,
      }),
    onSuccess: (started, items) => {
      setPendingTools(null);
      setSelectedKeys(new Set());
      completedTaskRef.current = null;
      if (started?.id) {
        setShowLog(false);
        setActiveInstall({
          taskId: started.id,
          title:
            started.title ||
            (items.length === 1 ? `Install ${items[0]!.name}` : t('Install server tools')),
          total: items.length,
        });
      } else {
        setFeedback({
          tone: 'ok',
          text:
            items.length === 1
              ? t('Started installing {tool}.', { tool: items[0]!.name })
              : t('Started installing {count} tools.', { count: String(items.length) }),
        });
        void invalidate(['server', scopeId, 'settings', 'tools']);
      }
    },
    onError: (err) => {
      setPendingTools(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Install failed.'),
      });
    },
  });

  const data = toolsQuery.data;
  const tools = data?.tools ?? [];
  const installedCount = tools.filter((item) => item.installed).length;
  const installable = tools.filter((item) => !item.installed && item.available);
  const chosen = installable.filter((item) => selectedKeys.has(item.key));
  const noManager = Boolean(data && !data.packageManager);
  const canInteract = canManage && !noManager && !isInstalling && !installTools.isPending;

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  const grouped = GROUP_ORDER.map(({ group, label }) => ({
    group,
    label: label(),
    items: tools.filter((item) => item.group === group),
  })).filter((entry) => entry.items.length > 0);

  const confirmTitle =
    pendingTools && pendingTools.length === 1
      ? t('Install {name}?', { name: pendingTools[0]!.name })
      : t('Install {count} tools?', { count: String(pendingTools?.length ?? 0) });

  const confirmMessage =
    pendingTools && pendingTools.length === 1
      ? t('Install {name} ({pkg}) on this server via {manager}? {desc}', {
          name: pendingTools[0]!.name,
          pkg: pendingTools[0]!.packages?.join(', ') || pendingTools[0]!.key,
          manager: data?.packageManager ?? t('the package manager'),
          desc: pendingTools[0]!.description,
        })
      : t('Install {names} via {manager}?', {
          names: (pendingTools ?? []).map((item) => item.name).join(', '),
          manager: data?.packageManager ?? t('the package manager'),
        });

  const progressColor =
    liveTask?.state === 'done'
      ? colors.green
      : liveTask?.state === 'failed'
        ? colors.red
        : colors.brand;

  const progressLabel =
    !activeInstall || !progress
      ? ''
      : !liveTask || liveTask.state === 'running'
        ? progress.total > 1
          ? progress.currentItem
            ? t('Installing {current} of {total}: {name}', {
                current: String(Math.min(progress.completed + 1, progress.total)),
                total: String(progress.total),
                name: progress.currentItem,
              })
            : t('Installing {completed} of {total}…', {
                completed: String(progress.completed),
                total: String(progress.total),
              })
          : t('Installing {name}…', {
              name: activeInstall.title.replace(/^Install\s+/i, ''),
            })
        : liveTask.state === 'done'
          ? t('Installation complete')
          : t('Installation finished with errors');

  return (
    <SettingsSectionShell
      loading={toolsQuery.isPending && !data}
      error={toolsQuery.isError && !data ? toolsQuery.error : null}
      onRetry={() => void toolsQuery.refetch()}
      refreshing={toolsQuery.isRefetching}
      onRefresh={() => void toolsQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Installed'), value: String(installedCount), tone: 'ok' },
              { label: t('Available'), value: String(installable.length) },
              { label: t('Manager'), value: data.packageManager ?? '—' },
            ]}
          />

          {activeInstall && progress ? (
            <Card>
              <View style={styles.progressHeader}>
                <Text style={styles.progressTitle} numberOfLines={1}>
                  {progressLabel}
                </Text>
                <Text style={styles.progressPct}>{progress.percent}%</Text>
              </View>
              <View
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: progress.percent }}
                style={styles.progressTrack}
              >
                <View
                  style={[
                    styles.progressFill,
                    { width: `${progress.percent}%`, backgroundColor: progressColor },
                  ]}
                />
              </View>
              <View style={styles.progressActions}>
                <Button
                  label={showLog ? t('Hide log') : t('Show log')}
                  size="sm"
                  variant="ghost"
                  onPress={() => setShowLog((prev) => !prev)}
                />
                {liveTask && liveTask.state !== 'running' ? (
                  <Button
                    label={t('Dismiss')}
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      setActiveInstall(null);
                      setShowLog(false);
                    }}
                  />
                ) : null}
              </View>
              {showLog ? (
                <View style={styles.logBox}>
                  <Text style={sectionStyles.monoText}>
                    {liveTask?.log?.trim() || t('Waiting for output…')}
                  </Text>
                </View>
              ) : null}
            </Card>
          ) : null}

          {canManage && !noManager && installable.length > 0 ? (
            <Card>
              <View style={styles.toolbarRow}>
                <Button
                  label={t('Select All Missing')}
                  size="sm"
                  variant="secondary"
                  disabled={!canInteract || chosen.length === installable.length}
                  onPress={() => setSelectedKeys(new Set(installable.map((item) => item.key)))}
                />
                {chosen.length > 0 ? (
                  <Button
                    label={t('Clear')}
                    size="sm"
                    variant="ghost"
                    disabled={!canInteract}
                    onPress={() => setSelectedKeys(new Set())}
                  />
                ) : null}
                <Button
                  label={
                    chosen.length > 0
                      ? t('Install Selected ({count})', { count: String(chosen.length) })
                      : t('Install Selected')
                  }
                  size="sm"
                  variant="primary"
                  disabled={!canInteract || chosen.length === 0}
                  loading={installTools.isPending}
                  onPress={() => setPendingTools(chosen)}
                />
              </View>
            </Card>
          ) : null}

          {grouped.map(({ group, label, items }) => {
            const groupInstalled = items.filter((item) => item.installed).length;
            return (
              <Card key={group} padded={false}>
                <View style={sectionStyles.cardHeader}>
                  <Text style={sectionStyles.sectionTitle}>{label}</Text>
                  <Text style={sectionStyles.mutedText}>
                    {groupInstalled}/{items.length}
                  </Text>
                </View>
                {items.map((tool, idx) => {
                  const selectable = !tool.installed && tool.available && canInteract;
                  const checked = selectedKeys.has(tool.key);
                  return (
                    <ListRow
                      key={tool.key}
                      testID={`tool-row-${tool.key}`}
                      title={tool.name}
                      subtitle={`${tool.description} · ${tool.usedBy}`}
                      onPress={selectable ? () => toggleKey(tool.key) : undefined}
                      leading={
                        tool.installed ? (
                          <View style={styles.checkInstalled}>
                            <Check size={12} color={colors.green} strokeWidth={3} />
                          </View>
                        ) : (
                          <View
                            testID={`tool-checkbox-${tool.key}`}
                            style={[
                              styles.checkbox,
                              checked && styles.checkboxChecked,
                              !selectable && styles.checkboxDisabled,
                            ]}
                          >
                            {checked ? (
                              <Check size={12} color={colors.white} strokeWidth={3} />
                            ) : null}
                          </View>
                        )
                      }
                      trailing={
                        tool.installed ? (
                          <StatusPill label={t('Installed')} tone="success" />
                        ) : canManage && tool.available ? (
                          <Button
                            label={t('Install')}
                            size="sm"
                            variant="secondary"
                            disabled={!canInteract}
                            onPress={() => setPendingTools([tool])}
                          />
                        ) : (
                          <StatusPill label={t('Unavailable')} tone="neutral" />
                        )
                      }
                      borderBottom={idx < items.length - 1}
                    />
                  );
                })}
              </Card>
            );
          })}
        </>
      ) : null}

      <ConfirmSheet
        visible={Boolean(pendingTools && pendingTools.length > 0)}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={t('Install')}
        loading={installTools.isPending}
        onCancel={() => setPendingTools(null)}
        onConfirm={() => {
          if (pendingTools && pendingTools.length > 0) {
            installTools.mutate(pendingTools);
          }
        }}
      />
    </SettingsSectionShell>
  );
}

const styles = StyleSheet.create({
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progressTitle: {
    flex: 1,
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '600',
  },
  progressPct: {
    color: colors.ink2,
    fontFamily: 'monospace',
    fontSize: 11.5,
    fontWeight: '600',
  },
  progressTrack: {
    height: 6,
    width: '100%',
    borderRadius: radii.pill,
    backgroundColor: colors.panel3,
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  progressActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    marginTop: 8,
  },
  logBox: {
    marginTop: 8,
    padding: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.app,
    borderWidth: 1,
    borderColor: colors.line,
    maxHeight: 180,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    backgroundColor: colors.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    borderColor: colors.brandDeep,
    backgroundColor: colors.brandDeep,
  },
  checkboxDisabled: {
    opacity: 0.4,
  },
  checkInstalled: {
    width: 18,
    height: 18,
    borderRadius: 4,
    backgroundColor: 'rgba(23, 230, 127, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

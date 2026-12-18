// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  AutomationCategory,
  AutomationLanguage,
  AutomationSummary,
  AutomationTemplate,
} from '@servix/types';
import * as WebBrowser from 'expo-web-browser';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CalendarClock,
  ExternalLink,
  Pencil,
  Play,
  Plus,
  Rocket,
  Trash2,
} from 'lucide-react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useCurrentServer } from '@/features/servers/server-context';
import { copyToClipboard } from '@/lib/clipboard';
import { dateTime } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import {
  AutomationPublishError,
  fetchAutomationDetail,
  useAutomationRuns,
  useAutomationTemplates,
  useAutomationsOverview,
  useDeleteAutomation,
  usePublishAutomation,
  useRunAutomation,
  useSaveAutomation,
  useToggleAutomation,
} from './api/queries';

const LANGUAGES: AutomationLanguage[] = ['bash', 'sh', 'python3', 'node'];

const CATEGORIES: { value: AutomationCategory; label: string }[] = [
  { value: 'custom', label: tk('Custom') },
  { value: 'maintenance', label: tk('Maintenance') },
  { value: 'backup', label: tk('Backup') },
  { value: 'monitoring', label: tk('Monitoring') },
  { value: 'docker', label: tk('Docker') },
  { value: 'updates', label: tk('Updates') },
  { value: 'database', label: tk('Database') },
  { value: 'sync', label: tk('Sync') },
  { value: 'reports', label: tk('Reports') },
];

const CRON_PRESETS: { label: string; expr: string }[] = [
  { label: tk('Every 15m'), expr: '*/15 * * * *' },
  { label: tk('Hourly'), expr: '0 * * * *' },
  { label: tk('Daily 03:00'), expr: '0 3 * * *' },
  { label: tk('Weekly'), expr: '0 4 * * 0' },
];

const DEFAULT_SCRIPT = '#!/usr/bin/env bash\nset -euo pipefail\necho "Hello from Servix automation"\n';

interface EditorState {
  id?: string;
  name: string;
  description: string;
  category: AutomationCategory;
  language: AutomationLanguage;
  source: string;
  triggerType: 'manual' | 'cron' | 'one_time';
  runAt: string;
  tags: string[];
  expression: string;
  enabled: boolean;
  runAs?: string;
}

const EMPTY_EDITOR: EditorState = {
  name: '',
  description: '',
  category: 'custom',
  language: 'bash',
  source: DEFAULT_SCRIPT,
  triggerType: 'manual',
  runAt: '',
  tags: [],
  expression: '0 3 * * *',
  enabled: false,
};

export function AutomationsView() {
  const { server, serverId, activePeerId, activePeer, isRemotePeer, hasScope } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canRemoteRun =
    !isRemotePeer ||
    (Boolean(activePeer?.supportsRemoteAdmin) &&
      (hasScope('automation:run') || hasScope('automation:manage')));
  const canRemoteManage =
    !isRemotePeer || (Boolean(activePeer?.supportsRemoteAdmin) && hasScope('automation:manage'));
  const canRun =
    (!meQuery.data ||
      hasPermission(meQuery.data, 'automation:run') ||
      hasPermission(meQuery.data, 'server:manage')) &&
    canRemoteRun;
  const canEdit =
    (!meQuery.data ||
      hasPermission(meQuery.data, 'automation:edit') ||
      hasPermission(meQuery.data, 'server:manage')) &&
    canRemoteManage;
  const canPublish =
    (!meQuery.data ||
      hasPermission(meQuery.data, 'automation:publish') ||
      hasPermission(meQuery.data, 'server:manage')) &&
    canRemoteManage;

  const overviewQuery = useAutomationsOverview(serverId);
  const runsQuery = useAutomationRuns(serverId);
  const templatesQuery = useAutomationTemplates(serverId);
  const runMutation = useRunAutomation(serverId);
  const toggleMutation = useToggleAutomation(serverId);
  const saveMutation = useSaveAutomation(serverId);
  const publishMutation = usePublishAutomation(serverId);
  const deleteMutation = useDeleteAutomation(serverId);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [saveStage, setSaveStage] = useState<'saving' | 'publishing' | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AutomationSummary | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const openWebAutomations = async () => {
    const url = `${server.address.replace(/\/+$/, '')}/settings/automation`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        await copyToClipboard(url).catch(() => false);
        setFeedback({
          tone: 'ok',
          text: t('Popup blocked by browser. Web Script Editor URL copied: {url}', { url }),
        });
      }
      return;
    }
    await WebBrowser.openBrowserAsync(url);
  };

  const openNewEditor = () => {
    setEditor({ ...EMPTY_EDITOR });
    setEditorError(null);
    setEditorOpen(true);
  };

  const openTemplateEditor = (tpl: AutomationTemplate) => {
    const hasSchedule = Boolean(tpl.recommendedSchedule?.trim());
    setEditor({
      runAt: '',
      tags: [],
      name: tpl.name,
      description: tpl.description,
      category: tpl.category,
      language: tpl.language,
      source: tpl.source || DEFAULT_SCRIPT,
      triggerType: hasSchedule ? 'cron' : 'manual',
      expression: tpl.recommendedSchedule?.trim() || '0 3 * * *',
      enabled: hasSchedule,
      runAs: tpl.defaultRunAs || undefined,
    });
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditAutomation = async (item: AutomationSummary) => {
    setLoadingEditId(item.id);
    setFeedback(null);
    try {
      const detail = await fetchAutomationDetail(serverId, item.id, activePeerId);
      const src = detail.draft?.source ?? detail.publishedSource ?? DEFAULT_SCRIPT;
      const trig = detail.draft?.trigger ?? detail.trigger;
      setEditor({
        id: detail.id,
        name: detail.draft?.name ?? detail.name,
        description: detail.draft?.description ?? detail.description,
        category: detail.draft?.category ?? detail.category,
        language: detail.draft?.language ?? detail.language,
        source: src,
        triggerType: trig.type === 'one_time' || trig.type === 'cron' ? trig.type : 'manual',
        runAt: trig.runAt ?? '',
        tags: detail.draft?.tags ?? detail.tags,
        expression: trig.expression ?? '0 3 * * *',
        enabled: detail.enabled || trig.enabled,
        runAs: detail.draft?.policy?.runAs ?? detail.publishedPolicy?.runAs ?? detail.runAs,
      });
      setEditorError(null);
      setEditorOpen(true);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : t('Failed to load script details.'),
      });
    } finally {
      setLoadingEditId(null);
    }
  };

  const handleSave = async () => {
    const trimmedName = editor.name.trim();
    const trimmedSource = editor.source.trim();
    const trimmedExpr = editor.expression.trim();

    if (!trimmedName) {
      setEditorError(t('Give the script a name.'));
      return;
    }
    if (!trimmedSource) {
      setEditorError(t('Script content cannot be empty.'));
      return;
    }
    if (editor.triggerType === 'one_time' && (!/(Z|[+-]\d\d:\d\d)$/.test(editor.runAt.trim()) || !(Date.parse(editor.runAt) > Date.now()))) {
      setEditorError(t('Enter a future date and time with a time zone.'));
      return;
    }
    if (editor.triggerType === 'cron' && !trimmedExpr) {
      setEditorError(t('Enter a valid cron schedule expression.'));
      return;
    }

    setEditorError(null);
    setSaveStage('saving');
    try {
      const saved = await saveMutation.mutateAsync({
        id: editor.id,
        name: trimmedName,
        description: editor.description.trim(),
        category: editor.category,
        language: editor.language,
        source: editor.source,
        tags: editor.tags,
        runAs: editor.runAs,
        publish: canPublish,
        onStage: (stage) => setSaveStage(stage),
        trigger: {
          type: editor.triggerType,
          expression: editor.triggerType === 'cron' ? trimmedExpr : null,
          runAt: editor.triggerType === 'one_time' ? new Date(editor.runAt).toISOString() : null,
          timezone: null,
          enabled: editor.triggerType !== 'manual' && editor.enabled,
          catchUpPolicy: 'skip',
          maxCatchUp: 1,
        },
      });
      setEditorOpen(false);
      setFeedback({
        tone: 'ok',
        text: editor.id
          ? t('Updated and published "{name}".', { name: saved.name })
          : t('Created and published "{name}".', { name: saved.name }),
      });
    } catch (err) {
      if (err instanceof AutomationPublishError) {
        setEditor((prev) => ({ ...prev, id: err.draftId }));
        setEditorError(
          t('Draft saved, but publishing failed: {reason}', { reason: err.message }),
        );
      } else {
        setEditorError(err instanceof Error ? err.message : t('Failed to save automation.'));
      }
    } finally {
      setSaveStage(null);
    }
  };

  const handlePublish = async (item: AutomationSummary) => {
    setFeedback(null);
    setPublishingId(item.id);
    try {
      const res = await publishMutation.mutateAsync({
        id: item.id,
        enableSchedule: item.trigger.type !== 'manual' ? item.trigger.enabled : false,
      });
      setFeedback({ tone: 'ok', text: t('Published "{name}".', { name: res.summary.name }) });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : t('Failed to publish script.'),
      });
    } finally {
      setPublishingId(null);
    }
  };

  const handleRun = async (item: AutomationSummary) => {
    setFeedback(null);
    setRunningId(item.id);
    try {
      await runMutation.mutateAsync(item.id);
      setFeedback({ tone: 'ok', text: t('Started "{name}".', { name: item.name }) });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : t('Failed to run script.'),
      });
    } finally {
      setRunningId(null);
    }
  };

  const handleToggle = async (item: AutomationSummary, next: boolean) => {
    setFeedback(null);
    try {
      await toggleMutation.mutateAsync({ id: item.id, enabled: next });
      setFeedback({
        tone: 'ok',
        text: next
          ? t('Enabled "{name}".', { name: item.name })
          : t('Disabled "{name}".', { name: item.name }),
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : t('Failed to update script state.'),
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setFeedback(null);
    try {
      await deleteMutation.mutateAsync(target.id);
      setPendingDelete(null);
      setFeedback({ tone: 'ok', text: t('Deleted "{name}".', { name: target.name }) });
    } catch (err) {
      setPendingDelete(null);
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : t('Failed to delete script.'),
      });
    }
  };

  if (overviewQuery.isPending && !overviewQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="automation" title={t('Automation')} />
        <View style={styles.content}>
          <Skeleton height={64} />
          <Skeleton height={110} />
          <Skeleton height={110} />
        </View>
      </View>
    );
  }

  const overview = overviewQuery.data;
  const items = overview?.automations ?? [];
  const runs = runsQuery.data?.runs ?? [];
  const templates = templatesQuery.data ?? [];

  return (
    <View style={styles.screen}>
      <AppHeader
        activeNav="automation"
        title={t('Automation')}
        subtitle={server.name}
        badge={
          <View style={styles.headerBadge}>
            <CalendarClock size={14} color={colors.amber} />
          </View>
        }
        rightSlot={
          isRemotePeer ? undefined : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Open web Script Editor')}
              onPress={() => void openWebAutomations()}
              style={styles.headerIconBtn}
            >
              <ExternalLink size={16} color={colors.ink2} />
            </Pressable>
          )
        }
      />

      <RemotePeerBanner />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => {
              void overviewQuery.refetch();
              void runsQuery.refetch();
            }}
          />
        }
      >
        {feedback ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.feedbackBanner,
              feedback.tone === 'err' ? styles.feedbackErr : styles.feedbackOk,
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                feedback.tone === 'err' ? styles.feedbackTextErr : styles.feedbackTextOk,
              ]}
            >
              {feedback.text}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Dismiss')}
              onPress={() => setFeedback(null)}
            >
              <Text style={styles.feedbackDismiss}>✕</Text>
            </Pressable>
          </View>
        ) : null}

        {overview ? (
          <View style={styles.kpiRow}>
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t('Total')}</Text>
              <Text style={styles.kpiVal}>{overview.totalCount}</Text>
            </Card>
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t('Enabled')}</Text>
              <Text style={[styles.kpiVal, { color: colors.green }]}>
                {overview.activeCount}
              </Text>
            </Card>
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t('Running')}</Text>
              <Text style={[styles.kpiVal, { color: colors.brand2 }]}>
                {overview.runningCount}
              </Text>
            </Card>
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t('Failed (24h)')}</Text>
              <Text style={[styles.kpiVal, { color: colors.red }]}>
                {overview.failed24h}
              </Text>
            </Card>
          </View>
        ) : null}

        <Card padded={false}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionTitle}>{t('Scheduled & Manual Scripts')}</Text>
            {canEdit ? (
              <Button
                label={t('New Script')}
                size="sm"
                variant="primary"
                icon={<Plus size={13} color={colors.white} />}
                onPress={openNewEditor}
              />
            ) : null}
          </View>

          {items.length === 0 ? (
            <View style={styles.emptyPad}>
              <EmptyState
                title={t('No automations configured')}
                description={t('Create a custom script below or start from one of the curated templates.')}
                action={
                  canEdit ? (
                    <Button
                      label={t('Create Script')}
                      size="sm"
                      variant="primary"
                      icon={<Plus size={13} color={colors.white} />}
                      onPress={openNewEditor}
                    />
                  ) : undefined
                }
              />
            </View>
          ) : (
            items.map((item, idx) => {
              const isDraft = item.state === 'draft';
              return (
                <View
                  key={item.id}
                  style={[styles.scriptRow, idx < items.length - 1 && styles.rowDivider]}
                >
                  <View style={styles.scriptHeader}>
                    <View style={styles.scriptTitleWrap}>
                      <Text style={styles.scriptName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.scriptMeta} numberOfLines={2}>
                        {item.language} ·{' '}
                        {item.trigger.type === 'cron' && item.trigger.expression
                          ? item.trigger.expression
                          : item.trigger.type === 'one_time' && item.trigger.runAt ? t('Once at {time}', { time: dateTime(item.trigger.runAt) }) : t('Manual only')}
                        {isDraft
                          ? ` · ${t('Unpublished draft')}`
                          : item.nextRun
                            ? ` · ${t('Next')}: ${dateTime(item.nextRun)}`
                            : ''}
                      </Text>
                    </View>
                    <StatusPill
                      label={isDraft ? t('Draft') : item.enabled ? t('Enabled') : t('Paused')}
                      tone={isDraft ? 'warning' : item.enabled ? 'success' : 'neutral'}
                    />
                  </View>

                  <View style={styles.scriptActions}>
                    {canPublish && (isDraft || item.hasDraftChanges) ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('Publish {name}', { name: item.name })}
                        disabled={publishingId === item.id}
                        onPress={() => void handlePublish(item)}
                        style={[styles.actionChip, styles.actionChipBrand]}
                      >
                        <Rocket size={12} color={colors.brand2} />
                        <Text style={[styles.actionChipText, { color: colors.brand2 }]}>
                          {publishingId === item.id ? t('Publishing…') : t('Publish')}
                        </Text>
                      </Pressable>
                    ) : null}

                    {!isDraft && canRun ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('Run {name}', { name: item.name })}
                        disabled={runningId === item.id}
                        onPress={() => void handleRun(item)}
                        style={[styles.actionChip, styles.actionChipGreen]}
                      >
                        <Play size={12} color={colors.green} />
                        <Text style={[styles.actionChipText, { color: colors.green }]}>
                          {runningId === item.id ? t('Starting…') : t('Run')}
                        </Text>
                      </Pressable>
                    ) : null}

                    {!isDraft && canPublish ? (
                      <View style={styles.switchWrap}>
                        <Switch
                          value={item.enabled}
                          label={t('Enable {name}', { name: item.name })}
                          onValueChange={(next) => void handleToggle(item, next)}
                        />
                      </View>
                    ) : null}

                    {canEdit ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('Edit {name}', { name: item.name })}
                        disabled={loadingEditId === item.id}
                        onPress={() => void openEditAutomation(item)}
                        style={styles.actionChip}
                      >
                        <Pencil size={12} color={colors.ink} />
                        <Text style={styles.actionChipText}>
                          {loadingEditId === item.id ? t('Loading…') : t('Edit')}
                        </Text>
                      </Pressable>
                    ) : null}

                    {canPublish ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('Delete {name}', { name: item.name })}
                        onPress={() => setPendingDelete(item)}
                        style={[styles.actionChip, styles.actionChipDanger]}
                      >
                        <Trash2 size={12} color={colors.red} />
                        <Text style={[styles.actionChipText, { color: colors.red }]}>
                          {t('Delete')}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </Card>

        {runs.length > 0 ? (
          <Card padded={false}>
            <View style={styles.cardHeaderPad}>
              <Text style={styles.sectionTitle}>{t('Recent Execution Runs')}</Text>
            </View>
            {runs.map((run, idx) => (
              <ListRow
                key={run.id}
                title={`${run.automationName ?? run.automationId} (#${run.versionNumber ?? 1})`}
                subtitle={`${run.status} · ${dateTime(run.startedAt)}${run.exitCode != null ? ` · exit ${run.exitCode}` : ''}`}
                borderBottom={idx < runs.length - 1}
              />
            ))}
          </Card>
        ) : null}

        {templates.length > 0 ? (
          <Card padded={false}>
            <View style={styles.cardHeaderPad}>
              <Text style={styles.sectionTitle}>{t('Curated Templates')}</Text>
              <Text style={styles.sectionHint}>
                {t('Tap any template to customize and save it as a script.')}
              </Text>
            </View>
            {templates.map((tpl, idx) => (
              <ListRow
                key={tpl.id}
                title={tpl.name}
                subtitle={`${tpl.description} (${tpl.language}${tpl.recommendedSchedule ? ` · ${tpl.recommendedSchedule}` : ''})`}
                borderBottom={idx < templates.length - 1}
                onPress={() => openTemplateEditor(tpl)}
                trailing={
                  <View style={styles.templateUseBadge}>
                    <Plus size={11} color={colors.brand2} />
                    <Text style={styles.templateUseText}>{t('Use')}</Text>
                  </View>
                }
              />
            ))}
          </Card>
        ) : null}
      </ScrollView>

      {/* Full-Screen Script Editor */}
      <Sheet
        visible={editorOpen}
        fullScreen
        onClose={() => setEditorOpen(false)}
        title={editor.id ? t('Edit Script') : t('New Script')}
        footer={
          <View style={styles.sheetFooterWrap}>
            {editorError ? (
              <View accessibilityRole="alert" style={styles.errorBox}>
                <Text style={styles.errorText}>{editorError}</Text>
              </View>
            ) : null}
            {saveStage ? (
              <View style={styles.progressRow}>
                <ActivityIndicator size="small" color={colors.brand2} />
                <Text style={styles.progressText}>
                  {saveStage === 'saving'
                    ? t('Saving draft…')
                    : t('Publishing & updating schedule on server…')}
                </Text>
              </View>
            ) : null}
            <View style={styles.sheetFooter}>
              <Button
                label={t('Cancel')}
                variant="secondary"
                disabled={saveMutation.isPending}
                onPress={() => setEditorOpen(false)}
                style={styles.footerBtn}
              />
              <Button
                label={editor.id ? t('Save & Publish') : t('Create & Publish')}
                variant="primary"
                loading={saveMutation.isPending}
                onPress={() => void handleSave()}
                style={styles.footerBtn}
              />
            </View>
          </View>
        }
      >
        <View style={styles.editorBody}>
          <TextField
            label={t('Script Name')}
            value={editor.name}
            onChangeText={(name) => setEditor((prev) => ({ ...prev, name }))}
            placeholder={t('e.g. Nightly Backup Check')}
          />

          <TextField
            label={t('Description')}
            value={editor.description}
            onChangeText={(description) => setEditor((prev) => ({ ...prev, description }))}
            placeholder={t('What does this automation do?')}
          />

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{t('Language')}</Text>
            <View style={styles.chipWrap}>
              {LANGUAGES.map((lang) => {
                const active = editor.language === lang;
                return (
                  <Pressable
                    key={lang}
                    accessibilityRole="button"
                    onPress={() => setEditor((prev) => ({ ...prev, language: lang }))}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {lang}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{t('Category')}</Text>
            <View style={styles.chipWrap}>
              {CATEGORIES.map((cat) => {
                const active = editor.category === cat.value;
                return (
                  <Pressable
                    key={cat.value}
                    accessibilityRole="button"
                    onPress={() => setEditor((prev) => ({ ...prev, category: cat.value }))}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {t(cat.label)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{t('Trigger')}</Text>
            <View style={styles.chipWrap}>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setEditor((prev) => ({ ...prev, triggerType: 'manual', enabled: false }))
                }
                style={[styles.chip, editor.triggerType === 'manual' && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    editor.triggerType === 'manual' && styles.chipTextActive,
                  ]}
                >
                  {t('Manual only')}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setEditor((prev) => ({ ...prev, triggerType: 'cron', enabled: true }))
                }
                style={[styles.chip, editor.triggerType === 'cron' && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    editor.triggerType === 'cron' && styles.chipTextActive,
                  ]}
                >
                  {t('Cron Schedule')}
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={[styles.chip, editor.triggerType === 'one_time' && styles.chipActive]}
                onPress={() => setEditor(prev => ({ ...prev, triggerType: 'one_time', enabled: true,
                  runAt: prev.runAt || new Date(Date.now() + 3600000).toISOString() }))}>
                <Text style={[styles.chipText, editor.triggerType === 'one_time' && styles.chipTextActive]}>{t('One-time')}</Text>
              </Pressable>
            </View>
          </View>

          {editor.triggerType === 'one_time' ? (
            <View style={styles.scheduleSection}>
              <TextField label={t('Run date & time')} value={editor.runAt} autoCapitalize="none" autoCorrect={false}
                hint="2030-06-15T03:00:00+09:00" onChangeText={runAt => setEditor(prev => ({ ...prev, runAt }))} />
              <Switch label={t('Wait for quiet traffic when resource management is enabled')} value={editor.tags.includes('low-traffic')}
                onValueChange={on => setEditor(prev => ({ ...prev, tags: on ? [...prev.tags, 'low-traffic'] : prev.tags.filter(tag => tag !== 'low-traffic') }))} />
              <Switch label={t('Enable schedule on publish')} value={editor.enabled}
                onValueChange={enabled => setEditor(prev => ({ ...prev, enabled }))} />
            </View>
          ) : null}

          {editor.triggerType === 'cron' ? (
            <View style={styles.scheduleSection}>
              <TextField
                label={t('Cron Expression')}
                value={editor.expression}
                onChangeText={(expression) => setEditor((prev) => ({ ...prev, expression }))}
                placeholder="0 3 * * *"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={styles.chipWrap}>
                {CRON_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.expr}
                    accessibilityRole="button"
                    onPress={() => setEditor((prev) => ({ ...prev, expression: preset.expr }))}
                    style={styles.presetChip}
                  >
                    <Text style={styles.presetChipText}>{t(preset.label)}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>{t('Enable schedule on publish')}</Text>
                <Switch
                  value={editor.enabled}
                  label={t('Enable schedule on publish')}
                  onValueChange={(enabled) => setEditor((prev) => ({ ...prev, enabled }))}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{t('Script')}</Text>
            <TextInput
              value={editor.source}
              onChangeText={(source) => setEditor((prev) => ({ ...prev, source }))}
              placeholder={DEFAULT_SCRIPT}
              placeholderTextColor={colors.muted}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              textAlignVertical="top"
              accessibilityLabel={t('Script')}
              style={styles.scriptInput}
            />
          </View>
        </View>
      </Sheet>

      <ConfirmSheet
        visible={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        title={t('Delete automation?')}
        message={
          pendingDelete
            ? t('Remove "{name}" and its published versions? This cannot be undone.', {
                name: pendingDelete.name,
              })
            : ''
        }
        confirmLabel={t('Delete')}
        danger
        loading={deleteMutation.isPending}
        onConfirm={() => void handleConfirmDelete()}
      />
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
    paddingBottom: 28,
  },
  headerBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    backgroundColor: '#291f0e',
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
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: 'rgba(18, 200, 128, 0.12)',
    borderColor: 'rgba(18, 200, 128, 0.45)',
  },
  feedbackErr: {
    backgroundColor: 'rgba(240, 67, 90, 0.14)',
    borderColor: colors.red,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  feedbackTextOk: {
    color: colors.green,
  },
  feedbackTextErr: {
    color: colors.red,
  },
  feedbackDismiss: {
    color: colors.ink2,
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 6,
  },
  kpiCard: {
    flex: 1,
    padding: spacing.sm,
    alignItems: 'center',
  },
  kpiLabel: {
    color: colors.muted,
    fontSize: 9.5,
  },
  kpiVal: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 6,
    gap: spacing.sm,
  },
  cardHeaderPad: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 6,
    gap: 2,
  },
  sectionTitle: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  sectionHint: {
    color: colors.muted,
    fontSize: 11,
  },
  emptyPad: {
    padding: spacing.md,
  },
  scriptRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  scriptHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  scriptTitleWrap: {
    flex: 1,
    gap: 2,
  },
  scriptName: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  scriptMeta: {
    color: colors.muted,
    fontSize: 11.5,
  },
  scriptActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  switchWrap: {
    marginRight: 2,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  actionChipGreen: {
    borderColor: 'rgba(18, 200, 128, 0.5)',
    backgroundColor: 'rgba(18, 200, 128, 0.08)',
  },
  actionChipBrand: {
    borderColor: 'rgba(99, 102, 241, 0.5)',
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
  },
  actionChipDanger: {
    borderColor: 'rgba(240, 67, 90, 0.45)',
    backgroundColor: 'rgba(240, 67, 90, 0.08)',
  },
  actionChipText: {
    color: colors.ink,
    fontSize: 11.5,
    fontWeight: '600',
  },
  templateUseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(99, 102, 241, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.4)',
  },
  templateUseText: {
    color: colors.brand2,
    fontSize: 11,
    fontWeight: '700',
  },
  editorBody: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  errorBox: {
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: 'rgba(240, 67, 90, 0.14)',
    borderWidth: 1,
    borderColor: colors.red,
  },
  errorText: {
    color: colors.red,
    fontSize: 12,
    fontWeight: '600',
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.ink2,
    fontSize: 12,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    borderColor: colors.brand,
  },
  chipText: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.white,
  },
  scheduleSection: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  presetChipText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  toggleLabel: {
    color: colors.ink,
    fontSize: 12.5,
    fontWeight: '600',
  },
  scriptInput: {
    minHeight: 220,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: '#050b14',
    borderWidth: 1,
    borderColor: colors.lineStrong,
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 12.5,
    lineHeight: 18,
  },
  sheetFooterWrap: {
    gap: spacing.xs,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  progressText: {
    color: colors.brand2,
    fontSize: 12,
    fontWeight: '600',
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  footerBtn: {
    flex: 1,
  },
});

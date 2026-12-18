// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type {
  AutomationDraftPayload,
  AutomationPreflightResult,
  AutomationSummary,
  AutomationTemplate,
  AutomationVariable,
  SystemCronJob,
} from '@servix/types';
import {
  ChevronRight,
  Clock,
  Download,
  FileCode2,
  History,
  Plus,
  ServerCog,
  SquareTerminal,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { Btn } from '@/features/server/settings/components/btn';
import { FeedbackBar } from '@/features/server/settings/components/feedback-bar';
import { useFeedback } from '@/features/server/settings/use-feedback';
import { t } from '@/lib/i18n';
import { useCreateAutomation } from './api/actions/use-create-automation';
import { useCreateSecret } from './api/actions/use-create-secret';
import { useDeleteAutomation } from './api/actions/use-delete-automation';
import { useDeleteSecret } from './api/actions/use-delete-secret';
import { useImportAutomations } from './api/actions/use-import-automations';
import { usePreflightAutomation } from './api/actions/use-preflight-automation';
import { usePublishAutomation } from './api/actions/use-publish-automation';
import { useRestoreVersion } from './api/actions/use-restore-version';
import { useRunAutomation } from './api/actions/use-run-automation';
import { useSaveDraft } from './api/actions/use-save-draft';
import { useSaveNotificationRule } from './api/actions/use-save-notification-rule';
import { useStopRun } from './api/actions/use-stop-run';
import { useToggleAutomation } from './api/actions/use-toggle-automation';
import {
  useAutomationCapabilities,
  useAutomationDetail,
  useAutomationRuns,
  useAutomationSecrets,
  useAutomationTemplates,
  useAutomations,
  useSystemJobs,
} from './api/queries';
import { defaultNewDraft, type QuickTemplateItem } from './automations-format';
import { AutomationKpiStrip } from './components/automation-kpi-strip';
import { ExportAutomationDialog } from './components/dialogs/export-automation-dialog';
import { HostResourcePickerDialog } from './components/dialogs/host-resource-picker-dialog';
import { ImportAutomationDialog } from './components/dialogs/import-automation-dialog';
import { ExecutionHistoryTab } from './components/execution-history-tab';
import { ExecutionTab } from './components/execution-tab';
import { NotificationsTab } from './components/notifications-tab';
import { RunConsoleDrawer } from './components/run-console-drawer';
import { ScheduleTab } from './components/schedule-tab';
import { ScriptEditorTab } from './components/script-editor-tab';
import { ScriptListPane, type ScriptListFilters } from './components/script-list-pane';
import { SystemJobsTab } from './components/system-jobs-tab';
import { TemplatesTab } from './components/templates-tab';
import { VariablesTab } from './components/variables-tab';
import { VersionsTab } from './components/versions-tab';
import { WorkspaceHeader, type WorkspaceSubTab } from './components/workspace-header';

type TopTab = 'scripts' | 'history' | 'templates' | 'system-jobs';

export function AutomationsView() {
  const { activeId } = useActiveServer();
  return <AutomationsWorkspace key={activeId} />;
}

function AutomationsWorkspace() {
  const { isRemote, activeServer, hasScope } = useActiveServer();
  const me = useMe().data;
  const perms = me?.permissions ?? [];
  const canRemoteRead = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('automation:read'));
  const canRemoteManage = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('automation:manage'));
  const canRemoteRun = !isRemote || (activeServer.supportsRemoteAdmin && (hasScope('automation:run') || hasScope('automation:manage')));
  const canReadLogs = perms.includes('automation:read_logs') && canRemoteRead;
  const canEdit = perms.includes('automation:edit') && canRemoteManage;
  const canRun = perms.includes('automation:run') && canRemoteRun;
  const canPublish = perms.includes('automation:publish') && canRemoteManage;
  const canPrivileged = perms.includes('automation:privileged') && canRemoteManage;
  const canManageSecrets = perms.includes('automation:secrets') && canRemoteManage;

  const fb = useFeedback();
  const [topTab, setTopTab] = useState<TopTab>('scripts');
  const [subTab, setSubTab] = useState<WorkspaceSubTab>('script');
  const [filters, setFilters] = useState<ScriptListFilters>({ search: '', state: 'all', category: '', sort: 'name' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [editorRevision, setEditorRevision] = useState(0);
  const [preflight, setPreflight] = useState<AutomationPreflightResult | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showHostPicker, setShowHostPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<AutomationSummary | null>(null);

  const listQuery = useAutomations({
    search: filters.search || undefined,
    state: filters.state !== 'all' ? filters.state : undefined,
    category: filters.category || undefined,
    sort: filters.sort,
  });
  const capabilitiesQuery = useAutomationCapabilities();
  const systemJobsQuery = useSystemJobs(topTab === 'system-jobs');
  const templatesQuery = useAutomationTemplates(topTab === 'templates');
  const secretsQuery = useAutomationSecrets(canEdit);

  const automations = useMemo(() => listQuery.data?.automations ?? [], [listQuery.data]);
  const activeSummary = automations.find((a) => a.id === selectedId) ?? automations[0] ?? null;
  const activeId = activeSummary?.id ?? null;

  const detailQuery = useAutomationDetail(activeId);
  const runsQuery = useAutomationRuns({ automationId: activeId ?? undefined, limit: 25 }, Boolean(activeId));

  const createMut = useCreateAutomation();
  const saveDraftMut = useSaveDraft();
  const publishMut = usePublishAutomation();
  const toggleMut = useToggleAutomation();
  const runMut = useRunAutomation();
  const stopMut = useStopRun();
  const preflightMut = usePreflightAutomation();
  const deleteMut = useDeleteAutomation();
  const restoreMut = useRestoreVersion();
  const importMut = useImportAutomations();
  const createSecretMut = useCreateSecret();
  const deleteSecretMut = useDeleteSecret();
  const saveNotifMut = useSaveNotificationRule();

  const detail = detailQuery.data;
  const defaultRunAs = capabilitiesQuery.data?.defaultRunAs ?? 'servix';

  // Server baseline payload for the currently selected automation
  const serverPayload = useMemo<AutomationDraftPayload>(() => {
    if (!detail) return defaultNewDraft(defaultRunAs);
    if (detail.draft) {
      return {
        name: detail.draft.name,
        description: detail.draft.description,
        category: detail.draft.category,
        tags: detail.draft.tags,
        language: detail.draft.language,
        source: detail.draft.source,
        trigger: detail.draft.trigger,
        policy: detail.draft.policy,
        note: detail.draft.note,
      };
    }
    return {
      name: detail.name,
      description: detail.description,
      category: detail.category,
      tags: detail.tags,
      language: detail.language,
      source: detail.publishedSource ?? '',
      trigger: detail.trigger,
      policy: detail.publishedPolicy ?? defaultNewDraft(defaultRunAs).policy,
    };
  }, [detail, defaultRunAs]);

  const serverKey = detail ? `${detail.id}:${detail.updatedAt}:${detail.currentVersionId ?? 'draft'}:${editorRevision}` : '';
  const [localEdit, setLocalEdit] = useState<{ key: string; data: AutomationDraftPayload } | null>(null);
  const form = localEdit && localEdit.key === serverKey ? localEdit.data : serverPayload;
  const dirty = Boolean(activeId && localEdit && localEdit.key === serverKey && JSON.stringify(localEdit.data) !== JSON.stringify(serverPayload));

  const updateForm = (patch: Partial<AutomationDraftPayload>) => {
    setLocalEdit({ key: serverKey, data: { ...form, ...patch } });
  };

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setSelectedRunId(null);
    setPreflight(null);
    setLocalEdit(null);
  };

  const handleCreateNew = async (initial?: Partial<AutomationDraftPayload>) => {
    try {
      const base = defaultNewDraft(defaultRunAs);
      const created = await createMut.mutateAsync({ ...base, ...initial });
      setTopTab('scripts');
      setSubTab('script');
      handleSelect(created.id);
      fb.setNotice(t('Created draft "{name}".', { name: created.name }));
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
    }
  };

  const handleSaveDraft = async (): Promise<boolean> => {
    if (!activeId) return false;
    try {
      await saveDraftMut.mutateAsync({ id: activeId, patch: form });
      setLocalEdit(null);
      fb.setNotice(t('Draft saved without modifying the active schedule.'));
      return true;
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
      return false;
    }
  };

  const handlePublish = async () => {
    if (!activeId) return;
    try {
      // Save pending local edits (or ensure a DB draft exists) before publishing
      if (dirty || !detail?.draft) {
        await saveDraftMut.mutateAsync({ id: activeId, patch: form });
      }
      const res = await publishMut.mutateAsync({
        id: activeId,
        note: form.note ?? '',
        enableSchedule: form.trigger.type === 'manual' ? true : form.trigger.enabled,
      });
      setLocalEdit(null);
      setPreflight(null);
      fb.setNotice(t('Published {name} v{v}.', { name: res.summary.name, v: res.version.version }));
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
    }
  };

  const handleToggle = async (target: AutomationSummary, nextEnabled: boolean) => {
    try {
      await toggleMut.mutateAsync({ id: target.id, enabled: nextEnabled });
      fb.setNotice(nextEnabled ? t('Enabled {name}.', { name: target.name }) : t('Disabled {name}.', { name: target.name }));
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
    }
  };

  const handleRun = async (target: AutomationSummary, watch: boolean) => {
    try {
      const started = await runMut.mutateAsync({ id: target.id });
      if (watch) {
        setSelectedId(target.id);
        setSelectedRunId(started.runId);
      }
      fb.setNotice(t('Started run {runId} for {name}.', { runId: started.runId, name: target.name }));
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
    }
  };

  const handleStop = async (runId: string) => {
    try {
      await stopMut.mutateAsync(runId);
      fb.setNotice(t('Stop signal sent to run {runId}.', { runId }));
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
    }
  };

  const handlePreflight = async () => {
    if (!activeId) return;
    try {
      const result = await preflightMut.mutateAsync({
        id: activeId,
        payload: {
          language: form.language,
          source: form.source,
          trigger: form.trigger,
          policy: form.policy,
        },
      });
      setPreflight(result);
    } catch (e) {
      if (e instanceof Error) fb.setError(e.message);
    }
  };

  const handleApplyTemplateInEditor = (tpl: QuickTemplateItem) => {
    updateForm({
      language: tpl.language,
      category: tpl.category,
      source: tpl.source,
      trigger: tpl.schedule
        ? { ...form.trigger, type: 'cron', expression: tpl.schedule, enabled: false }
        : form.trigger,
    });
    setEditorRevision((n) => n + 1);
    fb.setNotice(t('Loaded template "{name}" into the draft editor.', { name: tpl.name }));
  };

  const handleUseTemplateAsDraft = async (tpl: AutomationTemplate, vars: AutomationVariable[]) => {
    const base = defaultNewDraft(tpl.privileged && canPrivileged ? 'root' : defaultRunAs);
    await handleCreateNew({
      name: tpl.name,
      description: tpl.description,
      category: tpl.category,
      language: tpl.language,
      source: tpl.source,
      trigger: tpl.recommendedSchedule
        ? {
            type: 'cron',
            expression: tpl.recommendedSchedule,
            runAt: null,
            timezone: null,
            enabled: false,
            catchUpPolicy: 'skip',
            maxCatchUp: 1,
          }
        : base.trigger,
      policy: {
        ...base.policy,
        variables: vars,
      },
    });
  };

  const handleDuplicate = async (target: AutomationSummary) => {
    if (detail && detail.id === target.id) {
      await handleCreateNew({
        ...serverPayload,
        name: `${target.name}-copy`.slice(0, 80),
        trigger: { ...serverPayload.trigger, enabled: false },
      });
      return;
    }
    await handleCreateNew({
      name: `${target.name}-copy`.slice(0, 80),
      description: target.description,
      category: target.category,
      language: target.language,
    });
  };

  const handleImportSystemJob = async (job: SystemCronJob) => {
    await handleCreateNew({
      name: job.name,
      description: t('Imported from {source} (runs as {user})', { source: job.source, user: job.user }),
      category: 'custom',
      language: 'sh',
      source: `#!/bin/sh\n# Imported from ${job.source}\n${job.command}\n`,
      trigger: {
        type: job.schedule === '@reboot' ? 'boot' : 'cron',
        expression: job.schedule === '@reboot' ? null : job.schedule,
        runAt: null,
        timezone: null,
        enabled: false,
        catchUpPolicy: 'skip',
        maxCatchUp: 1,
      },
    });
  };

  const activeRuns = runsQuery.data?.runs ?? [];
  const currentlyRunning = activeRuns.find((r) => r.status === 'running' || r.status === 'queued') ?? null;

  const topTabs: { id: TopTab; label: string; icon: typeof SquareTerminal; count?: number }[] = [
    { id: 'scripts', label: t('My Scripts'), icon: SquareTerminal, count: listQuery.data?.totalCount },
    { id: 'history', label: t('Execution History'), icon: History },
    { id: 'templates', label: t('Templates'), icon: FileCode2 },
    { id: 'system-jobs', label: t('System Jobs'), icon: ServerCog, count: systemJobsQuery.data?.length },
  ];

  return (
    <main className="flex min-h-0 flex-col gap-[0.7rem] overflow-hidden p-[0.9rem] lg:col-span-2 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      {/* Breadcrumb + Header */}
      <header className="flex flex-wrap items-center justify-between gap-[0.65rem]">
        <div className="min-w-0">
          <nav aria-label={t('Breadcrumb')} className="mb-[0.2rem] flex items-center gap-[0.3rem] text-[0.72rem] text-muted">
            <Link href="/settings" className="hover:text-white">
              {t('Settings')}
            </Link>
            <ChevronRight className="h-[0.78rem] w-[0.78rem]" />
            <span className="text-ink">{t('Automation')}</span>
          </nav>
          <div className="flex items-center gap-[0.55rem]">
            <div className="flex h-[2.2rem] w-[2.2rem] items-center justify-center rounded-[0.5rem] bg-[#7c3aed]/25 text-purple">
              <SquareTerminal className="h-[1.25rem] w-[1.25rem]" />
            </div>
            <div>
              <div className="flex items-center gap-[0.45rem]">
                <h1 className="text-[1.15rem] font-semibold text-white">{t('Automation')}</h1>
              </div>
              <p className="text-[0.74rem] text-muted">
                {t('Create, schedule, execute and monitor Linux server scripts across your host.')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-[0.45rem]">
          {canEdit && (
            <Btn variant="outline" size="sm" icon={<Upload className="h-[0.8rem] w-[0.8rem]" />} onClick={() => setShowImport(true)}>
              {t('Import Scripts')}
            </Btn>
          )}
          {canReadLogs && automations.length > 0 && (
            <Btn variant="outline" size="sm" icon={<Download className="h-[0.8rem] w-[0.8rem]" />} onClick={() => setShowExport(true)}>
              {t('Export')}
            </Btn>
          )}
          {canEdit && (
            <Btn
              variant="primary"
              size="sm"
              disabled={createMut.isPending}
              icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}
              onClick={() => void handleCreateNew()}
            >
              {t('New Script')}
            </Btn>
          )}
        </div>
      </header>

      {isRemote && !canEdit && !canRun && <RemoteReadOnlyBanner />}

      {/* Slim KPI Strip + Cron Warning */}
      <AutomationKpiStrip overview={listQuery.data} />

      {/* Inline Feedback Bar */}
      {(fb.error || fb.notice || listQuery.error) && (
        <FeedbackBar
          error={fb.error ?? (listQuery.error instanceof Error ? listQuery.error.message : undefined)}
          notice={fb.notice}
          onDismiss={fb.dismiss}
        />
      )}

      {/* Hybrid Top-Level Workspace Tabs */}
      <div role="tablist" aria-label={t('Automation views')} className="flex items-center gap-[0.25rem] border-b border-line">
        {topTabs.map((tab) => {
          const Icon = tab.icon;
          const active = topTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTopTab(tab.id)}
              className={`inline-flex items-center gap-[0.4rem] border-b-2 px-[0.85rem] py-[0.5rem] text-[0.78rem] font-medium whitespace-nowrap transition-colors ${
                active ? 'border-purple text-white' : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-[0.88rem] w-[0.88rem]" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className="rounded-full bg-panel-3 px-[0.38rem] py-[0.04rem] text-[0.65rem] text-ink-2 tabular-nums">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      {topTab === 'scripts' && (
        <div className="flex min-h-0 flex-1 flex-col gap-[0.6rem] overflow-hidden">
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-[0.65rem] overflow-hidden lg:grid-cols-[19rem_minmax(0,1fr)]">
            <ScriptListPane
              automations={automations}
              selectedId={activeId}
              filters={filters}
              canEdit={canEdit}
              canRun={canRun}
              canPublish={canPublish}
              onSelect={handleSelect}
              onFilterChange={(p) => setFilters((f) => ({ ...f, ...p }))}
              onRun={(a) => void handleRun(a, true)}
              onDuplicate={(a) => void handleDuplicate(a)}
              onToggle={(a) => void handleToggle(a, !a.enabled)}
              onDelete={(a) => setConfirmDelete(a)}
            />

            <section className="flex min-h-0 flex-col overflow-hidden rounded-[0.6rem] border border-line bg-panel">
              {!activeSummary ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-[0.65rem] p-[2rem] text-center">
                  <Clock className="h-[2rem] w-[2rem] text-subtle" />
                  <h2 className="text-[0.95rem] font-semibold text-white">{t('No automation scripts yet')}</h2>
                  <p className="max-w-[24rem] text-[0.76rem] text-muted">
                    {t('Create your first script from scratch or start from a template to automate server backups, maintenance, and health checks.')}
                  </p>
                  {canEdit && (
                    <div className="flex items-center gap-[0.5rem]">
                      <Btn variant="primary" size="sm" icon={<Plus className="h-[0.85rem] w-[0.85rem]" />} onClick={() => void handleCreateNew()}>
                        {t('New Script')}
                      </Btn>
                      <Btn variant="outline" size="sm" onClick={() => setTopTab('templates')}>
                        {t('Browse Templates')}
                      </Btn>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <WorkspaceHeader
                    name={form.name}
                    summary={activeSummary}
                    dirty={dirty}
                    saving={saveDraftMut.isPending}
                    publishing={publishMut.isPending}
                    running={runMut.isPending}
                    activeRunId={currentlyRunning?.id ?? null}
                    subTab={subTab}
                    canEdit={canEdit}
                    canPublish={canPublish}
                    canRun={canRun}
                    onNameChange={(name) => updateForm({ name })}
                    onToggleEnabled={(enabled) => void handleToggle(activeSummary, enabled)}
                    onSaveDraft={() => void handleSaveDraft()}
                    onPublish={() => void handlePublish()}
                    onRunNow={() => void handleRun(activeSummary, true)}
                    onRunBackground={() => void handleRun(activeSummary, false)}
                    onStopRun={() => {
                      if (currentlyRunning) void handleStop(currentlyRunning.id);
                    }}
                    onDuplicate={() => void handleDuplicate(activeSummary)}
                    onDelete={() => setConfirmDelete(activeSummary)}
                    onSubTabChange={setSubTab}
                  />

                  {subTab === 'script' && (
                    <ScriptEditorTab
                      editorKey={serverKey}
                      language={form.language}
                      source={form.source}
                      variableCount={form.policy.variables.length}
                      capabilities={capabilitiesQuery.data}
                      preflight={preflight}
                      preflighting={preflightMut.isPending}
                      canEdit={canEdit}
                      canReadSource={canReadLogs}
                      dirty={dirty}
                      onLanguageChange={(language) => updateForm({ language })}
                      onSourceChange={(source) => updateForm({ source })}
                      onPreflight={() => void handlePreflight()}
                      onSaveDraft={() => void handleSaveDraft()}
                      onApplyTemplate={handleApplyTemplateInEditor}
                      onOpenVariables={() => setSubTab('variables')}
                      onOpenHostPicker={() => setShowHostPicker(true)}
                      onViewAllTemplates={() => setTopTab('templates')}
                    />
                  )}

                  {subTab === 'schedule' && (
                    <ScheduleTab
                      lowTraffic={form.tags.includes('low-traffic')}
                      onLowTrafficChange={on => updateForm({ tags: on ? [...form.tags, 'low-traffic'] : form.tags.filter(tag => tag !== 'low-traffic') })}
                      trigger={form.trigger}
                      policy={form.policy}
                      capabilities={capabilitiesQuery.data}
                      disabled={!canEdit}
                      onTriggerChange={(trigger) => updateForm({ trigger })}
                      onPolicyChange={(policy) => updateForm({ policy })}
                    />
                  )}

                  {subTab === 'execution' && (
                    <ExecutionTab
                      draft={form}
                      capabilities={capabilitiesQuery.data}
                      disabled={!canEdit}
                      canPrivileged={canPrivileged}
                      onChange={updateForm}
                    />
                  )}

                  {subTab === 'variables' && (
                    <VariablesTab
                      variables={form.policy.variables}
                      secretBindings={form.policy.secretBindings}
                      secrets={secretsQuery.data ?? []}
                      disabled={!canEdit}
                      canManageSecrets={canManageSecrets}
                      creatingSecret={createSecretMut.isPending}
                      onChangeVariables={(variables) => updateForm({ policy: { ...form.policy, variables } })}
                      onChangeSecretBindings={(secretBindings) => updateForm({ policy: { ...form.policy, secretBindings } })}
                      onCreateSecret={async (payload) => {
                        try {
                          const created = await createSecretMut.mutateAsync(payload);
                          fb.setNotice(t('Stored secret "{name}" securely on host.', { name: created.name }));
                        } catch (e) {
                          if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
                        }
                      }}
                      onDeleteSecret={async (secretId) => {
                        try {
                          await deleteSecretMut.mutateAsync(secretId);
                          fb.setNotice(t('Deleted secret reference.'));
                        } catch (e) {
                          if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
                        }
                      }}
                    />
                  )}

                  {subTab === 'notifications' && (
                    <NotificationsTab
                      automationId={activeSummary.id}
                      rule={detail?.notificationRule ?? null}
                      disabled={!canEdit}
                      saving={saveNotifMut.isPending}
                      onSave={async (rule) => {
                        try {
                          await saveNotifMut.mutateAsync({ id: activeSummary.id, rule });
                          fb.setNotice(t('Saved notification rules for {name}.', { name: activeSummary.name }));
                        } catch (e) {
                          if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
                        }
                      }}
                    />
                  )}

                  {subTab === 'versions' && (
                    <VersionsTab
                      versions={detail?.latestVersions ?? []}
                      currentSource={form.source}
                      currentVersionId={activeSummary.currentVersionId}
                      canEdit={canEdit}
                      canReadSource={canReadLogs}
                      restoring={restoreMut.isPending}
                      onRestore={async (versionId) => {
                        if (!activeId) return;
                        try {
                          await restoreMut.mutateAsync({ id: activeId, versionId });
                          setLocalEdit(null);
                          setEditorRevision((n) => n + 1);
                          setSubTab('script');
                          fb.setNotice(t('Restored {versionId} into a draft. Review and click Publish when ready.', { versionId }));
                        } catch (e) {
                          if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
                        }
                      }}
                    />
                  )}
                </>
              )}
            </section>
          </div>

          {/* Bottom Split Pane: Run History + Live Logs/Output (matches mockup) */}
          {activeSummary && (
            <RunConsoleDrawer
              runs={activeRuns}
              selectedRunId={selectedRunId}
              canReadLogs={canReadLogs}
              canRun={canRun}
              refreshing={runsQuery.isFetching}
              onSelectRun={setSelectedRunId}
              onRefresh={() => void runsQuery.refetch()}
              onStopRun={(runId) => void handleStop(runId)}
            />
          )}
        </div>
      )}

      {topTab === 'history' && (
        <ExecutionHistoryTab
          automations={automations}
          canReadLogs={canReadLogs}
          canRun={canRun}
          onStopRun={(runId) => void handleStop(runId)}
        />
      )}

      {topTab === 'templates' && (
        <TemplatesTab
          templates={templatesQuery.data ?? []}
          loading={templatesQuery.isLoading}
          canEdit={canEdit}
          onUseTemplate={(tpl, vars) => void handleUseTemplateAsDraft(tpl, vars)}
        />
      )}

      {topTab === 'system-jobs' && (
        <SystemJobsTab
          jobs={systemJobsQuery.data ?? []}
          loading={systemJobsQuery.isLoading}
          refreshing={systemJobsQuery.isFetching}
          canEdit={canEdit}
          onRefresh={() => void systemJobsQuery.refetch()}
          onImportAsDraft={(job) => void handleImportSystemJob(job)}
        />
      )}

      {/* Dialogs */}
      {showImport && (
        <ImportAutomationDialog
          busy={importMut.isPending}
          onClose={() => setShowImport(false)}
          onImport={async (payload) => {
            try {
              const res = await importMut.mutateAsync(payload);
              setShowImport(false);
              if (res.automations[0]) {
                setTopTab('scripts');
                handleSelect(res.automations[0].id);
              }
              fb.setNotice(t('Imported {count} disabled draft(s). Review before publishing.', { count: res.imported }));
            } catch (e) {
              if (e instanceof Error && e.message !== 'Cancelled') fb.setError(e.message);
            }
          }}
        />
      )}

      {showExport && <ExportAutomationDialog automations={automations} onClose={() => setShowExport(false)} />}

      {showHostPicker && (
        <HostResourcePickerDialog
          onClose={() => setShowHostPicker(false)}
          onInsertVariable={(key, value) => {
            const filtered = form.policy.variables.filter((v) => v.key !== key);
            updateForm({ policy: { ...form.policy, variables: [...filtered, { key, value }] } });
            fb.setNotice(t('Bound {key}={value} in Variables & Secrets.', { key, value }));
          }}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t('Delete Automation')}
          body={t('Delete "{name}" and all published revisions and run history? This cannot be undone.', {
            name: confirmDelete.name,
          })}
          confirm={t('Delete')}
          onClose={() => setConfirmDelete(null)}
          onConfirm={async () => {
            const target = confirmDelete;
            await deleteMut.mutateAsync(target.id);
            if (selectedId === target.id) setSelectedId(null);
            fb.setNotice(t('Deleted "{name}".', { name: target.name }));
          }}
        />
      )}
    </main>
  );
}

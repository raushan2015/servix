// Author: RAUSHAN KUMAR CHAUDHARY
import type { JobCategory, JobsOverview, ScheduledJob } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

type EditableCategory = Exclude<JobCategory, 'system'>;

const CATEGORIES: { value: EditableCategory; label: string }[] = [
  { value: 'maintenance', label: tk('Maintenance') },
  { value: 'backup', label: tk('Backup') },
  { value: 'updates', label: tk('Updates') },
  { value: 'monitoring', label: tk('Monitoring') },
  { value: 'docker', label: tk('Docker') },
  { value: 'database', label: tk('Database') },
  { value: 'sync', label: tk('Sync') },
  { value: 'reports', label: tk('Reports') },
  { value: 'custom', label: tk('Custom') },
];

const SCHEDULE_PRESETS: { expr: string; label: string }[] = [
  { expr: '*/15 * * * *', label: tk('Every 15m') },
  { expr: '0 * * * *', label: tk('Hourly') },
  { expr: '0 3 * * *', label: tk('Daily 03:00') },
  { expr: '0 4 * * 0', label: tk('Weekly Sun') },
  { expr: '0 2 1 * *', label: tk('Monthly 1st') },
  { expr: '@reboot', label: tk('At startup') },
];

interface JobFormState {
  id?: string;
  name: string;
  description: string;
  schedule: string;
  command: string;
  category: EditableCategory;
  enabled: boolean;
}

const EMPTY_FORM: JobFormState = {
  name: '',
  description: '',
  schedule: '0 3 * * *',
  command: '',
  category: 'maintenance',
  enabled: true,
};

export function JobsSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRun = canManage || can('automation:run');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<JobFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ScheduledJob | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'jobs'],
    queryFn: () => api<JobsOverview>('/server/jobs'),
  });

  const runJob = useMutation({
    mutationFn: (id: string) =>
      api('/server/jobs/run', {
        method: 'POST',
        body: JSON.stringify({ id }),
        requiresStepUp: true,
        targetResource: id,
        remoteActionLabel: 'Run scheduled job',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Scheduled job started.') });
      void invalidate(['server', scopeId, 'settings', 'jobs']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not run job.'),
      }),
  });

  const toggleJob = useMutation({
    mutationFn: (body: { id: string; enabled: boolean }) =>
      api('/server/jobs/enable', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: body.id,
        remoteActionLabel: body.enabled ? 'Enable scheduled job' : 'Disable scheduled job',
      }),
    onSuccess: (_res, vars) => {
      setFeedback({
        tone: 'ok',
        text: vars.enabled ? t('Scheduled job enabled.') : t('Scheduled job disabled.'),
      });
      void invalidate(['server', scopeId, 'settings', 'jobs']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not update job.'),
      }),
  });

  const saveJob = useMutation({
    mutationFn: (payload: JobFormState) =>
      api('/server/jobs', {
        method: 'POST',
        body: JSON.stringify({
          ...(payload.id ? { id: payload.id } : {}),
          name: payload.name.trim(),
          description: payload.description.trim(),
          schedule: payload.schedule.trim(),
          command: payload.command.trim(),
          category: payload.category,
          enabled: payload.enabled,
        }),
        requiresStepUp: true,
        targetResource: payload.name.trim() || 'scheduled-job',
        remoteActionLabel: payload.id ? `Update scheduled job ${payload.name.trim()}` : `Create scheduled job ${payload.name.trim()}`,
      }),
    onSuccess: (_res, vars) => {
      setEditorOpen(false);
      setForm(EMPTY_FORM);
      setFormError(null);
      setFeedback({
        tone: 'ok',
        text: vars.id ? t('Scheduled job updated.') : t('Scheduled job created.'),
      });
      void invalidate(['server', scopeId, 'settings', 'jobs']);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : t('Could not save job.'));
    },
  });

  const deleteJob = useMutation({
    mutationFn: (id: string) =>
      api('/server/jobs/delete', {
        method: 'POST',
        body: JSON.stringify({ id }),
        requiresStepUp: true,
        targetResource: id,
        remoteActionLabel: `Delete scheduled job ${id}`,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      setFeedback({ tone: 'ok', text: t('Scheduled job deleted.') });
      void invalidate(['server', scopeId, 'settings', 'jobs']);
    },
    onError: (err) => {
      setPendingDelete(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not delete job.'),
      });
    },
  });

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (job: ScheduledJob) => {
    setForm({
      id: job.id,
      name: job.name,
      description: job.description ?? '',
      schedule: job.schedule,
      command: job.command,
      category: job.category === 'system' ? 'custom' : job.category,
      enabled: job.enabled,
    });
    setFormError(null);
    setEditorOpen(true);
  };

  const openDuplicate = (job: ScheduledJob) => {
    setForm({
      name: `${job.name} (copy)`.slice(0, 80),
      description: job.description ?? '',
      schedule: job.schedule,
      command: job.command,
      category: job.category === 'system' ? 'maintenance' : job.category,
      enabled: false,
    });
    setFormError(null);
    setEditorOpen(true);
  };

  const data = jobsQuery.data;

  return (
    <SettingsSectionShell
      loading={jobsQuery.isPending && !data}
      error={jobsQuery.isError && !data ? jobsQuery.error : null}
      onRetry={() => void jobsQuery.refetch()}
      refreshing={jobsQuery.isRefetching}
      onRefresh={() => void jobsQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              {
                label: t('Cron Daemon'),
                value: data.cronRunning ? t('Running') : t('Stopped'),
                tone: data.cronRunning ? 'ok' : 'error',
              },
              { label: t('24h Success'), value: String(data.success24h), tone: 'ok' },
              {
                label: t('24h Failed'),
                value: String(data.failed24h),
                tone: data.failed24h > 0 ? 'error' : 'default',
              },
            ]}
          />

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>
                {t('Cron Jobs')} ({data.jobs.length})
              </Text>
              {canManage ? (
                <Button label={t('Add Job')} size="sm" onPress={openCreate} />
              ) : null}
            </View>
            {data.jobs.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No scheduled jobs found.')}</Text>
              </View>
            ) : (
              data.jobs.map((job, idx) => (
                <View
                  key={job.id}
                  style={[styles.jobRow, idx < data.jobs.length - 1 && styles.jobRowBorder]}
                >
                  <View style={styles.jobHeader}>
                    <View style={styles.jobTitleWrap}>
                      <Text style={styles.jobName} numberOfLines={1}>
                        {job.name}
                      </Text>
                      <Text style={styles.jobSchedule}>{job.schedule}</Text>
                    </View>
                    <StatusPill
                      label={job.enabled ? t('Enabled') : t('Disabled')}
                      tone={job.enabled ? 'success' : 'neutral'}
                    />
                  </View>

                  {job.description ? (
                    <Text style={styles.jobDescription} numberOfLines={2}>
                      {job.description}
                    </Text>
                  ) : null}

                  <Text style={styles.jobCommand} numberOfLines={2}>
                    {job.command}
                  </Text>

                  {!job.managed && job.source ? (
                    <Text style={sectionStyles.mutedText}>
                      {t('System job ({source})', { source: job.source })}
                    </Text>
                  ) : null}

                  {canManage || canRun ? (
                    <View style={styles.jobActions}>
                      {canRun && (job.managed || job.user === 'root') ? (
                        <Button
                          label={t('Run')}
                          size="sm"
                          variant="secondary"
                          loading={runJob.isPending && runJob.variables === job.id}
                          onPress={() => runJob.mutate(job.id)}
                        />
                      ) : null}
                      {canManage && job.managed ? (
                        <>
                          <Button
                            label={job.enabled ? t('Disable') : t('Enable')}
                            size="sm"
                            variant="secondary"
                            loading={toggleJob.isPending && toggleJob.variables?.id === job.id}
                            onPress={() =>
                              toggleJob.mutate({ id: job.id, enabled: !job.enabled })
                            }
                          />
                          <Button
                            label={t('Edit')}
                            size="sm"
                            variant="secondary"
                            onPress={() => openEdit(job)}
                          />
                          <Button
                            label={t('Delete')}
                            size="sm"
                            variant="danger"
                            onPress={() => setPendingDelete(job)}
                          />
                        </>
                      ) : canManage ? (
                        <Button
                          label={t('Duplicate')}
                          size="sm"
                          variant="ghost"
                          onPress={() => openDuplicate(job)}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ))
            )}
          </Card>
        </>
      ) : null}

      <Sheet
        fullScreen
        visible={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setFormError(null);
        }}
        title={form.id ? t('Edit Scheduled Job') : t('New Scheduled Job')}
        subtitle={t("Runs as root from the server's crontab. Output and exit codes are recorded.")}
        testID="job-editor-modal"
        footer={
          <>
            <Button
              label={t('Cancel')}
              variant="secondary"
              onPress={() => {
                setEditorOpen(false);
                setFormError(null);
              }}
            />
            <Button
              label={form.id ? t('Save Job') : t('Create Job')}
              loading={saveJob.isPending}
              disabled={!form.name.trim() || !form.schedule.trim() || !form.command.trim()}
              onPress={() => {
                setFormError(null);
                saveJob.mutate(form);
              }}
            />
          </>
        }
      >
        <View style={styles.editorStack}>
          <TextField
            label={t('Name *')}
            placeholder={t('Nightly cleanup')}
            value={form.name}
            onChangeText={(name) => setForm((cur) => ({ ...cur, name }))}
          />

          <TextField
            label={t('Description')}
            placeholder={t('Optional summary of what this job does')}
            value={form.description}
            onChangeText={(description) => setForm((cur) => ({ ...cur, description }))}
          />

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>{t('Category')}</Text>
            <View style={styles.chipsRow}>
              {CATEGORIES.map((cat) => (
                <Pressable
                  key={cat.value}
                  accessibilityRole="button"
                  onPress={() => setForm((cur) => ({ ...cur, category: cat.value }))}
                  style={[styles.chip, form.category === cat.value && styles.chipActive]}
                >
                  <Text style={styles.chipText}>{t(cat.label)}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <TextField
            label={t('Cron Schedule *')}
            placeholder="0 3 * * *"
            hint={t('Standard 5-field cron expression or @reboot')}
            value={form.schedule}
            onChangeText={(schedule) => setForm((cur) => ({ ...cur, schedule }))}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.monoInput}
          />

          <View style={styles.chipsRow}>
            {SCHEDULE_PRESETS.map((preset) => (
              <Pressable
                key={preset.expr}
                accessibilityRole="button"
                onPress={() => setForm((cur) => ({ ...cur, schedule: preset.expr }))}
                style={[styles.chip, form.schedule.trim() === preset.expr && styles.chipActive]}
              >
                <Text style={styles.chipText}>{t(preset.label)}</Text>
              </Pressable>
            ))}
          </View>

          <TextField
            label={t('Command *')}
            placeholder={'#!/bin/sh\nfind /tmp -mtime +7 -delete'}
            hint={t('Shell command or script executed with /bin/sh as root.')}
            value={form.command}
            onChangeText={(command) => setForm((cur) => ({ ...cur, command }))}
            multiline
            numberOfLines={9}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.commandBox}
          />

          <View style={styles.switchRow}>
            <View style={styles.switchLabelWrap}>
              <Text style={styles.switchTitle}>{t('Enabled')}</Text>
              <Text style={sectionStyles.mutedText}>
                {t('Turn off to keep the job saved without running on schedule.')}
              </Text>
            </View>
            <Switch
              accessibilityLabel={t('Enabled')}
              value={form.enabled}
              onValueChange={(enabled) => setForm((cur) => ({ ...cur, enabled }))}
              trackColor={{ false: colors.lineStrong, true: colors.brandDeep }}
              thumbColor={colors.white}
            />
          </View>

          {formError ? (
            <View accessibilityRole="alert" style={styles.errorBox}>
              <Text style={styles.errorText}>{formError}</Text>
            </View>
          ) : null}
        </View>
      </Sheet>

      <ConfirmSheet
        visible={Boolean(pendingDelete)}
        title={t('Delete {name}?', { name: pendingDelete?.name ?? '' })}
        message={t(
          'This removes the scheduled job from the crontab together with its run history. Script files on disk are not touched.',
        )}
        confirmLabel={t('Delete Job')}
        danger
        loading={deleteJob.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteJob.mutate(pendingDelete.id);
        }}
      />
    </SettingsSectionShell>
  );
}

const styles = StyleSheet.create({
  jobRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: 6,
  },
  jobRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  jobHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  jobTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  jobName: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  jobSchedule: {
    color: colors.brand2,
    fontFamily: 'monospace',
    fontSize: 11.5,
  },
  jobDescription: {
    color: colors.ink2,
    fontSize: 12,
    lineHeight: 17,
  },
  jobCommand: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 11.5,
    backgroundColor: colors.app,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  jobActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 4,
  },
  editorStack: {
    gap: spacing.md,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.ink2,
    fontSize: 13,
    fontWeight: '600',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  chipText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  monoInput: {
    fontFamily: 'monospace',
    fontSize: 13.5,
  },
  commandBox: {
    fontFamily: 'monospace',
    fontSize: 13,
    minHeight: 190,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.card,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
  },
  switchLabelWrap: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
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
    fontSize: 12.5,
    fontWeight: '600',
  },
});

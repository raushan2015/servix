// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConfigDirEntry, ConfigFile } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { qs } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';
import { colors, radii, spacing } from '@/lib/theme';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
} from '../shared';

export function ConfigFilesSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('system:config');
  const [dir, setDir] = useState('/etc');
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const listQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'config-files', 'list', dir],
    queryFn: () =>
      api<ConfigDirEntry[]>(`/server/config-files/list${qs({ path: dir })}`),
    enabled: Boolean(serverId && canRead),
  });
  const fileQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'config-files', 'read', activeFile],
    queryFn: () =>
      api<ConfigFile>(`/server/config-files${qs({ path: activeFile })}`),
    enabled: Boolean(activeFile && canRead),
  });

  const saveFile = useMutation({
    mutationFn: () =>
      api<ConfigFile>('/server/config-files', {
        method: 'POST',
        body: JSON.stringify({
          path: activeFile,
          content: draft ?? fileQuery.data?.content ?? '',
          expectedModifiedAt: fileQuery.data?.modifiedAt ?? undefined,
        }),
        requiresStepUp: true,
        targetResource: activeFile ?? undefined,
        remoteActionLabel: `Save configuration file ${activeFile ?? ''}`,
      }),
    onSuccess: () => {
      setDraft(null);
      setActiveFile(null);
      setFeedback({ tone: 'ok', text: t('Configuration file saved (backup kept).') });
      void invalidate(['server', scopeId, 'settings', 'config-files']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not save configuration file.'),
      }),
  });

  const restoreFile = useMutation({
    mutationFn: (path: string) =>
      api<ConfigFile>('/server/config-files/restore', {
        method: 'POST',
        body: JSON.stringify({ path }),
        requiresStepUp: true,
        targetResource: path,
        remoteActionLabel: `Restore configuration backup for ${path}`,
      }),
    onSuccess: () => {
      setDraft(null);
      setFeedback({ tone: 'ok', text: t('Restored previous backup.') });
      void invalidate(['server', scopeId, 'settings', 'config-files']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not restore backup.'),
      }),
  });

  const entries = listQuery.data ?? [];
  const goParent = () => {
    if (dir === '/etc') return;
    const parts = dir.split('/').filter(Boolean);
    parts.pop();
    setDir(parts.length ? `/${parts.join('/')}` : '/etc');
  };

  return (
    <SettingsSectionShell
      loading={listQuery.isPending && !listQuery.data}
      error={listQuery.isError && !listQuery.data ? listQuery.error : null}
      onRetry={() => void listQuery.refetch()}
      refreshing={listQuery.isRefetching}
      onRefresh={() => void listQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      <Card style={sectionStyles.cardPad}>
        <View style={sectionStyles.rowActions}>
          <Text style={sectionStyles.sectionTitle}>{dir}</Text>
          {dir !== '/etc' ? (
            <Button label={t('Up')} size="sm" variant="secondary" onPress={goParent} />
          ) : null}
        </View>
        <Text style={sectionStyles.mutedText}>
          {t('Tap any folder to browse or any file under /etc to view and edit safely.')}
        </Text>
      </Card>

      <Card padded={false}>
        {entries.slice(0, 80).map((entry, idx) => (
          <ListRow
            key={entry.path}
            title={entry.dir ? `${entry.name}/` : entry.name}
            subtitle={entry.dir ? t('Directory') : bytes(entry.size)}
            trailing={
              <StatusPill label={entry.dir ? t('Dir') : t('File')} tone="neutral" />
            }
            borderBottom={idx < Math.min(entries.length, 80) - 1}
            onPress={() => {
              if (entry.dir) {
                setDir(entry.path);
              } else {
                setDraft(null);
                setActiveFile(entry.path);
              }
            }}
          />
        ))}
      </Card>

      <Sheet
        visible={Boolean(activeFile)}
        onClose={() => {
          setActiveFile(null);
          setDraft(null);
        }}
        title={activeFile ?? t('Configuration File')}
      >
        <View style={sectionStyles.sheetStack}>
          {fileQuery.isPending ? (
            <Text style={sectionStyles.mutedText}>{t('Loading file…')}</Text>
          ) : fileQuery.isError ? (
            <Text style={{ color: colors.red, fontSize: 12.5 }}>
              {fileQuery.error instanceof Error
                ? fileQuery.error.message
                : t('Could not read file.')}
            </Text>
          ) : (
            <>
              <TextInput
                multiline
                editable={canManage}
                value={draft ?? fileQuery.data?.content ?? ''}
                onChangeText={setDraft}
                style={{
                  minHeight: 220,
                  maxHeight: 340,
                  backgroundColor: colors.field,
                  borderWidth: 1,
                  borderColor: colors.lineStrong,
                  borderRadius: radii.md,
                  padding: spacing.sm,
                  color: colors.ink,
                  fontFamily: 'monospace',
                  fontSize: 11.5,
                  textAlignVertical: 'top',
                }}
              />
              {canManage ? (
                <View style={sectionStyles.rowActions}>
                  <Button
                    label={t('Save File')}
                    size="sm"
                    loading={saveFile.isPending}
                    onPress={() => saveFile.mutate()}
                  />
                  {fileQuery.data?.hasBackup && activeFile ? (
                    <Button
                      label={t('Restore Backup')}
                      size="sm"
                      variant="secondary"
                      loading={restoreFile.isPending}
                      onPress={() => restoreFile.mutate(activeFile)}
                    />
                  ) : null}
                </View>
              ) : null}
            </>
          )}
        </View>
      </Sheet>
    </SettingsSectionShell>
  );
}

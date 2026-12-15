// Author: RAUSHAN KUMAR CHAUDHARY
import type { SkillDetail, SkillItem, SkillLibrary, SkillSourceUpdate } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '@/features/server-settings/shared';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors } from '@/lib/theme';
import { useMobileServerApi } from '@/lib/use-server-api';

type SkillsTab = 'all' | 'installed' | 'updates';

export function SkillsView() {
  const { server, serverId } = useCurrentServer();
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const meQuery = useMe(serverId);
  const canManage =
    (!meQuery.data || hasPermission(meQuery.data, 'server:manage')) && can('ai:agents');

  const [tab, setTab] = useState<SkillsTab>('all');
  const [search, setSearch] = useState('');
  const [activeSkill, setActiveSkill] = useState<SkillItem | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const libQuery = useQuery({
    queryKey: ['server', scopeId, 'skills'],
    queryFn: () => api<SkillLibrary>('/skills'),
    enabled: Boolean(serverId && canManage),
  });

  const updatesQuery = useQuery({
    queryKey: ['server', scopeId, 'skills', 'updates'],
    queryFn: () => api<SkillSourceUpdate[]>('/skills/updates'),
    enabled: Boolean(serverId && canManage && tab === 'updates'),
  });

  const detailQuery = useQuery({
    queryKey: ['server', scopeId, 'skills', 'detail', activeSkill?.key ?? ''],
    queryFn: () =>
      api<SkillDetail>(
        `/skills/${encodeURIComponent(activeSkill!.source)}/${encodeURIComponent(activeSkill!.name)}`,
      ),
    enabled: Boolean(serverId && activeSkill),
  });

  const setInstalledMutation = useMutation({
    mutationFn: (skills: string[]) =>
      api('/skills/installed', {
        method: 'PUT',
        body: JSON.stringify({ skills }),
        targetResource: 'skills',
        remoteActionLabel: 'Update installed skills',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Installed skills updated.') });
      void invalidate(['server', scopeId, 'skills']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not update installed skills.'),
      }),
  });

  const setScriptsMutation = useMutation({
    mutationFn: (allow: boolean) =>
      api('/skills/scripts', {
        method: 'PUT',
        body: JSON.stringify({ allow }),
        targetResource: 'skills-scripts',
        remoteActionLabel: allow ? 'Allow skill scripts' : 'Disable skill scripts',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Skill scripts setting updated.') });
      void invalidate(['server', scopeId, 'skills']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not update setting.'),
      }),
  });

  const updateSourceMutation = useMutation({
    mutationFn: (source: string) =>
      api(`/skills/updates/${encodeURIComponent(source)}`, {
        method: 'POST',
        body: '{}',
        targetResource: source,
        remoteActionLabel: `Update skill source ${source}`,
      }),
    onSuccess: (_res, source) => {
      setFeedback({ tone: 'ok', text: t('Updated skill source "{source}".', { source }) });
      void invalidate(['server', scopeId, 'skills']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not update skill source.'),
      }),
  });

  const lib = libQuery.data;
  const installedKeys = useMemo(() => new Set(lib?.settings.installed ?? []), [lib?.settings.installed]);

  const toggleSkill = (skill: SkillItem) => {
    const next = new Set(installedKeys);
    if (next.has(skill.key)) {
      next.delete(skill.key);
    } else {
      next.add(skill.key);
    }
    setInstalledMutation.mutate([...next]);
  };

  const filteredSkills = useMemo(() => {
    const list = lib?.skills ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((s) => {
      if (tab === 'installed' && !installedKeys.has(s.key)) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [lib?.skills, tab, installedKeys, search]);

  if (!canManage) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="skills" title={t('Skills')} subtitle={server.name} />
        <View style={styles.centered}>
          <EmptyState
            title={t('Access restricted')}
            description={t('Skills requires the server:manage permission.')}
          />
        </View>
      </View>
    );
  }

  const updates = updatesQuery.data ?? [];

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="skills" title={t('Skills')} subtitle={server.name} />
      <RemotePeerBanner />

      <SettingsSectionShell
        loading={libQuery.isPending && !lib}
        error={libQuery.isError && !lib ? libQuery.error : null}
        onRetry={() => void libQuery.refetch()}
        refreshing={libQuery.isRefetching || updatesQuery.isRefetching}
        onRefresh={() => {
          void libQuery.refetch();
          if (tab === 'updates') void updatesQuery.refetch();
        }}
        feedback={feedback}
        onDismissFeedback={() => setFeedback(null)}
      >
        {lib ? (
          <>
            <StatMiniGrid
              items={[
                { label: t('Installed'), value: String(installedKeys.size), tone: 'ok' },
                { label: t('Library'), value: String(lib.skills.length) },
                { label: t('Sources'), value: String(lib.sources.length) },
              ]}
            />

            <Card style={sectionStyles.cardPad}>
              <Switch
                label={t('Include Skill Scripts')}
                description={t('Install companion helper scripts alongside SKILL.md files.')}
                value={lib.settings.allowScripts}
                onValueChange={(allow) => setScriptsMutation.mutate(allow)}
              />
            </Card>

            <FilterPills<SkillsTab>
              value={tab}
              onChange={setTab}
              options={[
                { key: 'all', label: `${t('All')} (${lib.skills.length})` },
                { key: 'installed', label: `${t('Installed')} (${installedKeys.size})` },
                { key: 'updates', label: t('Sources & Updates') },
              ]}
            />

            {tab !== 'updates' ? (
              <>
                <TextField
                  placeholder={t('Search skills by name, tag, or category…')}
                  value={search}
                  onChangeText={setSearch}
                />
                <Card padded={false}>
                  {filteredSkills.length === 0 ? (
                    <View style={sectionStyles.cardPad}>
                      <Text style={sectionStyles.mutedText}>{t('No matching skills.')}</Text>
                    </View>
                  ) : (
                    filteredSkills.slice(0, 60).map((skill, idx) => {
                      const isInstalled = installedKeys.has(skill.key);
                      return (
                        <ListRow
                          key={skill.key}
                          title={skill.name}
                          subtitle={`${skill.category || skill.source} · ${skill.description}`}
                          trailing={
                            <StatusPill
                              label={isInstalled ? t('Installed') : t('Available')}
                              tone={isInstalled ? 'success' : 'neutral'}
                            />
                          }
                          borderBottom={idx < Math.min(filteredSkills.length, 60) - 1}
                          onPress={() => setActiveSkill(skill)}
                        />
                      );
                    })
                  )}
                </Card>
              </>
            ) : (
              <Card padded={false}>
                <View style={sectionStyles.cardHeader}>
                  <Text style={sectionStyles.sectionTitle}>{t('Skill Sources')}</Text>
                </View>
                {updates.length === 0 ? (
                  <View style={sectionStyles.cardPad}>
                    <Text style={sectionStyles.mutedText}>
                      {updatesQuery.isPending ? t('Checking sources…') : t('No skill sources found.')}
                    </Text>
                  </View>
                ) : (
                  updates.map((src, idx) => (
                    <ListRow
                      key={src.id}
                      title={src.name}
                      subtitle={`${src.repository} · ${src.current.commit.slice(0, 7)}`}
                      trailing={
                        src.available ? (
                          <Button
                            label={t('Update')}
                            size="sm"
                            loading={updateSourceMutation.isPending && updateSourceMutation.variables === src.id}
                            onPress={() => updateSourceMutation.mutate(src.id)}
                          />
                        ) : (
                          <StatusPill label={t('Up to date')} tone="success" />
                        )
                      }
                      borderBottom={idx < updates.length - 1}
                    />
                  ))
                )}
              </Card>
            )}
          </>
        ) : null}
      </SettingsSectionShell>

      <Sheet
        visible={Boolean(activeSkill)}
        onClose={() => setActiveSkill(null)}
        title={activeSkill?.name ?? t('Skill')}
      >
        {activeSkill ? (
          <View style={sectionStyles.sheetStack}>
            <Card padded={false}>
              <ListRow title={t('Source')} subtitle={activeSkill.source} borderBottom />
              <ListRow title={t('Category')} subtitle={activeSkill.category || '—'} borderBottom />
              <ListRow title={t('Version & Size')} subtitle={`${activeSkill.version || '—'} · ${bytes(activeSkill.sizeBytes)}`} borderBottom />
              <ListRow title={t('Description')} subtitle={activeSkill.description || '—'} />
            </Card>

            <View style={sectionStyles.rowActions}>
              <Button
                label={installedKeys.has(activeSkill.key) ? t('Uninstall Skill') : t('Install Skill')}
                size="sm"
                variant={installedKeys.has(activeSkill.key) ? 'danger' : 'primary'}
                loading={setInstalledMutation.isPending}
                onPress={() => toggleSkill(activeSkill)}
              />
            </View>

            {detailQuery.isPending ? (
              <Text style={sectionStyles.mutedText}>{t('Loading SKILL.md…')}</Text>
            ) : detailQuery.data?.markdown ? (
              <Card style={sectionStyles.cardPad}>
                <Text style={sectionStyles.sectionTitle}>SKILL.md</Text>
                <Text style={sectionStyles.monoText}>
                  {detailQuery.data.markdown.slice(0, 2500)}
                </Text>
              </Card>
            ) : null}
          </View>
        ) : null}
      </Sheet>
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
});

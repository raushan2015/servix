// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  AuditLogRow,
  CompanyProfile,
  MemberRow,
  SettingsOverview,
} from '@servix/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '@/features/server-settings/shared';
import { serverApi } from '@/lib/api';
import { dateTime, uptimeLong } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors } from '@/lib/theme';

type PanelTab = 'overview' | 'workspace' | 'members' | 'email' | 'audit';

interface EmailServerInfo {
  configured?: boolean;
  host?: string | null;
  port?: number | null;
  from?: string | null;
}

interface PanelAddressInfo {
  primary?: string | null;
  https?: boolean;
  urls?: string[];
}

export function PanelSettingsView() {
  const router = useRouter();
  const qc = useQueryClient();
  const { server, serverId } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canManage = !meQuery.data || hasPermission(meQuery.data, 'server:manage');

  const [tab, setTab] = useState<PanelTab>('overview');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgTagline, setOrgTagline] = useState('');
  const [orgWebsite, setOrgWebsite] = useState('');

  const overviewQuery = useQuery({
    queryKey: ['server', serverId, 'panel-settings', 'overview'],
    queryFn: () => serverApi<SettingsOverview>(serverId, '/settings/overview'),
  });
  const companyQuery = useQuery({
    queryKey: ['server', serverId, 'panel-settings', 'company'],
    queryFn: () => serverApi<CompanyProfile>(serverId, '/settings/company'),
  });
  const membersQuery = useQuery({
    queryKey: ['server', serverId, 'panel-settings', 'members'],
    queryFn: () => serverApi<MemberRow[]>(serverId, '/settings/members'),
    enabled: tab === 'members',
  });
  const emailQuery = useQuery({
    queryKey: ['server', serverId, 'panel-settings', 'email'],
    queryFn: () => serverApi<EmailServerInfo>(serverId, '/settings/server/email'),
    enabled: tab === 'email',
  });
  const addrQuery = useQuery({
    queryKey: ['server', serverId, 'panel-settings', 'address'],
    queryFn: () => serverApi<PanelAddressInfo>(serverId, '/settings/server/address'),
    enabled: tab === 'email',
  });
  const auditQuery = useQuery({
    queryKey: ['server', serverId, 'panel-settings', 'audit'],
    queryFn: () =>
      serverApi<AuditLogRow[] | { items: AuditLogRow[] }>(serverId, '/settings/audit-logs'),
    enabled: tab === 'audit',
  });

  const saveCompany = useMutation({
    mutationFn: () => {
      const payload = {
        name: orgName.trim(),
        tagline: orgTagline.trim() || null,
        website: orgWebsite.trim() || null,
      };
      return serverApi<CompanyProfile | undefined>(serverId, '/settings/company', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }).then((res) => ({ res, payload }));
    },
    onSuccess: async ({ res, payload }) => {
      qc.setQueryData<CompanyProfile | undefined>(
        ['server', serverId, 'panel-settings', 'company'],
        (prev) =>
          res && typeof res === 'object' && 'name' in res
            ? res
            : prev
              ? { ...prev, name: payload.name, tagline: payload.tagline, website: payload.website }
              : prev,
      );
      setEditOpen(false);
      setFeedback({ tone: 'ok', text: t('Workspace profile saved.') });
      await qc.invalidateQueries({ queryKey: ['server', serverId, 'panel-settings'] });
      await qc.refetchQueries({ queryKey: ['server', serverId, 'panel-settings'], type: 'active' });
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not save workspace.'),
      }),
  });

  const clearCache = useMutation({
    mutationFn: () => serverApi(serverId, '/settings/cache/clear', { method: 'POST', body: '{}' }),
    onSuccess: () => setFeedback({ tone: 'ok', text: t('Panel cache cleared.') }),
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not clear cache.'),
      }),
  });

  const testEmail = useMutation({
    mutationFn: () =>
      serverApi(serverId, '/settings/server/email/test', { method: 'POST', body: '{}' }),
    onSuccess: () => setFeedback({ tone: 'ok', text: t('Test email sent.') }),
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not send test email.'),
      }),
  });

  const createDbBackup = useMutation({
    mutationFn: () =>
      serverApi(serverId, '/settings/server/database/copies', { method: 'POST', body: '{}' }),
    onSuccess: () => setFeedback({ tone: 'ok', text: t('Database backup created.') }),
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not create database backup.'),
      }),
  });

  const overview = overviewQuery.data;
  const company = companyQuery.data;
  const members = membersQuery.data ?? [];
  const auditRaw = auditQuery.data;
  const auditRows: AuditLogRow[] = Array.isArray(auditRaw)
    ? auditRaw
    : auditRaw?.items ?? [];

  return (
    <View style={styles.screen}>
      <AppHeader
        showBack
        activeNav="panel-settings"
        title={t('Panel Settings')}
        subtitle={server.name}
      />

      <SettingsSectionShell
        loading={overviewQuery.isPending && !overview}
        error={overviewQuery.isError && !overview ? overviewQuery.error : null}
        onRetry={() => void overviewQuery.refetch()}
        refreshing={overviewQuery.isRefetching}
        onRefresh={() => {
          void overviewQuery.refetch();
          void companyQuery.refetch();
          if (tab === 'members') void membersQuery.refetch();
          if (tab === 'email') {
            void emailQuery.refetch();
            void addrQuery.refetch();
          }
          if (tab === 'audit') void auditQuery.refetch();
        }}
        feedback={feedback}
        onDismissFeedback={() => setFeedback(null)}
      >
        <FilterPills<PanelTab>
          value={tab}
          onChange={setTab}
          options={[
            { key: 'overview', label: t('Overview') },
            { key: 'workspace', label: t('Workspace') },
            { key: 'members', label: t('Members') },
            { key: 'email', label: t('Email & URL') },
            { key: 'audit', label: t('Audit & DB') },
          ]}
        />

        {tab === 'overview' && overview ? (
          <>
            <StatMiniGrid
              items={[
                { label: t('Version'), value: overview.info.version },
                { label: t('Uptime'), value: uptimeLong(overview.info.uptimeSeconds) },
                { label: t('Time Zone'), value: overview.info.timezone },
              ]}
            />

            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Panel Services')}</Text>
              </View>
              {overview.status.map((st, idx) => (
                <ListRow
                  key={st.key}
                  title={st.label}
                  subtitle={st.detail ?? '—'}
                  trailing={
                    <StatusPill
                      label={st.state}
                      tone={st.state === 'online' ? 'success' : st.state === 'degraded' ? 'warning' : 'danger'}
                    />
                  }
                  borderBottom={idx < overview.status.length - 1}
                />
              ))}
            </Card>

            {!meQuery.data || hasPermission(meQuery.data, 'connect:read') ? (
              <Card padded={false}>
                <ListRow
                  title={t('Servix Connect')}
                  subtitle={t('Manage peer server connections, discovery, and identity')}
                  trailing={<Button label={t('Open')} size="sm" variant="secondary" onPress={() => router.push(`/${serverId}/connect` as never)} />}
                />
              </Card>
            ) : null}

            {canManage ? (
              <Card style={sectionStyles.cardPad}>
                <Text style={sectionStyles.sectionTitle}>{t('Maintenance')}</Text>
                <View style={sectionStyles.rowActions}>
                  <Button
                    label={t('Clear Cache')}
                    size="sm"
                    variant="secondary"
                    loading={clearCache.isPending}
                    onPress={() => clearCache.mutate()}
                  />
                </View>
              </Card>
            ) : null}
          </>
        ) : null}

        {tab === 'workspace' && company ? (
          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Workspace Profile')}</Text>
              {canManage ? (
                <Button
                  label={t('Edit')}
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setOrgName(company.name);
                    setOrgTagline(company.tagline ?? '');
                    setOrgWebsite(company.website ?? '');
                    setEditOpen(true);
                  }}
                />
              ) : null}
            </View>
            <ListRow title={t('Name')} subtitle={company.name} borderBottom />
            <ListRow title={t('Type')} subtitle={company.kind} borderBottom />
            <ListRow title={t('Tagline')} subtitle={company.tagline ?? '—'} borderBottom />
            <ListRow title={t('Website')} subtitle={company.website ?? '—'} borderBottom />
            <ListRow title={t('Time Zone')} subtitle={company.timezone} />
          </Card>
        ) : null}

        {tab === 'members' ? (
          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>
                {t('Panel Users & Roles')} ({members.length})
              </Text>
            </View>
            {members.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>
                  {membersQuery.isPending ? t('Loading members…') : t('No members found.')}
                </Text>
              </View>
            ) : (
              members.map((m, idx) => (
                <ListRow
                  key={m.id}
                  title={m.name}
                  subtitle={`${m.email}${m.lastLoginAt ? ` · ${dateTime(m.lastLoginAt)}` : ''}`}
                  trailing={<StatusPill label={m.role} tone="neutral" />}
                  borderBottom={idx < members.length - 1}
                />
              ))
            )}
          </Card>
        ) : null}

        {tab === 'email' ? (
          <>
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Mail Server (SMTP)')}</Text>
                {canManage ? (
                  <Button
                    label={t('Test Email')}
                    size="sm"
                    variant="secondary"
                    loading={testEmail.isPending}
                    onPress={() => testEmail.mutate()}
                  />
                ) : null}
              </View>
              <ListRow
                title={t('Status')}
                subtitle={emailQuery.data?.configured ? t('Configured') : t('Not configured')}
                borderBottom
              />
              <ListRow title={t('Host')} subtitle={emailQuery.data?.host ?? '—'} borderBottom />
              <ListRow title={t('From')} subtitle={emailQuery.data?.from ?? '—'} />
            </Card>

            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Panel Address')}</Text>
              </View>
              <ListRow
                title={t('Primary URL')}
                subtitle={addrQuery.data?.primary ?? server.address}
                borderBottom
              />
              <ListRow
                title="HTTPS"
                subtitle={addrQuery.data?.https ? t('Enabled') : t('Disabled')}
              />
            </Card>
          </>
        ) : null}

        {tab === 'audit' ? (
          <>
            {canManage ? (
              <Card style={sectionStyles.cardPad}>
                <Text style={sectionStyles.sectionTitle}>{t('Database Backup')}</Text>
                <View style={sectionStyles.rowActions}>
                  <Button
                    label={t('Create Backup Copy')}
                    size="sm"
                    loading={createDbBackup.isPending}
                    onPress={() => createDbBackup.mutate()}
                  />
                </View>
              </Card>
            ) : null}

            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Audit Log')}</Text>
              </View>
              {auditRows.length === 0 ? (
                <View style={sectionStyles.cardPad}>
                  <Text style={sectionStyles.mutedText}>{t('No audit log entries.')}</Text>
                </View>
              ) : (
                auditRows.slice(0, 30).map((row, idx) => (
                  <ListRow
                    key={row.id}
                    title={row.action}
                    subtitle={`${row.actor ?? t('System')} · ${dateTime(row.createdAt)}`}
                    borderBottom={idx < Math.min(auditRows.length, 30) - 1}
                  />
                ))
              )}
            </Card>
          </>
        ) : null}
      </SettingsSectionShell>

      <Sheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        title={t('Edit Workspace')}
      >
        <View style={sectionStyles.sheetStack}>
          <TextField label={t('Workspace Name')} value={orgName} onChangeText={setOrgName} />
          <TextField label={t('Tagline')} value={orgTagline} onChangeText={setOrgTagline} />
          <TextField
            label={t('Website')}
            placeholder="https://example.com"
            value={orgWebsite}
            onChangeText={setOrgWebsite}
            autoCapitalize="none"
          />
          <Button
            label={t('Save Workspace')}
            loading={saveCompany.isPending}
            disabled={!orgName.trim()}
            onPress={() => saveCompany.mutate()}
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
});

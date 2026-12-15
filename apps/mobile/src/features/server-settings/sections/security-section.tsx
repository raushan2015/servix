// Author: RAUSHAN KUMAR CHAUDHARY
import type { SecurityOverview } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

type SecTab = 'overview' | 'firewall' | 'fail2ban' | 'ports';

export function SecuritySection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('security:manage');
  const [tab, setTab] = useState<SecTab>('overview');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [addRuleOpen, setAddRuleOpen] = useState(false);
  const [rulePort, setRulePort] = useState('443');
  const [ruleProto, setRuleProto] = useState<'tcp' | 'udp' | 'any'>('tcp');
  const [ruleAction, setRuleAction] = useState<'allow' | 'deny'>('allow');
  const [ruleSource, setRuleSource] = useState('');

  const secQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'security'],
    queryFn: () => api<SecurityOverview>('/server/security'),
    enabled: Boolean(serverId && canRead),
  });

  const toggleFirewall = useMutation({
    mutationFn: (enabled: boolean) =>
      api('/server/security/firewall/enabled', {
        method: 'POST',
        body: JSON.stringify({ enabled }),
        requiresStepUp: true,
        targetResource: 'firewall',
        remoteActionLabel: `${enabled ? 'Enable' : 'Disable'} host firewall (may affect remote connectivity)`,
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Firewall state updated.') });
      void invalidate(['server', scopeId, 'settings', 'security']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not change firewall state.'),
      }),
  });

  const addRule = useMutation({
    mutationFn: () =>
      api('/server/security/firewall/rules', {
        method: 'POST',
        body: JSON.stringify({
          action: ruleAction,
          direction: 'in',
          protocol: ruleProto,
          port: rulePort.trim() || undefined,
          source: ruleSource.trim() || undefined,
        }),
        requiresStepUp: true,
        targetResource: `${ruleAction} ${ruleProto}/${rulePort.trim() || 'any'}`,
        remoteActionLabel: `Add firewall rule (${ruleAction} ${ruleProto}/${rulePort.trim() || 'any'})`,
      }),
    onSuccess: () => {
      setAddRuleOpen(false);
      setRulePort('443');
      setRuleSource('');
      setFeedback({ tone: 'ok', text: t('Firewall rule added.') });
      void invalidate(['server', scopeId, 'settings', 'security']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not add firewall rule.'),
      }),
  });

  const deleteRule = useMutation({
    mutationFn: (id: string) =>
      api('/server/security/firewall/rules/delete', {
        method: 'POST',
        body: JSON.stringify({ id }),
        requiresStepUp: true,
        targetResource: id,
        remoteActionLabel: `Delete firewall rule ${id}`,
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Firewall rule removed.') });
      void invalidate(['server', scopeId, 'settings', 'security']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not remove rule.'),
      }),
  });

  const unbanIp = useMutation({
    mutationFn: (body: { jail: string; ip: string }) =>
      api('/server/security/fail2ban/unban', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: `${body.jail}:${body.ip}`,
        remoteActionLabel: `Unban IP ${body.ip} from ${body.jail}`,
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('IP address unbanned.') });
      void invalidate(['server', scopeId, 'settings', 'security']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not unban IP.'),
      }),
  });

  const sec = secQuery.data;

  return (
    <SettingsSectionShell
      loading={secQuery.isPending && !sec}
      error={secQuery.isError && !sec ? secQuery.error : null}
      onRetry={() => void secQuery.refetch()}
      refreshing={secQuery.isRefetching}
      onRefresh={() => void secQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {sec ? (
        <>
          <StatMiniGrid
            items={[
              {
                label: t('Firewall'),
                value: sec.firewall.active ? t('Active') : t('Inactive'),
                tone: sec.firewall.active ? 'ok' : 'warn',
              },
              {
                label: 'Fail2ban',
                value: sec.fail2ban.running ? t('Running') : t('Stopped'),
                tone: sec.fail2ban.running ? 'ok' : 'warn',
              },
              {
                label: t('Open Ports'),
                value: String(sec.ports.length),
              },
            ]}
          />

          <FilterPills<SecTab>
            value={tab}
            onChange={setTab}
            options={[
              { key: 'overview', label: t('Checks') },
              { key: 'firewall', label: t('Firewall') },
              { key: 'fail2ban', label: 'Fail2ban' },
              { key: 'ports', label: t('Open Ports') },
            ]}
          />

          {tab === 'overview' ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Security Posture')}</Text>
              </View>
              {sec.checks.map((chk, idx) => (
                <ListRow
                  key={chk.id}
                  title={chk.label}
                  subtitle={chk.detail}
                  trailing={
                    <StatusPill
                      label={chk.value}
                      tone={chk.status === 'good' ? 'success' : chk.status === 'warn' ? 'warning' : 'danger'}
                    />
                  }
                  borderBottom={idx < sec.checks.length - 1}
                />
              ))}
            </Card>
          ) : null}

          {tab === 'firewall' ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>
                  {t('Firewall Rules')} ({sec.firewall.backend ?? t('none')})
                </Text>
                {canManage && sec.firewall.manageable ? (
                  <View style={sectionStyles.rowActions}>
                    <Button
                      label={sec.firewall.active ? t('Disable') : t('Enable')}
                      size="sm"
                      variant={sec.firewall.active ? 'secondary' : 'primary'}
                      loading={toggleFirewall.isPending}
                      onPress={() => toggleFirewall.mutate(!sec.firewall.active)}
                    />
                    <Button
                      label={t('Add')}
                      size="sm"
                      onPress={() => setAddRuleOpen(true)}
                    />
                  </View>
                ) : null}
              </View>
              {sec.firewall.rules.length === 0 ? (
                <View style={sectionStyles.cardPad}>
                  <Text style={sectionStyles.mutedText}>{t('No firewall rules configured.')}</Text>
                </View>
              ) : (
                sec.firewall.rules.map((rule, idx) => (
                  <ListRow
                    key={`${rule.id}-${idx}`}
                    title={`${rule.action.toUpperCase()} ${rule.port ?? t('any')}/${rule.protocol}`}
                    subtitle={`${rule.direction.toUpperCase()} · ${rule.source ?? t('Anywhere')}${rule.service ? ` · ${rule.service}` : ''}`}
                    trailing={
                      canManage && sec.firewall.manageable ? (
                        <Button
                          label={t('Delete')}
                          size="sm"
                          variant="ghost"
                          onPress={() => deleteRule.mutate(rule.id)}
                        />
                      ) : null
                    }
                    borderBottom={idx < sec.firewall.rules.length - 1}
                  />
                ))
              )}
            </Card>
          ) : null}

          {tab === 'fail2ban' ? (
            <>
              <Card padded={false}>
                <View style={sectionStyles.cardHeader}>
                  <Text style={sectionStyles.sectionTitle}>{t('Fail2ban Jails')}</Text>
                  <StatusPill
                    label={sec.fail2ban.running ? t('Running') : t('Stopped')}
                    tone={sec.fail2ban.running ? 'success' : 'neutral'}
                  />
                </View>
                {sec.fail2ban.jails.length === 0 ? (
                  <View style={sectionStyles.cardPad}>
                    <Text style={sectionStyles.mutedText}>
                      {sec.fail2ban.installed ? t('No active jails.') : t('Fail2ban is not installed.')}
                    </Text>
                  </View>
                ) : (
                  sec.fail2ban.jails.map((j, idx) => (
                    <ListRow
                      key={j.name}
                      title={j.name}
                      subtitle={t('Banned: {banned} · Failed: {failed}', {
                        banned: j.banned,
                        failed: j.failed,
                      })}
                      trailing={
                        <StatusPill
                          label={j.enabled ? t('Active') : t('Disabled')}
                          tone={j.enabled ? 'success' : 'neutral'}
                        />
                      }
                      borderBottom={idx < sec.fail2ban.jails.length - 1}
                    />
                  ))
                )}
              </Card>

              {sec.fail2ban.banned.length > 0 ? (
                <Card padded={false}>
                  <View style={sectionStyles.cardHeader}>
                    <Text style={sectionStyles.sectionTitle}>{t('Banned IPs')}</Text>
                  </View>
                  {sec.fail2ban.banned.map((b, idx) => (
                    <ListRow
                      key={`${b.jail}-${b.ip}`}
                      title={b.ip}
                      subtitle={b.jail}
                      trailing={
                        canManage ? (
                          <Button
                            label={t('Unban')}
                            size="sm"
                            variant="secondary"
                            onPress={() => unbanIp.mutate({ jail: b.jail, ip: b.ip })}
                          />
                        ) : null
                      }
                      borderBottom={idx < sec.fail2ban.banned.length - 1}
                    />
                  ))}
                </Card>
              ) : null}
            </>
          ) : null}

          {tab === 'ports' ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Listening Ports')}</Text>
              </View>
              {sec.ports.map((p, idx) => (
                <ListRow
                  key={`${p.protocol}-${p.address}-${p.port}-${idx}`}
                  title={`${p.port}/${p.protocol.toUpperCase()} (${p.process ?? '—'})`}
                  subtitle={p.address}
                  trailing={
                    <StatusPill
                      label={p.public ? t('Public') : t('Local')}
                      tone={p.public ? 'warning' : 'neutral'}
                    />
                  }
                  borderBottom={idx < sec.ports.length - 1}
                />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      <Sheet
        visible={addRuleOpen}
        onClose={() => setAddRuleOpen(false)}
        title={t('Add Firewall Rule')}
      >
        <View style={sectionStyles.sheetStack}>
          <FilterPills<'allow' | 'deny'>
            value={ruleAction}
            onChange={setRuleAction}
            options={[
              { key: 'allow', label: t('Allow') },
              { key: 'deny', label: t('Deny') },
            ]}
          />
          <FilterPills<'tcp' | 'udp' | 'any'>
            value={ruleProto}
            onChange={setRuleProto}
            options={[
              { key: 'tcp', label: 'TCP' },
              { key: 'udp', label: 'UDP' },
              { key: 'any', label: t('Any') },
            ]}
          />
          <TextField
            label={t('Port or Range')}
            placeholder="443"
            value={rulePort}
            onChangeText={setRulePort}
          />
          <TextField
            label={t('Source IP/CIDR (optional)')}
            placeholder="0.0.0.0/0"
            value={ruleSource}
            onChangeText={setRuleSource}
          />
          <Button
            label={t('Add Rule')}
            loading={addRule.isPending}
            onPress={() => addRule.mutate()}
          />
        </View>
      </Sheet>
    </SettingsSectionShell>
  );
}

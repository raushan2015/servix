// Author: RAUSHAN KUMAR CHAUDHARY
import type { DnsOverview, DnsTestResult } from '@servix/types';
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
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function DnsSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('network:read');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [lookupDomain, setLookupDomain] = useState('cloudflare.com');
  const [lookupResult, setLookupResult] = useState<DnsTestResult | null>(null);
  const [addHostOpen, setAddHostOpen] = useState(false);
  const [hostIp, setHostIp] = useState('');
  const [hostName, setHostName] = useState('');

  const dnsQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'dns'],
    queryFn: () => api<DnsOverview>('/server/dns'),
    enabled: Boolean(serverId && canRead),
  });

  const testDns = useMutation({
    mutationFn: () =>
      api<DnsTestResult>('/server/dns/test', {
        method: 'POST',
        body: JSON.stringify({ name: lookupDomain.trim() }),
        targetResource: lookupDomain.trim(),
        remoteActionLabel: `Test DNS lookup for ${lookupDomain.trim()}`,
      }),
    onSuccess: (res) => setLookupResult(res),
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('DNS lookup failed.'),
      }),
  });

  const flushCache = useMutation({
    mutationFn: () =>
      api('/server/dns/cache/clear', {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Flush DNS cache',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('DNS cache flushed.') });
      void invalidate(['server', scopeId, 'settings', 'dns']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not flush DNS cache.'),
      }),
  });

  const addHost = useMutation({
    mutationFn: () =>
      api('/server/dns/hosts/add', {
        method: 'POST',
        body: JSON.stringify({ ip: hostIp.trim(), hostname: hostName.trim(), aliases: [] }),
        requiresStepUp: true,
        targetResource: `${hostIp.trim()} ${hostName.trim()}`,
        remoteActionLabel: `Add /etc/hosts entry ${hostName.trim()}`,
      }),
    onSuccess: () => {
      setAddHostOpen(false);
      setHostIp('');
      setHostName('');
      setFeedback({ tone: 'ok', text: t('Host entry added.') });
      void invalidate(['server', scopeId, 'settings', 'dns']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not add host entry.'),
      }),
  });

  const dns = dnsQuery.data;
  const hosts = dns?.hosts ?? [];

  return (
    <SettingsSectionShell
      loading={dnsQuery.isPending && !dns}
      error={dnsQuery.isError && !dns ? dnsQuery.error : null}
      onRetry={() => void dnsQuery.refetch()}
      refreshing={dnsQuery.isRefetching}
      onRefresh={() => void dnsQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {dns ? (
        <>
          <StatMiniGrid
            items={[
              {
                label: t('Status'),
                value: dns.status,
                tone: dns.status === 'Operational' ? 'ok' : 'warn',
              },
              { label: t('Resolvers'), value: String(dns.activeServers) },
              { label: '/etc/hosts', value: String(dns.localHostEntries) },
            ]}
          />

          <Card style={sectionStyles.cardPad}>
            <Text style={sectionStyles.sectionTitle}>{t('DNS Lookup Test')}</Text>
            <TextField
              placeholder="cloudflare.com"
              value={lookupDomain}
              onChangeText={setLookupDomain}
              autoCapitalize="none"
            />
            <View style={sectionStyles.rowActions}>
              <Button
                label={t('Test Lookup')}
                size="sm"
                loading={testDns.isPending}
                onPress={() => testDns.mutate()}
              />
              {canManage ? (
                <Button
                  label={t('Flush Cache')}
                  size="sm"
                  variant="secondary"
                  loading={flushCache.isPending}
                  onPress={() => flushCache.mutate()}
                />
              ) : null}
            </View>
            {lookupResult ? (
              <Text style={sectionStyles.monoText}>
                {`${lookupResult.name}: ${lookupResult.result} (${lookupResult.ms} ms · ${lookupResult.source})`}
              </Text>
            ) : null}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Upstream DNS Servers')}</Text>
            </View>
            {(dns.servers ?? []).map((srv, idx) => (
              <ListRow
                key={`${srv.address}-${idx}`}
                title={srv.address}
                subtitle={srv.iface ?? t('System resolver')}
                trailing={
                  srv.reachable != null ? (
                    <StatusPill
                      label={srv.reachable ? t('Reachable') : t('Unreachable')}
                      tone={srv.reachable ? 'success' : 'danger'}
                    />
                  ) : undefined
                }
                borderBottom={idx < (dns.servers?.length ?? 0) - 1}
              />
            ))}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Hosts File (/etc/hosts)')}</Text>
              {canManage ? (
                <Button
                  label={t('Add')}
                  size="sm"
                  variant="secondary"
                  onPress={() => setAddHostOpen(true)}
                />
              ) : null}
            </View>
            {hosts.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No custom host entries.')}</Text>
              </View>
            ) : (
              hosts.slice(0, 30).map((h, idx) => (
                <ListRow
                  key={`${h.ip}-${h.hostname}-${idx}`}
                  title={h.hostname}
                  subtitle={`${h.ip}${h.aliases.length ? ` · ${h.aliases.join(', ')}` : ''}`}
                  borderBottom={idx < Math.min(hosts.length, 30) - 1}
                />
              ))
            )}
          </Card>
        </>
      ) : null}

      <Sheet
        visible={addHostOpen}
        onClose={() => setAddHostOpen(false)}
        title={t('Add /etc/hosts Entry')}
      >
        <View style={sectionStyles.sheetStack}>
          <TextField
            label={t('IP Address')}
            placeholder="192.168.1.50"
            value={hostIp}
            onChangeText={setHostIp}
          />
          <TextField
            label={t('Hostname')}
            placeholder="nas.local"
            value={hostName}
            onChangeText={setHostName}
            autoCapitalize="none"
          />
          <Button
            label={t('Add Entry')}
            loading={addHost.isPending}
            disabled={!hostIp.trim() || !hostName.trim()}
            onPress={() => addHost.mutate()}
          />
        </View>
      </Sheet>
    </SettingsSectionShell>
  );
}

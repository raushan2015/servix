// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  NetworkOverview,
  TailscaleOverview,
  WifiOverview,
  WireguardOverview,
} from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { StatusPill } from '@/components/status-pill';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

type NetTab = 'interfaces' | 'vpn' | 'routes';

export function NetworkSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('network:read');
  const [tab, setTab] = useState<NetTab>('interfaces');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const netQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'network'],
    queryFn: () => api<NetworkOverview>('/server/network'),
    enabled: Boolean(serverId && canRead),
  });
  const tsQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'tailscale'],
    queryFn: () => api<TailscaleOverview>('/server/network/tailscale'),
    enabled: Boolean(serverId && canRead),
  });
  const wgQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'wireguard'],
    queryFn: () => api<WireguardOverview>('/server/network/wireguard'),
    enabled: Boolean(serverId && canRead),
  });
  const wifiQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'wifi'],
    queryFn: () => api<WifiOverview>('/server/network/wifi'),
    enabled: Boolean(serverId && canRead),
  });

  const restartNet = useMutation({
    mutationFn: () =>
      api('/server/network/restart', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'network-stack',
        remoteActionLabel: 'Restart network stack (may temporarily disconnect this remote session)',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Network stack restarted.') });
      void invalidate(['server', scopeId, 'settings', 'network']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Failed to restart network.'),
      }),
  });

  const toggleLink = useMutation({
    mutationFn: (body: { name: string; up: boolean }) =>
      api('/server/network/link', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: body.name,
        remoteActionLabel: `${body.up ? 'Enable' : 'Disable'} network interface ${body.name} (may affect connectivity)`,
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Interface link state updated.') });
      void invalidate(['server', scopeId, 'settings', 'network']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not toggle interface.'),
      }),
  });

  const tsDisconnect = useMutation({
    mutationFn: () =>
      api('/server/network/tailscale/disconnect', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'tailscale',
        remoteActionLabel: 'Disconnect Tailscale VPN',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Tailscale disconnected.') });
      void invalidate(['server', scopeId, 'settings', 'tailscale']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not disconnect Tailscale.'),
      }),
  });

  const net = netQuery.data;
  const ifaces = net?.interfaces ?? [];
  const routes = net?.routes ?? [];
  const ts = tsQuery.data;
  const wg = wgQuery.data;
  const wifi = wifiQuery.data;

  return (
    <SettingsSectionShell
      loading={netQuery.isPending && !net}
      error={netQuery.isError && !net ? netQuery.error : null}
      onRetry={() => void netQuery.refetch()}
      refreshing={netQuery.isRefetching}
      onRefresh={() => {
        void netQuery.refetch();
        void tsQuery.refetch();
        void wgQuery.refetch();
        void wifiQuery.refetch();
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      <StatMiniGrid
        items={[
          { label: t('Interfaces'), value: String(ifaces.length) },
          { label: t('Primary'), value: net?.primary ?? '—' },
          { label: t('Gateway'), value: net?.defaultRoute?.gateway ?? '—' },
        ]}
      />

      <FilterPills<NetTab>
        value={tab}
        onChange={setTab}
        options={[
          { key: 'interfaces', label: t('Interfaces') },
          { key: 'vpn', label: t('Tailscale & VPN') },
          { key: 'routes', label: t('Routes & DNS') },
        ]}
      />

      {tab === 'interfaces' ? (
        <>
          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Network Interfaces')}</Text>
              {canManage ? (
                <Button
                  label={t('Restart')}
                  size="sm"
                  variant="secondary"
                  loading={restartNet.isPending}
                  onPress={() => restartNet.mutate()}
                />
              ) : null}
            </View>
            {ifaces.map((iface, idx) => {
              const ipv4 = iface.ipv4.map((a) => a.cidr).join(', ');
              const isUp = iface.state === 'up';
              return (
                <ListRow
                  key={iface.name}
                  title={`${iface.name} (${iface.typeLabel})`}
                  subtitle={`${ipv4 || t('No IPv4')} · ${iface.mac ?? '—'}`}
                  borderBottom={idx < ifaces.length - 1}
                  trailing={
                    <View style={sectionStyles.rowActions}>
                      <StatusPill
                        label={isUp ? t('Up') : t('Down')}
                        tone={isUp ? 'success' : 'neutral'}
                      />
                      {canManage && iface.kind !== 'loopback' && iface.name !== net?.primary ? (
                        <Button
                          label={isUp ? t('Down') : t('Up')}
                          size="sm"
                          variant="ghost"
                          onPress={() => toggleLink.mutate({ name: iface.name, up: !isUp })}
                        />
                      ) : null}
                    </View>
                  }
                />
              );
            })}
          </Card>

          {wifi && wifi.adapters.length > 0 ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Wi-Fi')}</Text>
                <StatusPill
                  label={wifi.radio ? t('On') : t('Off')}
                  tone={wifi.radio ? 'success' : 'neutral'}
                />
              </View>
              {wifi.adapters.map((a, idx) => (
                <ListRow
                  key={a.name}
                  title={a.name}
                  subtitle={a.ssid ?? t('Not connected')}
                  borderBottom={idx < wifi.adapters.length - 1}
                />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === 'vpn' ? (
        <>
          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>Tailscale</Text>
              <StatusPill
                label={
                  !ts?.installed
                    ? t('Not installed')
                    : ts.state === 'running'
                      ? t('Connected')
                      : ts.state
                }
                tone={ts?.state === 'running' ? 'success' : 'neutral'}
              />
            </View>
            {ts ? (
              <>
                <ListRow
                  title={t('Tailscale IP')}
                  subtitle={ts.self?.addresses.join(', ') || '—'}
                  borderBottom
                />
                <ListRow title={t('MagicDNS Name')} subtitle={ts.self?.dnsName ?? '—'} borderBottom />
                <ListRow
                  title={t('Tailnet')}
                  subtitle={ts.tailnet ?? '—'}
                />
                {canManage && ts.state === 'running' ? (
                  <View style={sectionStyles.cardPad}>
                    <Button
                      label={t('Disconnect Tailscale')}
                      size="sm"
                      variant="secondary"
                      loading={tsDisconnect.isPending}
                      onPress={() => tsDisconnect.mutate()}
                    />
                  </View>
                ) : null}
              </>
            ) : null}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>WireGuard</Text>
              <StatusPill
                label={wg?.installed ? t('{count} tunnel(s)', { count: wg.tunnels.length }) : t('Not installed')}
                tone={wg?.tunnels.some((tun) => tun.up) ? 'success' : 'neutral'}
              />
            </View>
            {wg && wg.tunnels.length > 0 ? (
              wg.tunnels.map((tun, idx) => (
                <ListRow
                  key={tun.name}
                  title={tun.name}
                  subtitle={`${tun.addresses.join(', ') || '—'} · ${tun.role}`}
                  trailing={
                    <StatusPill label={tun.up ? t('Active') : t('Down')} tone={tun.up ? 'success' : 'neutral'} />
                  }
                  borderBottom={idx < wg.tunnels.length - 1}
                />
              ))
            ) : (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No WireGuard tunnels configured.')}</Text>
              </View>
            )}
          </Card>
        </>
      ) : null}

      {tab === 'routes' ? (
        <>
          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('DNS Servers')}</Text>
              <StatusPill label={net?.dns.manager ?? '—'} tone="neutral" />
            </View>
            {(net?.dns.servers ?? []).map((s, idx) => (
              <ListRow
                key={`${s.address}-${idx}`}
                title={s.address}
                subtitle={s.iface ?? t('System-wide')}
                borderBottom={idx < (net?.dns.servers.length ?? 0) - 1}
              />
            ))}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Routing Table')}</Text>
            </View>
            {routes.slice(0, 20).map((r, idx) => (
              <ListRow
                key={`${r.destination}-${r.dev ?? ''}-${idx}`}
                title={r.destination}
                subtitle={`${t('via')} ${r.gateway ?? t('direct')} · ${r.dev ?? '—'}`}
                borderBottom={idx < Math.min(routes.length, 20) - 1}
              />
            ))}
          </Card>
        </>
      ) : null}
    </SettingsSectionShell>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  CertificateAuthoritiesOverview,
  CertificatesOverview,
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
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function CertificatesSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('security:manage');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const certsQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'certificates'],
    queryFn: () => api<CertificatesOverview>('/server/certificates'),
    enabled: Boolean(serverId && canRead),
  });
  const caQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'certificates', 'authorities'],
    queryFn: () =>
      api<CertificateAuthoritiesOverview>('/server/certificates/authorities'),
    enabled: Boolean(serverId && canRead),
  });

  const renewCert = useMutation({
    mutationFn: (id: string) =>
      api('/server/certificates/renew', {
        method: 'POST',
        body: JSON.stringify({ id }),
        requiresStepUp: true,
        targetResource: id,
        remoteActionLabel: `Renew TLS certificate ${id}`,
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Certificate renewal triggered.') });
      void invalidate(['server', scopeId, 'settings', 'certificates']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Renewal failed.'),
      }),
  });

  const data = certsQuery.data;
  const cas = caQuery.data?.authorities ?? [];

  return (
    <SettingsSectionShell
      loading={certsQuery.isPending && !data}
      error={certsQuery.isError && !data ? certsQuery.error : null}
      onRetry={() => void certsQuery.refetch()}
      refreshing={certsQuery.isRefetching}
      onRefresh={() => {
        void certsQuery.refetch();
        void caQuery.refetch();
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Valid'), value: String(data.summary.validCount), tone: 'ok' },
              {
                label: t('Expiring'),
                value: String(data.summary.expiringCount),
                tone: data.summary.expiringCount > 0 ? 'warn' : 'default',
              },
              {
                label: t('Expired'),
                value: String(data.summary.expiredCount),
                tone: data.summary.expiredCount > 0 ? 'error' : 'default',
              },
            ]}
          />

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('TLS Certificates')}</Text>
              <StatusPill
                label={data.acme.enabled ? t('Auto-renew On') : t('Manual')}
                tone={data.acme.enabled ? 'success' : 'neutral'}
              />
            </View>
            {data.certificates.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No TLS certificates detected.')}</Text>
              </View>
            ) : (
              data.certificates.map((cert, idx) => (
                <ListRow
                  key={cert.id}
                  title={cert.name}
                  subtitle={`${cert.issuer} · ${t('{days}d remaining', { days: cert.daysRemaining })}`}
                  trailing={
                    <View style={sectionStyles.rowActions}>
                      <StatusPill
                        label={cert.status}
                        tone={
                          cert.status === 'Valid'
                            ? 'success'
                            : cert.status === 'Expiring'
                              ? 'warning'
                              : 'danger'
                        }
                      />
                      {canManage && cert.source === 'letsencrypt' ? (
                        <Button
                          label={t('Renew')}
                          size="sm"
                          variant="secondary"
                          onPress={() => renewCert.mutate(cert.id)}
                        />
                      ) : null}
                    </View>
                  }
                  borderBottom={idx < data.certificates.length - 1}
                />
              ))
            )}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Trusted Certificate Authorities')}</Text>
              <StatusPill label={String(cas.length)} tone="neutral" />
            </View>
            {cas.slice(0, 15).map((ca, idx) => (
              <ListRow
                key={ca.id}
                title={ca.name}
                subtitle={`${ca.organization} · ${ca.validTo}`}
                borderBottom={idx < Math.min(cas.length, 15) - 1}
              />
            ))}
          </Card>
        </>
      ) : null}
    </SettingsSectionShell>
  );
}

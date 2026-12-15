// Author: RAUSHAN KUMAR CHAUDHARY
import { AlertTriangle, ShieldAlert } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { t } from '@/lib/i18n';
import { onMobileRemoteConfirmRequest } from '@/lib/remote-confirm';
import { colors, radii, spacing } from '@/lib/theme';
import { formatRoleLabel } from './remote-peer-banner';

type Pending = Parameters<Parameters<typeof onMobileRemoteConfirmRequest>[0]>[0];

export function RemoteConfirmSheet() {
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => onMobileRemoteConfirmRequest(setPending), []);
  if (!pending) return null;

  const { request } = pending;
  const roleLabel = formatRoleLabel(request.roleLabel, request.customRoleLabel);
  const isProd = request.roleLabel === 'production';

  const close = (confirmed: boolean) => {
    const current = pending;
    setPending(null);
    if (confirmed) current.resolve();
    else current.reject(new Error(t('Remote operation cancelled')));
  };

  return (
    <Sheet
      visible={Boolean(pending)}
      title={t('Confirm remote server action')}
      subtitle={t('Verify the target server identity before running this operation.')}
      onClose={() => close(false)}
      footer={
        <View style={styles.footer}>
          <Button label={t('Cancel')} variant="secondary" onPress={() => close(false)} style={styles.btn} />
          <Button
            label={t('Run on {server}', { server: request.serverName })}
            variant="danger"
            onPress={() => close(true)}
            icon={<AlertTriangle size={15} color={colors.white} />}
            style={styles.btn}
          />
        </View>
      }
    >
      <View style={styles.body}>
        <Card style={isProd ? styles.prodCard : undefined}>
          <View style={styles.serverHeader}>
            <ShieldAlert size={16} color={isProd ? colors.amber : colors.brand2} />
            <Text style={styles.serverName}>{request.serverName}</Text>
            <StatusPill label={t('REMOTE SERVER')} tone="info" />
            {roleLabel ? (
              <StatusPill label={roleLabel.toUpperCase()} tone={isProd ? 'warning' : 'info'} />
            ) : null}
          </View>
          <Text style={styles.monoText}>
            {t('Installation ID')}: {request.installationId}
          </Text>
          {request.fingerprint ? (
            <Text style={styles.monoText}>
              {t('Fingerprint')}: {request.fingerprint}
            </Text>
          ) : null}
        </Card>

        <Card>
          <Text style={styles.label}>{t('Requested operation')}</Text>
          <Text style={styles.opTitle}>{request.title}</Text>
          <Text style={styles.monoText}>{request.targetResource || request.operationId}</Text>
        </Card>

        {request.expectedDisconnect ? (
          <Card style={styles.warnCard}>
            <Text style={styles.warnText}>
              {t(
                'This action may temporarily interrupt network connectivity or restart the target server. Do not repeat it if the response drops.',
              )}
            </Text>
          </Card>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.md,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  btn: {
    flex: 1,
  },
  prodCard: {
    borderColor: colors.amber,
  },
  serverHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  serverName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  label: {
    fontSize: 12,
    color: colors.ink2,
    marginBottom: 4,
  },
  opTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 4,
  },
  monoText: {
    fontSize: 12,
    color: colors.ink2,
    fontFamily: 'monospace',
  },
  warnCard: {
    borderColor: colors.amber,
    borderRadius: radii.md,
  },
  warnText: {
    fontSize: 13,
    color: colors.ink,
    lineHeight: 18,
  },
});

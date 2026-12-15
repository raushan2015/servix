// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LogOut, RefreshCw, WifiOff } from 'lucide-react-native';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { Button } from './button';

export interface ConnectionTimeoutViewProps {
  serverName: string;
  serverAddress?: string;
  retrying?: boolean;
  loggingOut?: boolean;
  onRetry: () => void;
  onLogout: () => void;
}

export function ConnectionTimeoutView({
  serverName,
  serverAddress,
  retrying = false,
  loggingOut = false,
  onRetry,
  onLogout,
}: ConnectionTimeoutViewProps) {
  return (
    <View accessibilityRole="alert" style={styles.overlay}>
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <WifiOff size={28} color={colors.red} />
        </View>
        <Text style={styles.title}>{t('Connection Timeout')}</Text>
        <Text style={styles.message}>
          {t(
            'Unable to connect to {server}. Check that the server is running and you are on the same network or VPN.',
            { server: serverName },
          )}
        </Text>
        {serverAddress ? (
          <Text style={styles.address} numberOfLines={1}>
            {serverAddress}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button
            label={t('Try again')}
            variant="secondary"
            loading={retrying}
            disabled={loggingOut}
            icon={<RefreshCw size={15} color={colors.ink} />}
            onPress={onRetry}
            style={styles.btn}
          />
          <Button
            label={t('Log Out')}
            variant="danger"
            loading={loggingOut}
            disabled={retrying}
            icon={<LogOut size={15} color={colors.white} />}
            onPress={onLogout}
            style={styles.btn}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    backgroundColor: colors.app,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.panel,
    borderColor: colors.red,
    borderWidth: 1,
    borderRadius: radii.card,
    gap: spacing.sm,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(240, 67, 90, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(240, 67, 90, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    color: colors.ink2,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  address: {
    color: colors.muted,
    fontFamily: 'monospace',
    fontSize: 11.5,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
    marginTop: spacing.md,
  },
  btn: {
    flex: 1,
  },
});

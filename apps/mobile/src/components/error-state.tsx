// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react-native';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { isConnectionTimeoutError } from '@/lib/api';
import { signOutServer } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { clearServerQueries } from '@/lib/query-cache';
import { colors, radii, spacing } from '@/lib/theme';
import { Button } from './button';

export interface ErrorStateProps {
  title?: string;
  message: string;
  error?: unknown;
  onRetry?: () => void;
  retryLabel?: string;
  onLogout?: () => void;
  logoutLabel?: string;
  showLogout?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function looksLikeConnectionTimeout(message: string, error?: unknown): boolean {
  if (isConnectionTimeoutError(error)) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('connection timeout') ||
    lower.includes('timed out') ||
    lower.includes("can't reach") ||
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('unable to connect')
  );
}

function ServerLogoutButton({
  serverId,
  label,
}: {
  serverId: string;
  label?: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOutServer(serverId);
      await clearServerQueries(qc, serverId);
      router.replace(`/${serverId}/sign-in`);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <Button
      label={label ?? t('Log Out')}
      variant="danger"
      size="sm"
      loading={loggingOut}
      icon={<LogOut size={14} color={colors.white} />}
      onPress={() => void handleLogout()}
    />
  );
}

export function ErrorState({
  title,
  message,
  error,
  onRetry,
  retryLabel,
  onLogout,
  logoutLabel,
  showLogout,
  style,
  testID,
}: ErrorStateProps) {
  const serverCtx = useOptionalCurrentServer();
  const isTimeout = looksLikeConnectionTimeout(message, error);
  const resolvedTitle = isTimeout ? t('Connection Timeout') : (title ?? t('Something went wrong'));
  const shouldShowLogout = Boolean(onLogout || showLogout || (isTimeout && serverCtx));

  return (
    <View testID={testID} accessibilityRole="alert" style={[styles.container, style]}>
      <Text style={styles.title}>{resolvedTitle}</Text>
      <Text style={styles.message}>{message}</Text>
      {onRetry || shouldShowLogout ? (
        <View style={styles.action}>
          {onRetry ? (
            <Button
              label={retryLabel ?? t('Try again')}
              variant="secondary"
              size="sm"
              onPress={onRetry}
            />
          ) : null}
          {onLogout ? (
            <Button
              label={logoutLabel ?? t('Log Out')}
              variant="danger"
              size="sm"
              icon={<LogOut size={14} color={colors.white} />}
              onPress={onLogout}
            />
          ) : shouldShowLogout && serverCtx ? (
            <ServerLogoutButton serverId={serverCtx.serverId} label={logoutLabel} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.panel,
    borderColor: colors.red,
    borderWidth: 1,
    borderRadius: radii.card,
  },
  title: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  message: {
    color: colors.ink2,
    fontSize: 14,
    textAlign: 'center',
    marginTop: spacing.xs,
    lineHeight: 20,
  },
  action: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});

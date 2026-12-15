// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Logo } from '@/components/logo';
import { StatusPill } from '@/components/status-pill';
import { probePanel, removeServerAndSignOut } from '@/lib/auth';
import { t } from '@/lib/i18n';
import {
  getServerToken,
  setActiveServerId,
  useSavedServers,
  type SavedServer,
} from '@/lib/servers';
import { colors, spacing } from '@/lib/theme';
import { TechshanConnectCard } from './techshan-connect-card';

interface ServerReachability {
  reachable: boolean;
  signedIn: boolean;
  version: string;
}

export interface ServersViewProps {
  onSelectServer: (serverId: string, signedIn: boolean) => void;
  onAddServer: () => void;
  onClearServerCache?: (serverId: string) => void;
}

export function ServersView({
  onSelectServer,
  onAddServer,
  onClearServerCache,
}: ServersViewProps) {
  const { servers, activeServerId } = useSavedServers();
  const [states, setStates] = useState<Record<string, ServerReachability>>({});
  const [confirmRemove, setConfirmRemove] = useState<SavedServer | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const entries = await Promise.all(
        servers.map(async (srv) => {
          const token = await getServerToken(srv.id);
          try {
            const panel = await probePanel(srv.address);
            return [
              srv.id,
              { reachable: true, signedIn: Boolean(token), version: panel.version },
            ] as const;
          } catch {
            return [
              srv.id,
              { reachable: false, signedIn: Boolean(token), version: srv.version },
            ] as const;
          }
        }),
      );
      if (!cancelled) {
        setStates(Object.fromEntries(entries));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [servers]);

  const handleRemove = async () => {
    if (!confirmRemove) return;
    setRemoving(true);
    try {
      await removeServerAndSignOut(confirmRemove.id, onClearServerCache);
      setConfirmRemove(null);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Logo size="md" />
        <Button label={t('Add server')} size="sm" onPress={onAddServer} />
      </View>

      <Text style={styles.title}>{t('Servers')}</Text>
      <Text style={styles.subtitle}>
        {t('Select a server to open, or add another Servix server.')}
      </Text>

      {servers.length === 0 ? (
        <EmptyState
          title={t('No servers saved')}
          description={t('Add your first Servix server to get started.')}
          action={<Button label={t('Add server')} onPress={onAddServer} />}
        />
      ) : (
        <Card padded={false}>
          {servers.map((srv, idx) => {
            const st = states[srv.id];
            const isCurrent = srv.id === activeServerId;
            return (
              <ListRow
                key={srv.id}
                title={srv.name}
                subtitle={`${srv.address} · ${st?.version ?? srv.version}`}
                borderBottom={idx < servers.length - 1}
                onPress={() => {
                  setActiveServerId(srv.id);
                  onSelectServer(srv.id, st?.signedIn ?? false);
                }}
                trailing={
                  <View style={styles.trailing}>
                    <StatusPill
                      label={
                        st === undefined
                          ? t('Checking…')
                          : !st.reachable
                            ? t('Offline')
                            : st.signedIn
                              ? isCurrent
                                ? t('Active')
                                : t('Signed in')
                              : t('Signed out')
                      }
                      tone={
                        st === undefined
                          ? 'neutral'
                          : !st.reachable
                            ? 'danger'
                            : st.signedIn
                              ? 'success'
                              : 'warning'
                      }
                    />
                    <Button
                      label={t('Remove')}
                      variant="ghost"
                      size="sm"
                      onPress={() => setConfirmRemove(srv)}
                    />
                  </View>
                }
              />
            );
          })}
        </Card>
      )}

      <ConfirmSheet
        visible={Boolean(confirmRemove)}
        title={t('Remove server')}
        message={t('Sign out of {name} and remove it from this phone?', {
          name: confirmRemove?.name ?? '',
        })}
        confirmLabel={t('Remove')}
        danger
        loading={removing}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => void handleRemove()}
      />

      <TechshanConnectCard compact />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.ink2,
    fontSize: 14,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
});

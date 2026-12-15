// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CheckCheck } from 'lucide-react-native';
import { useNotifications } from './api/queries';
import { useMarkNotificationsRead } from './api/actions/use-mark-notifications-read';
import { AppHeader } from '@/components/app-header';
import { Card } from '@/components/card';
import { Button } from '@/components/button';
import { Badge } from '@/components/badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { Skeleton } from '@/components/skeleton';
import { useCurrentServer } from '@/features/servers/server-context';
import { dateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export function NotificationsView() {
  const { serverId } = useCurrentServer();
  const notificationsQuery = useNotifications(serverId);
  const markRead = useMarkNotificationsRead(serverId);

  const feed = notificationsQuery.data;
  const items = feed?.items ?? [];
  const unread = feed?.unread ?? 0;

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="notifications" />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={notificationsQuery.isRefetching}
            onRefresh={() => void notificationsQuery.refetch()}
            tintColor={colors.brand}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{t('Notifications')}</Text>
              {unread > 0 ? <Badge label={unread} /> : null}
            </View>
            {unread > 0 ? (
              <Button
                label={t('Mark all read')}
                size="sm"
                variant="secondary"
                loading={markRead.isPending}
                icon={<CheckCheck size={14} color={colors.ink} />}
                onPress={() => markRead.mutate(undefined)}
              />
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <Card padded={false} style={[styles.itemCard, !item.read && styles.unreadCard]}>
            <Pressable
              onPress={() => {
                if (!item.read) {
                  markRead.mutate([item.id]);
                }
              }}
              style={({ pressed }) => [styles.itemBody, pressed && styles.pressed]}
            >
              <View style={styles.itemHeader}>
                <View style={styles.titleDotRow}>
                  {!item.read ? <View style={styles.unreadDot} /> : null}
                  <Text style={styles.itemTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                </View>
                <Text style={styles.itemTime}>{dateTime(item.createdAt)}</Text>
              </View>
              {item.body ? <Text style={styles.itemMessage}>{item.body}</Text> : null}
            </Pressable>
          </Card>
        )}
        ListEmptyComponent={
          notificationsQuery.isLoading ? (
            <View style={styles.skeletonWrap}>
              <Skeleton height={80} />
              <Skeleton height={80} />
              <Skeleton height={80} />
            </View>
          ) : notificationsQuery.isError ? (
            <ErrorState
              title={t('Could not load notifications')}
              message={
                notificationsQuery.error instanceof Error
                  ? notificationsQuery.error.message
                  : t('Request failed')
              }
              onRetry={() => void notificationsQuery.refetch()}
            />
          ) : (
            <EmptyState
              title={t('No notifications')}
              description={t('You are all caught up on this server.')}
            />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 22,
  },
  itemCard: {
    overflow: 'hidden',
  },
  unreadCard: {
    borderColor: colors.brand,
    backgroundColor: colors.panel2,
  },
  itemBody: {
    padding: spacing.lg,
    gap: 6,
  },
  pressed: {
    opacity: 0.85,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleDotRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.brand,
  },
  itemTitle: {
    flex: 1,
    color: colors.ink,
    fontWeight: '600',
    fontSize: 14,
  },
  itemTime: {
    color: colors.muted,
    fontFamily: 'monospace',
    fontSize: 11,
  },
  itemMessage: {
    color: colors.ink2,
    fontSize: 13,
    lineHeight: 18,
  },
  skeletonWrap: {
    gap: spacing.sm,
  },
});

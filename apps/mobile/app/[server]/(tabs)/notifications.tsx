// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NotificationsView } from '@/features/notifications/notifications-view';
import { colors } from '@/lib/theme';

export default function NotificationsTabScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <NotificationsView />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.app,
  },
});

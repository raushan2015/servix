// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChatView } from '@/features/chat/chat-view';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { t } from '@/lib/i18n';
import { colors } from '@/lib/theme';

export default function ChatTabScreen() {
  return (
    <RemoteScreenGate feature={t('AI Chat')} showBack={false} requiredScope="ai:chat">
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ChatView />
      </SafeAreaView>
    </RemoteScreenGate>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.app,
  },
});

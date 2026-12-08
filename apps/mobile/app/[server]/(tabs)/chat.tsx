import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChatView } from '@/features/chat/chat-view';
import { colors } from '@/lib/theme';

export default function ChatTabScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ChatView />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.app,
  },
});

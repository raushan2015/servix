// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddServerView } from '@/features/servers/add-server-view';
import { colors } from '@/lib/theme';

export default function AddServerScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safeArea}>
      <AddServerView
        onServerReady={(serverId) => {
          router.replace(`/${serverId}/sign-in`);
        }}
        onDemoReady={(serverId) => {
          router.replace(`/${serverId}/(tabs)`);
        }}
        onSyncedMultiple={() => {
          router.replace('/?list=1');
        }}
        onCancel={() => {
          router.back();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.app,
  },
});

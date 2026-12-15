// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TwoFactorView } from '@/features/auth/two-factor-view';
import { useCurrentServer } from '@/features/servers/server-context';
import { colors } from '@/lib/theme';

export default function TwoFactorScreen() {
  const router = useRouter();
  const { server, serverId } = useCurrentServer();

  return (
    <SafeAreaView style={styles.safeArea}>
      <TwoFactorView
        server={server}
        onVerified={() => {
          router.replace(`/${serverId}/(tabs)`);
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

// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SignInView } from '@/features/auth/sign-in-view';
import { useCurrentServer } from '@/features/servers/server-context';
import { colors } from '@/lib/theme';

export default function SignInScreen() {
  const router = useRouter();
  const { server, serverId } = useCurrentServer();

  return (
    <SafeAreaView style={styles.safeArea}>
      <SignInView
        server={server}
        onSignedIn={() => {
          router.replace(`/${serverId}/(tabs)`);
        }}
        onTwoFactorRequired={() => {
          router.push(`/${serverId}/two-factor`);
        }}
        onChangeServer={() => {
          router.replace('/?list=1');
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

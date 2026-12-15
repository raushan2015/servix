// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MoreView } from '@/features/more/more-view';
import { colors } from '@/lib/theme';

export default function MoreTabScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <MoreView />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.app,
  },
});

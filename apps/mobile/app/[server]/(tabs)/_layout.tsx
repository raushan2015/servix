// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '@/lib/theme';

export default function TabsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.app },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="terminal" />
      <Stack.Screen name="chat" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="more" />
    </Stack>
  );
}

import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

export default function MonitoringRedirectScreen() {
  const { server } = useLocalSearchParams<{ server: string }>();
  if (!server) return <Redirect href="/" />;
  return <Redirect href={`/${server}/settings/monitoring`} />;
}

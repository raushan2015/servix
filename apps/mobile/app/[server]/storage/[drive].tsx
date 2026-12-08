import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { DriveDetailView } from '@/features/server-storage/drive-detail-view';

export default function DriveDetailScreen() {
  const { drive } = useLocalSearchParams<{ drive: string }>();
  return <DriveDetailView driveName={drive ?? 'sda'} />;
}

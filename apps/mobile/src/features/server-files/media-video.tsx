// Author: RAUSHAN KUMAR CHAUDHARY
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';
import React, { useEffect } from 'react';

export function MediaVideo({ source, onError }: { source: VideoSource; onError: () => void }) {
  const player = useVideoPlayer(source);
  useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') onError();
    });
    if (player.status === 'error') onError();
    return () => subscription.remove();
  }, [player, onError]);

  return (
    <VideoView
      testID="file-video"
      player={player}
      nativeControls
      contentFit="contain"
      fullscreenOptions={{ enable: true }}
      style={{ flex: 1, width: '100%' }}
    />
  );
}

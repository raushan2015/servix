// Author: RAUSHAN KUMAR CHAUDHARY
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useServerActivity, useServerHistory, useServerOverview } from './queries';

jest.mock('@/features/servers/server-context', () => ({ useOptionalCurrentServer: () => null }));
jest.mock('@/lib/server-aware-api', () => ({
  peerAwareServerApi: jest.fn(async () => ({})),
  scopedServerId: (id: string) => id,
}));

it('pauses covered dashboard queries, resumes on focus and polls settings once per minute', async () => {
  jest.useFakeTimers();
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  const focused = jest.mocked(useIsFocused);
  const api = jest.mocked(peerAwareServerApi);
  try {
    focused.mockReturnValue(false);
    const { rerender, unmount } = await renderHook(
      ({ mode }: { mode: 'live' | 'summary' }) => {
        useServerOverview('local', mode);
        useServerHistory('local', '1h');
        useServerActivity('local');
      },
      {
        initialProps: { mode: 'live' as const },
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(api).not.toHaveBeenCalled();
    focused.mockReturnValue(true);
    await rerender({ mode: 'live' });
    expect(api).toHaveBeenCalledTimes(3);
    await act(async () => jest.advanceTimersByTimeAsync(5_000));
    expect(api).toHaveBeenCalledTimes(5);
    await rerender({ mode: 'summary' });
    api.mockClear();
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(api.mock.calls.filter(([, , path]) => path === '/server/overview')).toHaveLength(1);
    await unmount();
  } finally {
    focused.mockReturnValue(true);
    client.clear();
    jest.useRealTimers();
  }
});

// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ChatView } from '@/features/chat/chat-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'AI Chat' };

export default async function ChatPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.chats(), '/chats'],
    [qk.chatPolicy, '/chats/policy'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <ChatView />
      </Suspense>
    </HydrationBoundary>
  );
}

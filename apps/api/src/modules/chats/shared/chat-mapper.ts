// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatListItem, ChatMessageItem, ChatModelRef } from '@servix/types';
import { activitiesOf } from './chat-activities.js';
import { attachmentsOf } from './chat-attachments.js';
import { stepsOf } from './chat-steps.js';

export interface ChatRow {
  id: string;
  title: string;
  channel: string;
  lastMessageAt: Date;
}

export interface MessageRow {
  id: string;
  role: string;
  content: string;
  status: string;
  model: string | null;
  steps: unknown;
  activities?: unknown;
  attachments?: unknown;
  createdAt: Date;
}

export const toChatItem = (c: ChatRow, model: ChatModelRef | null, preview: string | null): ChatListItem => ({
  id: c.id,
  title: c.title,
  channel: c.channel === 'telegram' ? 'telegram' : 'web',
  lastMessageAt: c.lastMessageAt.toISOString(),
  preview,
  model,
});

export const toMessageItem = (m: MessageRow, userName: string): ChatMessageItem => ({
  id: m.id,
  role: m.role === 'user' ? 'user' : 'assistant',
  authorName: m.role === 'user' ? userName : 'Assistant',
  content: m.content,
  status: m.status === 'pending' || m.status === 'failed' ? m.status : 'done',
  model: m.model,
  steps: stepsOf(m.steps),
  activities: activitiesOf(m.activities),
  attachments: attachmentsOf(m.attachments),
  createdAt: m.createdAt.toISOString(),
});

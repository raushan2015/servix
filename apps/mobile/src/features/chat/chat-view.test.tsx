// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatMessageItem } from '@servix/types';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { LanguageProvider } from '@/lib/i18n';
import { ChatMessageCard } from './components/chat-message-card';

describe('ChatMessageCard attachments', () => {
  it('renders uploaded attachments and invokes download on tap', async () => {
    const onDownload = jest.fn();
    const message: ChatMessageItem = {
      id: 'msg-user-1',
      role: 'user',
      authorName: 'Raushan',
      content: 'Fix the TLS block and check the diagram',
      status: 'done',
      model: null,
      steps: [],
      activities: [],
      attachments: [
        {
          id: '11111111-1111-1111-1111-111111111111',
          name: 'diagram.png',
          relPath: 'diagram.png',
          mimeType: 'image/png',
          size: 42_000,
          origin: 'uploaded',
        },
        {
          id: '22222222-2222-2222-2222-222222222222',
          name: 'nginx.conf',
          relPath: 'nginx.conf',
          mimeType: 'text/plain',
          size: 1_240,
          origin: 'uploaded',
        },
      ],
      createdAt: '2026-12-03T12:00:00.000Z',
    };

    await render(
      <LanguageProvider initialLanguage="en">
        <ChatMessageCard
          message={message}
          chatId="chat-1"
          serverAddress="https://panel.example.com"
          authToken="tok_123"
          deciding={false}
          onDecide={jest.fn()}
          onDownloadAttachment={onDownload}
        />
      </LanguageProvider>,
    );

    expect(screen.getByText('diagram.png')).toBeTruthy();
    expect(screen.getByText('nginx.conf')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Download nginx.conf'));
    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(onDownload).toHaveBeenCalledWith(expect.objectContaining({ name: 'nginx.conf' }));
  });

  it('renders Modified and Generated deliverable badges on assistant messages', async () => {
    const onDownload = jest.fn();
    const message: ChatMessageItem = {
      id: 'msg-assistant-1',
      role: 'assistant',
      authorName: 'Assistant',
      content: 'Updated `nginx.conf` and generated a PDF summary.',
      status: 'done',
      model: 'claude-code/claude-sonnet-5-5',
      steps: [],
      activities: [],
      attachments: [
        {
          id: '33333333-3333-3333-3333-333333333333',
          name: 'nginx.conf',
          relPath: 'nginx.conf',
          mimeType: 'text/plain',
          size: 1_512,
          origin: 'modified',
        },
        {
          id: '44444444-4444-4444-4444-444444444444',
          name: 'audit-report.pdf',
          relPath: 'out/audit-report.pdf',
          mimeType: 'application/pdf',
          size: 128_000,
          origin: 'created',
        },
      ],
      createdAt: '2026-12-03T12:00:15.000Z',
    };

    await render(
      <LanguageProvider initialLanguage="en">
        <ChatMessageCard
          message={message}
          chatId="chat-1"
          serverAddress="https://panel.example.com"
          authToken="tok_123"
          deciding={false}
          onDecide={jest.fn()}
          onDownloadAttachment={onDownload}
        />
      </LanguageProvider>,
    );

    expect(screen.getByText('Modified')).toBeTruthy();
    expect(screen.getByText('Generated')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Download audit-report.pdf'));
    expect(onDownload).toHaveBeenCalledWith(
      expect.objectContaining({ id: '44444444-4444-4444-4444-444444444444', origin: 'created' }),
    );
  });

  it('displays exact live agent activities while working and collapsible summary when done', async () => {
    const liveMessage: ChatMessageItem = {
      id: 'msg-live-1',
      role: 'assistant',
      authorName: 'Assistant',
      content: '',
      status: 'pending',
      model: 'claude-code/claude-sonnet-5-5',
      steps: [],
      activities: [
        {
          id: 'act-1',
          action: 'reading',
          target: '/etc/nginx/nginx.conf',
          tool: 'Read',
          state: 'done',
          at: '2026-12-06T00:00:01.000Z',
        },
        {
          id: 'act-2',
          action: 'editing',
          target: '/etc/hosts',
          tool: 'run_command',
          state: 'running',
          at: '2026-12-06T00:00:02.000Z',
        },
      ],
      attachments: [],
      createdAt: '2026-12-06T00:00:00.000Z',
    };

    const view = await render(
      <LanguageProvider initialLanguage="en">
        <ChatMessageCard
          message={liveMessage}
          chatId="chat-1"
          deciding={false}
          onDecide={jest.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByText('Editing /etc/hosts…')).toBeTruthy();
    expect(screen.getByText('Agent activity')).toBeTruthy();
    expect(screen.getByText('/etc/nginx/nginx.conf')).toBeTruthy();
    expect(screen.getByText('/etc/hosts')).toBeTruthy();

    await view.rerender(
      <LanguageProvider initialLanguage="en">
        <ChatMessageCard
          message={{
            ...liveMessage,
            status: 'done',
            content: 'Updated hosts cleanly.',
            activities: liveMessage.activities.map((a) => ({ ...a, state: 'done' as const })),
          }}
          chatId="chat-1"
          deciding={false}
          onDecide={jest.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByText('Agent activity (2)')).toBeTruthy();
    await fireEvent.press(screen.getByText('Agent activity (2)'));
    expect(screen.getByText('Edited')).toBeTruthy();
  });
});

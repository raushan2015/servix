'use client';

import { useState, useRef } from 'react';
import { SquareTerminal } from 'lucide-react';
import { SettingsHeader } from '../components/settings-header';
import { ConnectionsSidebar, type TerminalTarget } from './components/connections-sidebar';
import { QuickCommands } from './components/quick-commands';
import { TerminalPanel, type TerminalHandle } from './components/terminal-panel';
import { SnippetsTab } from './components/snippets-tab';
import { ScheduledCommandsTab } from './components/scheduled-commands-tab';
import { CommandHistoryTab } from './components/command-history-tab';
import { FileManagerTab } from './components/file-manager-tab';
import { EnvironmentTab } from './components/environment-tab';
import { t, tk } from '@/lib/i18n';

const TABS = [tk('Sessions'), tk('Snippets'), tk('Scheduled Commands'), tk('Command History'), tk('File Manager'), tk('Environment')] as const;
type Tab = (typeof TABS)[number];

export function TerminalView() {
  const [activeTab, setActiveTab] = useState<Tab>('Sessions');
  const terminalPanelRef = useRef<TerminalHandle | null>(null);
  const [connection, setConnection] = useState<TerminalTarget>('local');

  // Run in the terminal (switches to the Sessions tab where the shell lives). `edit`: into the input line to finish first.
  const runInTerminal = (cmd: string, edit = false) => {
    if (activeTab !== 'Sessions') setActiveTab('Sessions');
    // Small wait so the terminal is mounted before the command is sent.
    setTimeout(() => (edit ? terminalPanelRef.current?.typeCommand(cmd) : terminalPanelRef.current?.runCommand(cmd)), 150);
  };

  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <SettingsHeader
        icon={SquareTerminal}
        crumb={t('Terminal')}
        title={t('Terminal')}
        subtitle={t('Access and manage your server directly from the browser. Run commands, manage services, and troubleshoot issues.')}
        updatedAt={Date.now()}
        refreshing={false}
        onRefresh={() => {}}
      />

      <div className="mt-[0.9rem] flex min-h-0 flex-1 flex-col gap-[0.7rem]">
        {/* Tabs */}
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-line pb-2">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === tab ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.3)]' : 'text-ink-3 hover:bg-white/5 hover:text-white'
              }`}
            >
              {t(tab)}
            </button>
          ))}
        </div>

        {/* Content — every tab shows real host data */}
        {activeTab === 'Sessions' && (
          <div className="flex min-h-0 flex-1 gap-4 items-stretch max-lg:flex-col">
            <ConnectionsSidebar activeId={connection} onSelect={setConnection} />
            <TerminalPanel ref={terminalPanelRef} tmux={connection.startsWith('tmux:') ? connection.slice(5) : null} />
            <QuickCommands onRunCommand={runInTerminal} />
          </div>
        )}
        {activeTab === 'Snippets' && <SnippetsTab onRun={runInTerminal} />}
        {activeTab === 'Scheduled Commands' && <ScheduledCommandsTab onRun={runInTerminal} />}
        {activeTab === 'Command History' && <CommandHistoryTab onRun={runInTerminal} />}
        {activeTab === 'File Manager' && <FileManagerTab onRun={runInTerminal} />}
        {activeTab === 'Environment' && <EnvironmentTab />}
      </div>
    </section>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentTool, RuntimeDetection } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpCircle, CheckCircle2, Gauge, PackageCheck, RefreshCw, SquareTerminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { PageHeader } from '@/components/page/page-header';
import { qk } from '@/lib/query-keys';
import { timeAgo } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useCheckAiAgents } from './api/actions/use-check-ai-agents';
import { useInstallAiAgents } from './api/actions/use-install-ai-agents';
import { useRemoveAiAgent } from './api/actions/use-remove-ai-agent';
import { useResetHermesSessions } from './api/actions/use-reset-hermes-sessions';
import { useSignOutAiAgent } from './api/actions/use-sign-out-ai-agent';
import { useAiAgents, useHermesConfig, useInstallTask } from './api/queries';
import { AgentCard } from './components/agent-card';
import { HermesConfigDialog } from './components/hermes-config-dialog';
import { HermesMessagingDialog } from './components/hermes-messaging-dialog';
import { HermesRuntimeCard } from './components/hermes-runtime-card';
import { InstallProgress } from './components/install-progress';
import { TerminalDialog } from './components/terminal-dialog';
import { t } from '@/lib/i18n';

const FAMILY: Record<RuntimeDetection['os']['family'], string> = {
  debian: 'Debian family',
  rhel: 'Red Hat family',
  suse: 'SUSE family',
  arch: 'Arch family',
  alpine: 'Alpine',
  slackware: 'Slackware',
  unraid: 'Unraid (Slackware-based)',
  gentoo: 'Gentoo',
  void: 'Void',
  nixos: 'NixOS',
  truenas: 'TrueNAS',
  linux: 'Other Linux',
};

type Terminal = { mode: 'login' | 'tool'; tool: AiAgentTool } | { mode: 'shell' };

/**
 * AI › AI Agents: the AI agents of the internet on this server — install them, see which version is there and
 * whether a newer one is out, update, sign in to the plan you already pay for, open one in a terminal, remove it.
 * Orca, the app the agents are run from, is among them as a service: running or not instead of signed in.
 */
export function AiAgentsView() {
  const { activeId } = useActiveServer();
  return <AiAgentsWorkspace key={activeId} />;
}

function AiAgentsWorkspace() {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canOpenShellTerminal = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('terminal:access'));
  const { data, isLoading, error } = useAiAgents();
  const hermesCfg = useHermesConfig();
  const check = useCheckAiAgents();
  const install = useInstallAiAgents();
  const remove = useRemoveAiAgent();
  const signOut = useSignOutAiAgent();
  const resetHermes = useResetHermesSessions();
  const [taskId, setTaskId] = useState<string | null>(null);
  const task = useInstallTask(taskId);
  const [terminal, setTerminal] = useState<Terminal | null>(null);
  const [removing, setRemoving] = useState<AiAgentTool | null>(null);
  const [configuringHermes, setConfiguringHermes] = useState(false);
  const [messagingHermes, setMessagingHermes] = useState(false);
  const qc = useQueryClient();
  const now = useNow()?.getTime() ?? 0;
  const running = task.data?.state === 'running' || install.isPending;
  const finished = !!task.data && task.data.state !== 'running';
  // What an install or a sign-in changed is asked again from the server.
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: qk.scoped(activeId, qk.aiAgents) });
    void qc.invalidateQueries({ queryKey: qk.scoped(activeId, qk.aiAgentHermes) });
    void qc.invalidateQueries({ queryKey: qk.scoped(activeId, qk.chatModels) });
  };
  useEffect(() => {
    if (finished) refresh();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per finished task
  }, [finished, task.data?.id, task.data?.state]);

  const start = (tools: string[], update: boolean) => install.mutate({ tools, update }, { onSuccess: (task) => setTaskId(task.id) });
  const tools = data?.tools ?? [];
  const hermesTool = tools.find((x) => x.key === 'hermes');
  const installedCount = tools.filter((x) => x.installed).length;
  const signedInCount = tools.filter((x) => x.installed && x.signedIn).length;
  const withLimitsCount = tools.filter((x) => (x.limits?.length ?? 0) > 0).length;
  const outdated = tools.filter((x) => x.updateAvailable).map((x) => x.key);
  const server = data?.server;
  const failure = install.error ?? remove.error ?? signOut.error ?? check.error ?? resetHermes.error ?? error;

  return (
    <>
      <section className="flex min-h-0 flex-col pt-[0.4rem] lg:col-span-2 lg:col-start-2 lg:row-start-1">
        <PageHeader
          title={t('AI Agents')}
          subtitle={t('The AI agents of the internet, installed on this server and kept up to date. Sign one in with the plan you already have and it also answers in AI Chat.')}
          actions={
            <>
              {canOpenShellTerminal && (
                <button type="button" onClick={() => setTerminal({ mode: 'shell' })} className="flex h-[2.2rem] items-center gap-[0.45rem] rounded-[0.45rem] border border-cyan-400/35 bg-cyan-500/10 px-[0.9rem] text-[0.8rem] font-medium text-cyan-100 transition hover:border-cyan-300/60 hover:bg-cyan-500/20">
                  <SquareTerminal className="h-[0.95rem] w-[0.95rem] text-cyan-300" /> {t('Terminal')}
                </button>
              )}
              <button type="button" disabled={check.isPending} onClick={() => check.mutate()} className="flex h-[2.2rem] items-center gap-[0.45rem] rounded-[0.45rem] border border-violet-400/35 bg-violet-500/10 px-[0.9rem] text-[0.8rem] font-medium text-violet-100 transition hover:border-violet-300/60 hover:bg-violet-500/20 disabled:opacity-60">
                <RefreshCw className={`h-[0.95rem] w-[0.95rem] text-violet-300 ${check.isPending ? 'animate-spin' : ''}`} /> {t('Check for updates')}
              </button>
              {outdated.length > 0 && (
                <button type="button" disabled={running} onClick={() => start(outdated, true)} className="flex h-[2.2rem] items-center gap-[0.45rem] rounded-[0.45rem] bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-[0.95rem] text-[0.8rem] font-semibold text-white shadow-[0_2px_14px_rgba(249,115,22,0.35)] transition hover:from-amber-400 hover:via-orange-400 hover:to-rose-400 disabled:opacity-60">
                  <ArrowUpCircle className="h-[0.95rem] w-[0.95rem]" /> {t('Update all ({length})', { length: outdated.length })}
                </button>
              )}
            </>
          }
        />
        <div className="mt-[0.55rem] flex flex-wrap items-center justify-between gap-[0.55rem]">
          <p className="text-[0.74rem] text-muted" suppressHydrationWarning>
            {server ? t('{os} · {family} · {arch} · package manager: {pm}', { os: server.os.name, family: FAMILY[server.os.family], arch: server.arch, pm: server.packageManager ?? t('none') }) : ' '}
            {data ? ` · ${t('checked {when}', { when: timeAgo(data.checkedAt, now) })}` : ''}
          </p>
          {tools.length > 0 && (
            <div className="flex flex-wrap items-center gap-[0.4rem]">
              <span className="inline-flex items-center gap-[0.3rem] rounded-full border border-emerald-400/35 bg-emerald-500/12 px-[0.55rem] py-[0.12rem] text-[0.68rem] font-medium text-emerald-300">
                <CheckCircle2 className="h-[0.76rem] w-[0.76rem]" aria-hidden="true" /> {t('{count} signed in', { count: signedInCount })}
              </span>
              <span className="inline-flex items-center gap-[0.3rem] rounded-full border border-sky-400/35 bg-sky-500/12 px-[0.55rem] py-[0.12rem] text-[0.68rem] font-medium text-sky-300">
                <PackageCheck className="h-[0.76rem] w-[0.76rem]" aria-hidden="true" /> {t('{installed}/{total} installed', { installed: installedCount, total: tools.length })}
              </span>
              {withLimitsCount > 0 && (
                <span className="inline-flex items-center gap-[0.3rem] rounded-full border border-fuchsia-400/35 bg-fuchsia-500/12 px-[0.55rem] py-[0.12rem] text-[0.68rem] font-medium text-fuchsia-300">
                  <Gauge className="h-[0.76rem] w-[0.76rem]" aria-hidden="true" /> {t('{count} with live limits', { count: withLimitsCount })}
                </span>
              )}
              {outdated.length > 0 && (
                <span className="inline-flex items-center gap-[0.3rem] rounded-full border border-amber-400/35 bg-amber-500/12 px-[0.55rem] py-[0.12rem] text-[0.68rem] font-medium text-amber-300">
                  <ArrowUpCircle className="h-[0.76rem] w-[0.76rem]" aria-hidden="true" /> {t('{count} updates', { count: outdated.length })}
                </span>
              )}
            </div>
          )}
        </div>
        {failure && <p className="mt-[0.5rem] rounded-[0.4rem] border border-red/40 bg-red/10 px-[0.7rem] py-[0.45rem] text-[0.78rem] text-red">{failure.message}</p>}
        {task.data && (
          <div className="mt-[0.7rem]">
            <p className="mb-[0.3rem] text-[0.78rem] text-ink">{task.data.title}</p>
            <InstallProgress task={task.data} />
          </div>
        )}
        <div className="scrollbar-thin mt-[0.8rem] min-h-0 flex-1 overflow-y-auto pr-[0.2rem] pb-[0.4rem]">
          {isLoading && <p className="py-[2rem] text-center text-[0.85rem] text-ink-2">{t('Asking the server which agents are on it…')}</p>}
          {hermesTool && (
            <HermesRuntimeCard
              tool={hermesTool}
              config={hermesCfg.data}
              busy={running}
              resetting={resetHermes.isPending}
              onInstall={() => start(['hermes'], false)}
              onUpdate={() => start(['hermes'], true)}
              onConfigure={() => setConfiguringHermes(true)}
              onMessaging={() => setMessagingHermes(true)}
              onResetSessions={() => resetHermes.mutate({ scope: 'mine' })}
              onOpen={() => setTerminal({ mode: 'tool', tool: hermesTool })}
              onRemove={() => setRemoving(hermesTool)}
            />
          )}
          <div className="grid grid-cols-1 gap-[0.75rem] sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {tools.map((tool) => (
              <AgentCard
                key={tool.key}
                tool={tool}
                busy={running}
                now={now}
                onInstall={() => start([tool.key], false)}
                onUpdate={() => start([tool.key], true)}
                onSignIn={() => (tool.key === 'hermes' ? setConfiguringHermes(true) : setTerminal({ mode: 'login', tool }))}
                onOpen={() => setTerminal({ mode: 'tool', tool })}
                onSignOut={() => signOut.mutate(tool.key)}
                onRemove={() => setRemoving(tool)}
              />
            ))}
          </div>
          <p className="mt-[0.9rem] max-w-[60rem] text-[0.72rem] leading-[1.1rem] text-muted">
            {t('The agents are installed for the server itself and run as root: the same programs, with the same sign-in, in any terminal of the server. Sign-in happens on the maker’s own page — Servix never sees your password or token. Using a plan through its agent falls under that plan’s terms.')}
          </p>
        </div>
      </section>
      {terminal && (
        <TerminalDialog
          title={terminal.mode === 'shell' ? t('Server terminal') : terminal.mode === 'login' ? t('Sign in to {name}', { name: terminal.tool.name }) : terminal.tool.name}
          subtitle={
            terminal.mode === 'shell'
              ? t('A root shell on this server, with every installed agent on its PATH.')
              : terminal.mode === 'login'
                ? t('Follow what {name} prints: open the link, sign in on its page, and paste the code here if it asks for one.', { name: terminal.tool.name })
                : terminal.tool.server
                  ? t('{name} runs on this server as a service. Below: how it stands and the link to pair the {name} app on your computer or phone with, then a root shell. Keep the link to yourself — it opens this server.', { name: terminal.tool.name })
                  : t('{name} on this server, as root. Close the window to end it.', { name: terminal.tool.name })
          }
          mode={terminal.mode}
          tool={terminal.mode === 'shell' ? undefined : terminal.tool.key}
          onClose={() => {
            setTerminal(null);
            refresh();
          }}
        />
      )}
      {configuringHermes && hermesCfg.data && (
        <HermesConfigDialog config={hermesCfg.data} onClose={() => setConfiguringHermes(false)} />
      )}
      {messagingHermes && <HermesMessagingDialog onClose={() => setMessagingHermes(false)} />}
      {removing && (
        <ConfirmDialog
          title={t('Remove {name}?', { name: removing.name })}
          body={
            removing.server
              ? t('Its service is stopped and the program is taken off this server. Its settings and the devices paired with it stay, so it can be installed again later.')
              : t('The program is taken off this server. Its settings and its sign-in stay, so it can be installed again later and is still signed in.')
          }
          confirm={t('Remove')}
          onConfirm={() => remove.mutateAsync(removing.key)}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { HardDrive, Plus, SquareTerminal, X } from 'lucide-react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { HostTaskDialog } from '../../components/host-task-dialog';
import { useFeedback } from '../../use-feedback';
import { useCreateTerminalSession } from '../api/actions/use-create-terminal-session';
import { useInstallTmux } from '../api/actions/use-install-tmux';
import { useKillTerminalSession } from '../api/actions/use-kill-terminal-session';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useMe } from '@/features/profile/api/queries';
import { qk } from '@/lib/query-keys';
import { TERMINAL_SESSIONS, useTerminalSessions } from '../api/queries';
import { t } from '@/lib/i18n';

/** 'local' is the server's own shell; 'tmux:<name>' a tmux session of the server. */
export type TerminalTarget = 'local' | `tmux:${string}`;

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  return s < 3600 ? t('{v1} min', { v1: Math.max(1, Math.floor(s / 60)) }) : s < 86_400 ? t('{v1} h', { v1: Math.floor(s / 3600) }) : t('{v1} d', { v1: Math.floor(s / 86_400) });
};

/**
 * The server's own shell and every tmux session on it. Add starts a new tmux session and opens it; a session goes on
 * running when the page is closed, until it is ended here or from inside (exit).
 */
export function ConnectionsSidebar({ activeId, onSelect }: { activeId: TerminalTarget; onSelect: (id: TerminalTarget) => void }) {
  const { activeId: activeServerId, isRemote, hasScope } = useActiveServer();
  const me = useMe().data;
  const canManageTerminal =
    (me?.permissions.includes('server:manage') ?? false) && (!isRemote || hasScope('terminal:access'));
  const fb = useFeedback();
  const qc = useQueryClient();
  const sessions = useTerminalSessions();
  const create = useCreateTerminalSession();
  const kill = useKillTerminalSession();
  const install = useInstallTmux();
  const [ending, setEnding] = useState<string | null>(null);
  const [task, setTask] = useState<HostTask | null>(null);
  const data = sessions.data;

  const add = () =>
    create.mutateAsync(undefined).then(
      (s) => onSelect(`tmux:${s.name}`),
      (e: Error) => fb.setError(e.message || t('The session could not be started')),
    );
  const row = (active: boolean) => `group w-full flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${active ? 'bg-brand/10 border-brand/30' : 'hover:bg-white/5 border-transparent'}`;

  return (
    <div className="w-[240px] max-lg:max-h-[13rem] max-lg:w-full flex-shrink-0 flex flex-col bg-[#020a14] rounded-lg border border-line overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-line">
        <h3 className="text-sm font-medium text-white">{t('Connections')}</h3>
        {data?.tmux !== false && (
          <button
            type="button"
            disabled={!data || create.isPending}
            title={t('Start a new tmux session: it keeps running when you close the page')}
            className="flex items-center gap-1 rounded bg-brand/10 px-2 py-1 text-xs font-medium text-brand hover:bg-brand/20 disabled:opacity-50"
            onClick={() => void add()}
          >
            <Plus className="h-3 w-3" /> {create.isPending ? t('Starting…') : t('Add')}
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {data && (
          <button type="button" onClick={() => onSelect('local')} className={row(activeId === 'local')} title={t("The server's own shell: it ends when you close the page")}>
            <div className="rounded bg-white/5 p-2 text-brand">
              <HardDrive className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="truncate text-sm font-medium text-white">{data.host.name}</div>
              <div className="truncate text-xs text-ink-3">{t('Shell')} · {data.host.fqdn}</div>
            </div>
            <div className="h-2 w-2 rounded-full bg-green" />
          </button>
        )}
        {data?.sessions.map((s) => {
          const id = `tmux:${s.name}` as const;
          return (
            <div key={s.name} className={row(activeId === id)}>
              <button type="button" onClick={() => onSelect(id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" title={t('tmux session {name}: open it here', { name: s.name })}>
                <div className="rounded bg-white/5 p-2 text-sky-400">
                  <SquareTerminal className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-white">{s.name}</div>
                  <div className="truncate text-xs text-ink-3">
                    {s.attached ? t('attached') : t('detached')} · {t('{v1} window(s)', { v1: s.windows })} · {ago(s.activityAt)}
                  </div>
                </div>
              </button>
              <button type="button" aria-label={t('End the session {name}', { name: s.name })} title={t('End this session')} onClick={() => setEnding(s.name)} className="rounded p-1 text-ink-3 opacity-60 hover:bg-red/10 hover:text-red group-hover:opacity-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
        {data?.tmux === false && (
          <div className="rounded-lg border border-line bg-panel/40 p-3 text-[0.72rem] text-ink-2">
            <p>{t('tmux is not installed on this server. With it, a session keeps running when you close the page, and you can come back to it.')}</p>
            <button
              type="button"
              disabled={install.isPending}
              onClick={() => void install.mutateAsync().then(setTask, (e: Error) => fb.setError(e.message || t('tmux could not be installed')))}
              className="mt-2 rounded bg-brand px-3 py-1 text-xs font-medium text-white hover:bg-brand-light disabled:opacity-50"
            >
              {t('Install tmux')}
            </button>
          </div>
        )}
        {data?.tmux && !data.sessions.length && <p className="p-2 text-center text-[0.7rem] text-ink-3">{t('No tmux sessions yet — Add starts one.')}</p>}
        {!data && <p className="p-3 text-center text-xs text-ink-3">{sessions.isError ? t('The sessions could not be read.') : t('Loading…')}</p>}
      </div>
      {ending && (
        <ConfirmDialog
          title={t('End the session {name}?', { name: ending })}
          body={t('Everything still running in it is stopped.')}
          confirm={t('End session')}
          onConfirm={() =>
            kill.mutateAsync(ending).then(() => {
              if (activeId === `tmux:${ending}`) onSelect('local');
            })
          }
          onClose={() => setEnding(null)}
        />
      )}
      {task && <HostTaskDialog title={t('Install tmux')} taskId={task.id} onDone={() => void qc.invalidateQueries({ queryKey: qk.scoped(activeServerId, TERMINAL_SESSIONS) })} onClose={() => setTask(null)} />}
    </div>
  );
}

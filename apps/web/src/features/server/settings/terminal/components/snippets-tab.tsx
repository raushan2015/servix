// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Play, Plus, Search, TextCursorInput, Trash2 } from 'lucide-react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { useFeedback } from '../../use-feedback';
import { BUILTIN_SNIPPETS } from './builtin-snippets';
import { t } from '@/lib/i18n';

type Snippet = { id: string; name: string; command: string };

/** A command with a part to fill in (<service>) goes into the input line; any other runs at once. */
const needsInput = (command: string) => /<[^>]+>/.test(command);

/**
 * The built-in library of commands (Docker, tmux, services…, always there) and the person's own snippets, stored on
 * the host. Both run in the terminal.
 */
export function SnippetsTab({ onRun }: { onRun: (command: string, edit?: boolean) => void }) {
  const { activeId } = useActiveServer();
  const fb = useFeedback();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [group, setGroup] = useState('');
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  const { data: snippets } = useQuery({
    queryKey: qk.scoped(activeId, ['server', 'terminal', 'snippets']),
    queryFn: () => serverAwareApi<Snippet[]>(activeId, '/server/terminal/snippets'),
  });

  const add = useScopedMutation<{ name: string; command: string }, Snippet>(
    (serverId, s) => serverAwareApi<Snippet>(serverId, '/server/terminal/snippets', { method: 'POST', body: JSON.stringify(s) }),
    async (qc, serverId) => {
      fb.setNotice(t('Snippet saved'));
      setAdding(false);
      setName('');
      setCommand('');
      await qc.invalidateQueries({ queryKey: qk.scoped(serverId, ['server', 'terminal', 'snippets']) });
    },
  );

  const remove = useScopedMutation<string, unknown>(
    (serverId, id) => serverAwareApi(serverId, '/server/terminal/snippets/delete', { method: 'POST', body: JSON.stringify({ id }) }),
    (qc, serverId) => qc.invalidateQueries({ queryKey: qk.scoped(serverId, ['server', 'terminal', 'snippets']) }),
  );

  const copy = (key: string, text: string) =>
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    });

  const term = q.trim().toLowerCase();
  const groups = BUILTIN_SNIPPETS.filter((g) => !group || g.key === group)
    .map((g) => ({ ...g, snippets: g.snippets.filter((s) => !term || `${t(s.name)} ${s.command}`.toLowerCase().includes(term)) }))
    .filter((g) => g.snippets.length);

  const runButton = (cmd: string, label: string) =>
    needsInput(cmd) ? (
      <button type="button" aria-label={t('Fill in {name}', { name: label })} title={t('Into the terminal to fill in the part in <brackets>')} onClick={() => onRun(cmd, true)} className="rounded border border-line bg-brand/10 p-2 text-brand hover:bg-brand/20">
        <TextCursorInput className="h-4 w-4" />
      </button>
    ) : (
      <button type="button" aria-label={t('Run {name}', { name: label })} title={t('Run in the terminal')} onClick={() => onRun(cmd)} className="rounded border border-line bg-brand/10 p-2 text-brand hover:bg-brand/20">
        <Play className="h-4 w-4" />
      </button>
    );

  return (
    <div className="flex min-h-0 flex-1 gap-[0.8rem] max-lg:flex-col">
      <div className="flex min-h-0 flex-[1.4] flex-col rounded-lg border border-line bg-panel/40 p-4 max-lg:min-h-[28rem]">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-medium text-white">{t('Command Library')}</h3>
          <label className="flex h-[2rem] w-[14rem] max-w-full items-center gap-2 rounded border border-line bg-panel-2 px-2">
            <Search className="h-3.5 w-3.5 text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search commands')} className="min-w-0 flex-1 bg-transparent text-xs text-white outline-none placeholder:text-ink-3" />
          </label>
        </div>
        <div className="mb-3 flex flex-wrap gap-1">
          {[{ key: '', label: 'All' }, ...BUILTIN_SNIPPETS].map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setGroup(g.key)}
              className={`rounded px-2.5 py-1 text-xs ${group === g.key ? 'bg-brand text-white' : 'border border-line text-ink-2 hover:text-white'}`}
            >
              {g.key ? t(g.label) : t('All')}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
          {groups.map((g) => (
            <section key={g.key}>
              <h4 className="mb-1.5 text-[0.7rem] font-medium tracking-wide text-ink-3 uppercase">{t(g.label)}</h4>
              <div className="space-y-1.5">
                {g.snippets.map((s) => {
                  const key = `${g.key}:${s.command}`;
                  return (
                    <div key={key} className="flex items-center gap-3 rounded-lg border border-line bg-panel px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[0.8rem] text-white">{t(s.name)}</div>
                        <div className="truncate font-mono text-[0.7rem] text-ink-2" title={s.command}>
                          {s.command}
                        </div>
                      </div>
                      <button type="button" aria-label={t('Copy {name}', { name: t(s.name) })} title={t('Copy')} onClick={() => copy(key, s.command)} className="rounded border border-line p-2 text-ink-2 hover:text-white">
                        {copied === key ? <Check className="h-4 w-4 text-green" /> : <Copy className="h-4 w-4" />}
                      </button>
                      {runButton(s.command, t(s.name))}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          {!groups.length && <p className="p-4 text-center text-sm text-ink-2">{t('No command matches.')}</p>}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-line bg-panel/40 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-medium text-white">{t('Saved Snippets')}</h3>
          <button type="button" className="flex items-center gap-1 rounded bg-brand/10 px-2 py-1 text-xs font-medium text-brand hover:bg-brand/20" onClick={() => setAdding((a) => !a)}>
            <Plus className="h-3 w-3" /> {adding ? t('Close') : t('Add Snippet')}
          </button>
        </div>

        {adding && (
          <div className="mb-3 flex flex-col gap-2 rounded-lg border border-line bg-canvas-1 p-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Snippet name (e.g. disk usage)')} className="flex h-[2rem] rounded border border-line bg-panel-2 px-2 text-xs text-white" />
            <textarea value={command} onChange={(e) => setCommand(e.target.value)} rows={3} placeholder={t('df -h')} className="rounded border border-line bg-panel-2 px-2 py-1 font-mono text-xs text-white" />
            <p className="text-[0.66rem] text-ink-3">{t('A part in <angle brackets> is filled in each time before it runs.')}</p>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!name.trim() || !command.trim()}
                onClick={() =>
                  void add
                    .mutateAsync({ name: name.trim(), command: command.trim() })
                    .catch((e: Error) => fb.setError(e.message || t('Could not save the snippet')))
                }
                className="rounded bg-brand px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
              >
                {t('Save Snippet')}
              </button>
            </div>
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {(snippets ?? []).map((s) => (
            <div key={s.id} className="flex items-center gap-3 rounded-lg border border-line bg-panel p-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-white">{s.name}</div>
                <div className="truncate font-mono text-[0.7rem] text-ink-2">{s.command}</div>
              </div>
              {runButton(s.command, s.name)}
              <button type="button" aria-label={t('Delete {name}', { name: s.name })} onClick={() => remove.mutate(s.id)} className="rounded border border-red/30 bg-red/10 p-2 text-red hover:bg-red/20">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {!snippets?.length && !adding && <p className="p-4 text-center text-sm text-ink-2">{t('No snippets saved yet — add the commands you run often. They are stored on this server.')}</p>}
        </div>
      </div>
    </div>
  );
}

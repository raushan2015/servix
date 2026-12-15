// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatActivity, ChatActivityAction } from '@servix/types';
import {
  Brain,
  Check,
  ChevronRight,
  CircleAlert,
  Eye,
  FilePenLine,
  FilePlus2,
  Globe,
  ListTodo,
  LoaderCircle,
  PenLine,
  Search,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';

const ACTION_STYLE: Record<ChatActivityAction, { cls: string }> = {
  thinking: { cls: 'text-violet-300' },
  reading: { cls: 'text-sky-300' },
  searching: { cls: 'text-cyan-300' },
  writing: { cls: 'text-emerald-300' },
  editing: { cls: 'text-amber-300' },
  creating: { cls: 'text-emerald-300' },
  deleting: { cls: 'text-rose-300' },
  fetching: { cls: 'text-indigo-300' },
  planning: { cls: 'text-fuchsia-300' },
  running: { cls: 'text-brand-2' },
};

function ActionIcon({ action }: { action: ChatActivityAction }) {
  const cls = `h-[0.78rem] w-[0.78rem] shrink-0 ${ACTION_STYLE[action].cls}`;
  switch (action) {
    case 'thinking':
      return <Brain className={cls} />;
    case 'reading':
      return <Eye className={cls} />;
    case 'searching':
      return <Search className={cls} />;
    case 'writing':
      return <PenLine className={cls} />;
    case 'editing':
      return <FilePenLine className={cls} />;
    case 'creating':
      return <FilePlus2 className={cls} />;
    case 'deleting':
      return <Trash2 className={cls} />;
    case 'fetching':
      return <Globe className={cls} />;
    case 'planning':
      return <ListTodo className={cls} />;
    case 'running':
      return <Terminal className={cls} />;
  }
}

/** Human-readable verb for one AI agent activity action. */
export function activityVerb(action: ChatActivityAction, active: boolean): string {
  switch (action) {
    case 'thinking':
      return active ? t('Thinking') : t('Thought');
    case 'reading':
      return active ? t('Reading') : t('Read');
    case 'searching':
      return active ? t('Searching') : t('Searched');
    case 'writing':
      return active ? t('Writing') : t('Wrote');
    case 'editing':
      return active ? t('Editing') : t('Edited');
    case 'creating':
      return active ? t('Creating') : t('Created');
    case 'deleting':
      return active ? t('Deleting') : t('Deleted');
    case 'fetching':
      return active ? t('Fetching') : t('Fetched');
    case 'planning':
      return active ? t('Planning') : t('Planned');
    case 'running':
      return active ? t('Running') : t('Ran');
  }
}

/** Full live status label for one activity item (e.g. "Reading /etc/nginx/nginx.conf…"). */
export function activityLabel(activity: ChatActivity): string {
  const active = activity.state === 'running';
  const verb = activityVerb(activity.action, active);
  const base = activity.target ? `${verb} ${activity.target}` : verb;
  return active ? `${base}…` : base;
}

/**
 * Live and completed activity log inside an assistant message: shows exact actions (reading, writing, editing,
 * creating, searching, thinking, running) in real time while working, and collapses cleanly once finished.
 */
export function ChatActivityList({ activities, pending }: { activities: ChatActivity[]; pending: boolean }) {
  const [expanded, setExpanded] = useState(false);
  if (!activities.length) return null;

  const visible = pending && !expanded && activities.length > 6 ? activities.slice(-6) : activities;
  const open = pending || expanded;
  const latest = activities.at(-1);

  return (
    <div className="mb-[0.55rem] rounded-[0.45rem] border border-line bg-[#030d1b] text-[0.74rem]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-[0.45rem] px-[0.65rem] py-[0.38rem] text-left text-ink-2 hover:text-ink"
      >
        <ChevronRight className={`h-[0.8rem] w-[0.8rem] shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
        <span className="font-medium text-ink">
          {pending ? t('Agent activity') : t('Agent activity ({count})', { count: activities.length })}
        </span>
        {!open && latest && (
          <span className="min-w-0 flex-1 truncate font-mono text-[0.7rem] text-ink-2">
            · {activityLabel(latest)}
          </span>
        )}
        {pending && activities.length > 6 && (
          <span className="ml-auto shrink-0 text-[0.68rem] text-brand-2">
            {expanded ? t('Show recent') : t('Show all ({count})', { count: activities.length })}
          </span>
        )}
      </button>
      {open && (
        <ul className="space-y-[0.22rem] border-t border-line/70 px-[0.65rem] py-[0.4rem]">
          {visible.map((a) => (
            <li key={a.id} className="flex items-center gap-[0.42rem]">
              {a.state === 'running' ? (
                <LoaderCircle className="h-[0.76rem] w-[0.76rem] shrink-0 animate-spin text-brand-2" />
              ) : a.state === 'failed' ? (
                <CircleAlert className="h-[0.76rem] w-[0.76rem] shrink-0 text-red" />
              ) : (
                <Check className="h-[0.76rem] w-[0.76rem] shrink-0 text-green" />
              )}
              <ActionIcon action={a.action} />
              <span className="shrink-0 font-medium text-ink">{activityVerb(a.action, a.state === 'running')}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-[0.7rem] text-ink-2" title={a.target}>
                {a.target}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

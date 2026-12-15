// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentTool, ServiceItem } from '@servix/types';
import { LogoMark } from '@servix/ui';
import { Bot, Database, HardDrive, Monitor, Workflow } from 'lucide-react';
import { BrandIcon } from '@/components/brand/brand-icon';
import { StatusText, type NodeState } from './status-text';
import { TopologyLinks } from './topology-links';
import { LAYOUT, pct } from './topology-layout';
import { TopologyNode } from './topology-node';
import { t } from '@/lib/i18n';

/** Whose mark an AI agent is shown with. */
const BRAND: Record<string, string> = {
  'claude-code': 'anthropic',
  codex: 'openai',
  'antigravity-cli': 'google',
  'gemini-cli': 'google',
  'copilot-cli': 'github',
  opencode: 'opencode',
  'cursor-cli': 'cursor',
  'qwen-code': 'qwen',
  'kimi-cli': 'kimi',
  'mistral-vibe': 'mistral',
  goose: 'square',
};
const SLOTS = 3;

/** The architecture diagram; node states come from the service registry and the AI agents on the server. */
export function TopologyDiagram({
  services,
  agents,
  selectedKey,
  onSelect,
}: {
  services: ServiceItem[];
  /** Left out for whoever may not see them: the box then shows the first three without a state. */
  agents?: AiAgentTool[];
  selectedKey?: string;
  onSelect: (key: string) => void;
}) {
  const svc = (key: string) => services.find((s) => s.key === key);
  const state = (key: string): NodeState => svc(key)?.status ?? 'unknown';
  const node = (key: string) => ({ selected: selectedKey === key, onSelect: svc(key) ? () => onSelect(key) : undefined });

  // Signed in first, then installed, then the rest.
  const rank = (a: AiAgentTool) => (a.signedIn ? 0 : a.installed ? 1 : 2);
  const sorted = [...(agents ?? [])].sort((a, b) => rank(a) - rank(b));
  const shown = sorted.slice(0, SLOTS);
  const others = sorted.slice(SLOTS).filter((a) => a.installed).length;
  const agentState = (a: AiAgentTool): NodeState => (a.signedIn ? 'online' : a.installed ? 'warning' : 'unknown');
  // A server of its own (Orca) answers nothing in AI Chat.
  const answering = sorted.some((a) => a.signedIn && !a.server);

  const right = [
    { key: 'worker', name: 'Worker', sub: t('Background Jobs'), icon: <Workflow className="h-[1.7rem] w-[1.7rem] text-brand-2" /> },
    { key: 'host-agent', name: 'Host Agent', sub: t('Server Management'), icon: <HardDrive className="h-[1.7rem] w-[1.7rem] text-green" /> },
  ];

  return (
    <div className="relative h-full w-full">
      <TopologyLinks />

      <div style={pct(LAYOUT.providers)} className="absolute rounded-[0.5rem] border border-line-strong bg-[#051428]/80">
        <p className="px-[0.6rem] pt-[0.5rem] text-[0.66rem] text-ink-2">{t('AI Agents')}</p>
      </div>
      {shown.map((a, i) => (
        <div key={a.key} style={pct(LAYOUT.provider(i))} className="absolute flex items-center gap-[0.6rem] rounded-[0.45rem] border border-line bg-[#071a33] px-[0.6rem]">
          <span className="flex h-[1.9rem] w-[1.9rem] items-center justify-center">{BRAND[a.key] ? <BrandIcon brand={BRAND[a.key]!} size="1.7rem" /> : <Bot className="h-[1.5rem] w-[1.5rem] text-brand-2" />}</span>
          <span className="min-w-0 flex-1 leading-[0.95rem]">
            <span className="block truncate text-[0.72rem] font-medium text-white">{a.name}</span>
            {a.installed ? <StatusText state={agentState(a)} /> : <span className="block text-[0.6rem] text-ink-2">{t('Not installed')}</span>}
          </span>
        </div>
      ))}
      <div style={pct(LAYOUT.provider(3))} className="absolute flex items-center gap-[0.6rem] rounded-[0.45rem] border border-line bg-[#071a33] px-[0.6rem]">
        <span className="flex h-[1.9rem] w-[1.9rem] items-center justify-center text-[1.1rem] font-bold tracking-[0.1em] text-white">•••</span>
        <span className="min-w-0 flex-1 leading-[0.95rem]">
          <span className="block truncate text-[0.66rem] font-medium text-white">{t('Other Agents')}</span>
          <span className="block text-[0.6rem] text-ink-2">{others ? t('{others} installed', { others }) : t('Install under AI Agents')}</span>
        </span>
      </div>

      <TopologyNode
        style={pct(LAYOUT.agentRuntime)}
        icon={<Bot className="h-[1.8rem] w-[1.8rem] text-white" />}
        name="AI Chat"
        state={answering ? 'online' : 'unknown'}
        sub={
          <span className="block leading-[0.8rem] whitespace-normal">
            {t('Server Assistant')}
            <br />
            {t('Guarded Commands')}
          </span>
        }
      />
      <TopologyNode style={pct(LAYOUT.frontend)} icon={<Monitor className="h-[1.7rem] w-[1.7rem] text-brand-2" />} name="Frontend (React)" state="online" sub={t('Web Dashboard')} compact />

      <button
        type="button"
        onClick={() => svc('control-plane-api') && onSelect('control-plane-api')}
        style={pct(LAYOUT.controlPlane)}
        aria-pressed={selectedKey === 'control-plane-api'}
        className={
          'absolute flex flex-col items-center justify-center rounded-[0.6rem] border-2 bg-[#071a36] text-center transition ' +
          (selectedKey === 'control-plane-api' ? 'border-brand-2 shadow-[0_0_1.6rem_rgba(79,191,253,0.6)]' : 'border-brand shadow-[0_0_1.2rem_rgba(47,132,252,0.45)]')
        }
      >
        <span className="flex items-center gap-[0.6rem]">
          <LogoMark className="h-[2.2rem] w-[2.2rem]" />
          <span className="text-left leading-[1.1rem]">
            <span className="block text-[0.95rem] font-bold text-white">{t('Servix')}</span>
            <span className="block text-[0.8rem] text-ink">{t('Control Plane')}</span>
          </span>
        </span>
        <span className="mt-[0.35rem] rounded-full bg-green/10 px-[0.5rem] py-[0.05rem]">
          <StatusText state={state('control-plane-api')} />
        </span>
        <span className="mt-[0.45rem] text-[0.64rem] leading-[0.95rem] text-ink">
          {t('API')} <span className="mx-[0.25rem] text-ink-2">|</span> {t('Auth')} <span className="mx-[0.25rem] text-ink-2">|</span> {t('Events')}
        </span>
      </button>

      <TopologyNode style={pct(LAYOUT.postgres)} icon={<Database className="h-[1.7rem] w-[1.7rem] text-brand-2" />} name="PostgreSQL" state={state('postgresql')} sub={t('Primary Database')} {...node('postgresql')} />
      <TopologyNode style={pct(LAYOUT.redis)} icon={<BrandIcon brand="redis" size="1.7rem" />} name="Redis" state={state('redis')} sub={t('Cache & Job Queue')} {...node('redis')} />

      {right.map((r, i) => (
        <TopologyNode key={r.key} style={pct(LAYOUT.right(i))} icon={r.icon} name={r.name} state={state(r.key)} sub={r.sub} {...node(r.key)} />
      ))}
    </div>
  );
}

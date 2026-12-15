// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DockerSummary } from '@servix/types';
import { Boxes, Container, HardDrive, Layers, Network, Settings, Timer } from 'lucide-react';
import { useState } from 'react';
import { BrandIcon } from '@/components/brand/brand-icon';
import { size } from '../docker-format';
import { EngineDialog } from './dialogs/engine-dialog';
import { t } from '@/lib/i18n';

function Tile({ icon: Icon, value, label, sub, tone, frame }: { icon: typeof Boxes; value: number | string; label: string; sub: string; tone: string; frame: string }) {
  return (
    <div className={`flex h-[5rem] w-[5.3rem] shrink-0 flex-col justify-center rounded-card border px-[0.6rem] ${frame}`}>
      <div className="flex items-center gap-[0.5rem]">
        <Icon className={`h-[1.2rem] w-[1.2rem] ${tone}`} />
        <span className="text-[1.15rem] font-bold text-white">{value}</span>
      </div>
      <p className="mt-[0.1rem] text-[0.64rem] text-ink">{label}</p>
      <p className={`text-[0.66rem] ${tone}`}>{sub}</p>
    </div>
  );
}

const uptime = (iso: string | null, now: number) => {
  if (!iso) return '—';
  const s = Math.max(0, now - Date.parse(iso)) / 1000;
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  return d ? `${d} days, ${h} hours` : `${h} hours, ${Math.floor((s % 3600) / 60)} minutes`;
};

/** Title, five resource tiles and the engine card. */
export function DockerHeader({ summary, now }: { summary?: DockerSummary; now: number }) {
  const [engine, setEngine] = useState(false);
  const s = summary;
  return (
    <div className="flex items-center gap-[0.7rem]">
      <BrandIcon brand="docker" size="3.4rem" />
      <div className="mr-auto ml-[0.4rem]">
        <h1 className="text-[1.95rem] leading-[2.2rem] font-bold text-white">{t('Docker')}</h1>
        <p className="text-[0.84rem] text-ink-2">{t('Manage containers, images, networks, volumes and deploy full-stack applications.')}</p>
      </div>
      {s && (
        <>
          <Tile icon={Layers} value={s.containers.total} label={t('Containers')} sub={t('{running} running', { running: s.containers.running })} tone="text-brand-2" frame="border-brand/30 bg-[#081d3a]" />
          <Tile icon={Boxes} value={s.images.count} label={t('Images')} sub={size(s.images.size)} tone="text-purple" frame="border-line bg-panel" />
          <Tile icon={HardDrive} value={s.volumes.count} label={t('Volumes')} sub={size(s.volumes.size)} tone="text-green" frame="border-green/25 bg-[#062226]" />
          <Tile icon={Network} value={s.networks.count} label={t('Networks')} sub={t('{connected} connected', { connected: s.networks.connected })} tone="text-amber" frame="border-amber/30 bg-[#1f1a10]" />
          <Tile icon={Container} value={s.stacks.count} label={t('Stacks')} sub={t('{running} running', { running: s.stacks.running })} tone="text-red" frame="border-red/30 bg-[#1d0f1d]" />
          <div className="ml-[0.4rem] flex h-[5rem] shrink-0 items-center gap-[0.8rem] rounded-card border border-line bg-panel px-[0.8rem] whitespace-nowrap">
            <div className="grid grid-cols-[1.2rem_auto_auto] items-center gap-x-[0.5rem] gap-y-[0.3rem] text-[0.72rem]">
              <BrandIcon brand="docker" size="1rem" />
              <span className="leading-[0.95rem] text-ink">
                {t('Docker Engine')}
                <span className="block text-ink-2">v{s.engine.version}</span>
              </span>
              <span className={`flex items-center gap-[0.3rem] self-start ${s.engine.running ? 'text-green' : 'text-red'}`}>
                <span className={`h-[0.5rem] w-[0.5rem] rounded-full ${s.engine.running ? 'bg-green' : 'bg-red'}`} /> {s.engine.running ? t('Running') : t('Stopped')}
              </span>
              <Timer className="h-[1rem] w-[1rem] text-ink-2" />
              <span className="lg:col-span-2 leading-[0.95rem] text-ink">
                {t('Uptime')}
                <span className="block text-ink-2">{uptime(s.engine.startedAt, now)}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setEngine(true)}
              className="flex h-[2.5rem] items-center gap-[0.5rem] rounded-[0.4rem] bg-brand-deep px-[1rem] text-[0.86rem] font-medium text-white shadow-[0_0_1rem_rgba(30,107,255,0.35)] hover:bg-brand"
            >
              <Settings className="h-[1rem] w-[1rem]" /> {t('Settings')}
            </button>
          </div>
        </>
      )}
      {engine && s && <EngineDialog summary={s} onClose={() => setEngine(false)} />}
    </div>
  );
}

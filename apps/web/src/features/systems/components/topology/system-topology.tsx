// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentTool, ServiceItem } from '@servix/types';
import { Expand, Minimize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { TopologyDiagram } from './topology-diagram';
import { t, tk } from '@/lib/i18n';

const LEGEND: [string, string][] = [
  [tk('Online'), 'bg-green'],
  [tk('Warning'), 'bg-amber'],
  [tk('Offline'), 'bg-red'],
];

/** "System Topology" header + diagram; full-diagram dialog and browser fullscreen. */
export function SystemTopology(props: {
  services: ServiceItem[];
  agents?: AiAgentTool[];
  selectedKey?: string;
  onSelect: (key: string) => void;
}) {
  const [full, setFull] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === ref.current);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    else void ref.current?.requestFullscreen?.()?.catch(() => undefined);
  };

  return (
    // The diagram keeps its desktop width on a phone and is moved sideways with a finger.
    <div className="shrink-0 max-lg:overflow-x-auto">
      <div ref={ref} className="relative h-[19.35rem] shrink-0 bg-panel max-lg:w-[46rem] max-lg:max-w-none">
      {/* Diagram box = mockup coordinates, starting 12 px below the card edge; the header sits over its empty top-left. */}
      <div className="absolute inset-x-0 top-[0.75rem] h-[19.5rem]">
        <TopologyDiagram {...props} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start px-[1rem] pt-[0.55rem]">
        <div>
          <h2 className="text-[1.05rem] font-semibold text-white">{t('System Topology')}</h2>
          <p className="text-[0.74rem] text-ink-2">{t('Live infrastructure and service overview')}</p>
        </div>
        <ul className="mt-[0.35rem] ml-[7.7rem] flex gap-[1.3rem] text-[0.68rem] text-ink-2">
          {LEGEND.map(([label, dot]) => (
            <li key={label} className="flex items-center gap-[0.4rem]">
              <span className={`h-[0.5rem] w-[0.5rem] rounded-full ${dot}`} /> {t(label)}
            </li>
          ))}
        </ul>
        <div className="pointer-events-auto ml-auto flex gap-[0.6rem]">
          <button type="button" onClick={() => setFull(true)} className="h-[1.85rem] rounded-[0.35rem] border border-line-strong bg-panel-3/60 px-[0.95rem] text-[0.75rem] text-ink hover:border-brand/60">
            {t('View Full Diagram')}
          </button>
          <button
            type="button"
            aria-label={t('Fullscreen')}
            aria-pressed={fullscreen}
            title={fullscreen ? t('Close') : t('Fullscreen')}
            onClick={toggleFullscreen}
            className="flex h-[1.85rem] w-[1.85rem] items-center justify-center rounded-[0.35rem] border border-line-strong bg-panel-3/60 text-ink hover:border-brand/60"
          >
            {fullscreen ? <Minimize2 className="h-[0.9rem] w-[0.9rem]" /> : <Expand className="h-[0.9rem] w-[0.9rem]" />}
          </button>
        </div>
      </div>
      {full && (
        <Dialog title={t('System Topology')} subtitle={t('Live infrastructure and service overview')} width="min(96vw, 90rem)" onClose={() => setFull(false)}>
          <div className="aspect-[992/330] w-full">
            <TopologyDiagram {...props} onSelect={(k) => { props.onSelect(k); setFull(false); }} />
          </div>
        </Dialog>
      )}
      </div>
    </div>
  );
}

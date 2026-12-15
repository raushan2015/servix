// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmSummary } from '@servix/types';
import { Box, Boxes, Layers, Package } from 'lucide-react';
import { pct, size } from '../vm-format';
import { t } from '@/lib/i18n';

/** Blue monitor with "VM" on it (page mark). */
function VmMark() {
  return (
    <svg viewBox="0 0 64 60" width="3.4rem" height="3.2rem" aria-hidden>
      <rect
        x="3"
        y="3"
        width="58"
        height="40"
        rx="4"
        fill="#0d4fb8"
        stroke="#2f9bff"
        strokeWidth="3"
      />
      <text
        x="32"
        y="30"
        textAnchor="middle"
        fontFamily="'Space Grotesk', sans-serif"
        fontSize="17"
        fontWeight="600"
        fill="#cfe6ff"
      >
        {t('VM')}
      </text>
      <path d="M26 44h12l2 9H24z" fill="#2f9bff" />
      <rect x="18" y="52" width="28" height="4" rx="2" fill="#2f9bff" />
    </svg>
  );
}

function Tile({
  icon: Icon,
  value,
  label,
  sub,
  tone,
  frame,
}: {
  icon: typeof Box;
  value: number;
  label: string;
  sub: string;
  tone: string;
  frame: string;
}) {
  return (
    <div
      className={`flex h-[4.9rem] w-[5.55rem] shrink-0 flex-col justify-center rounded-card border px-[0.6rem] whitespace-nowrap ${frame}`}
    >
      <div className="flex items-center gap-[0.6rem]">
        <Icon className={`h-[1.35rem] w-[1.35rem] ${tone}`} />
        <span className="text-[1.15rem] font-bold text-white">{value}</span>
      </div>
      <p className="mt-[0.1rem] pl-[1.9rem] text-[0.64rem] leading-[0.9rem] text-ink">{label}</p>
      <p className={`pl-[1.9rem] text-[0.66rem] leading-[0.9rem] ${tone}`}>{sub}</p>
    </div>
  );
}

function Usage({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex-1 px-[0.8rem] first:pl-[0.8rem] [&:not(:first-child)]:border-l [&:not(:first-child)]:border-line">
      <p className="text-[0.7rem] text-ink">{label}</p>
      <p className="text-[1.05rem] font-semibold text-white">{value}%</p>
      <span className="mt-[0.2rem] block h-[0.45rem] rounded-full bg-[#1d2f4a]">
        <span
          className="block h-full rounded-full"
          style={{ width: `${value}%`, background: color }}
        />
      </span>
    </div>
  );
}

/** Title, VM count tiles and host CPU / memory / storage usage. */
export function VmsHeader({ summary: s }: { summary?: VmSummary }) {
  const share = (n: number) => `${s && s.total ? Math.round((n / s.total) * 100) : 0}%`;
  return (
    <div className="flex items-center gap-[0.7rem]">
      <VmMark />
      <div className="mr-auto ml-[0.3rem] min-w-0">
        <h1 className="text-[1.95rem] leading-[2.2rem] font-bold text-white">{t('Virtual Machines')}</h1>
        <p className="text-[0.76rem] lg:whitespace-nowrap text-ink-2">
          {t('Create, manage, and monitor virtual machines for development, testing, and production.')}
        </p>
      </div>
      {s && (
        <>
          <Tile
            icon={Layers}
            value={s.total}
            label={t('Total VMs')}
            sub={t('{running} running', { running: s.running })}
            tone="text-brand-2"
            frame="border-brand/30 bg-[#081d3a]"
          />
          <Tile
            icon={Boxes}
            value={s.running}
            label={t('Running')}
            sub={share(s.running)}
            tone="text-green"
            frame="border-green/25 bg-[#062226]"
          />
          <Tile
            icon={Package}
            value={s.stopped}
            label={t('Stopped')}
            sub={share(s.stopped)}
            tone="text-amber"
            frame="border-amber/30 bg-[#1f1a10]"
          />
          <Tile
            icon={Box}
            value={s.paused}
            label={t('Paused')}
            sub={share(s.paused)}
            tone="text-purple"
            frame="border-purple/30 bg-[#171336]"
          />
          <div
            className="ml-[0.2rem] flex h-[4.9rem] w-[23.5rem] max-lg:max-w-full shrink-0 items-center rounded-card border border-line bg-panel py-[0.6rem]"
            title={t('Storage {v1} / {v2}', { v1: size(s.host.storageUsed), v2: size(s.host.storageTotal) })}
          >
            <Usage label={t('CPU Usage')} value={Math.round(s.host.cpuPct)} color="#1e8bff" />
            <Usage
              label={t('Memory Usage')}
              value={pct(s.host.memUsed, s.host.memTotal)}
              color="#22c55e"
            />
            <Usage
              label={t('Storage Usage')}
              value={pct(s.host.storageUsed, s.host.storageTotal)}
              color="#f59e0b"
            />
          </div>
        </>
      )}
    </div>
  );
}

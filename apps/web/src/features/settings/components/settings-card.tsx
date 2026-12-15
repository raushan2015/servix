// Author: RAUSHAN KUMAR CHAUDHARY
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { BrandIcon } from '@/components/brand/brand-icon';
import type { SettingsCard as Card } from '../settings-registry';

export function SettingsCard({ card }: { card: Card }) {
  const Icon = card.icon;
  return (
    <Link
      href={card.href}
      className="group flex h-[5.3rem] items-center gap-[0.75rem] rounded-card border border-line bg-panel pr-[0.55rem] pl-[0.75rem] transition hover:border-brand/60 hover:bg-[#0a2142]"
    >
      <span className={`flex h-[2.8rem] w-[2.8rem] shrink-0 items-center justify-center rounded-[0.5rem] ${card.tile} text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]`}>
        <Icon className="h-[1.5rem] w-[1.5rem]" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.82rem] font-medium text-white">{card.title}</span>
        <span className="mt-[0.15rem] line-clamp-2 text-[0.68rem] leading-[1.02rem] text-ink-2">{card.description}</span>
      </span>
      <ChevronRight className="h-[1rem] w-[1rem] shrink-0 text-ink-2 transition group-hover:translate-x-[2px] group-hover:text-white" />
    </Link>
  );
}

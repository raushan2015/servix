// Author: RAUSHAN KUMAR CHAUDHARY
import type { LucideProps } from 'lucide-react';
import type { ComponentType } from 'react';

const SIZES = { sm: ['h-[2.1rem] w-[2.1rem] rounded-[0.4rem]', 'h-[1.2rem] w-[1.2rem]'], md: ['h-[2.6rem] w-[2.6rem] rounded-[0.5rem]', 'h-[1.5rem] w-[1.5rem]'], lg: ['h-[3rem] w-[3rem] rounded-[0.55rem]', 'h-[1.8rem] w-[1.8rem]'] } as const;

/** Glowing blue icon on a navy square — the icon style of the Settings mockups. */
export function IconTile({ icon: Icon, size = 'md', tone = 'blue', filled = false }: { icon: ComponentType<LucideProps>; size?: keyof typeof SIZES; tone?: 'blue' | 'green' | 'amber' | 'red' | 'purple'; filled?: boolean }) {
  const [box, glyph] = SIZES[size];
  const color = { blue: 'text-[#2b8dff] bg-[#0a2553]', green: 'text-green bg-[#0b3a2a]', amber: 'text-amber bg-[#3d2a0c]', red: 'text-red bg-[#3d1020]', purple: 'text-purple bg-[#2a1553]' }[tone];
  return (
    <span className={`flex shrink-0 items-center justify-center ${box} ${color} shadow-[inset_0_0_0.8rem_rgba(43,141,255,0.15)]`}>
      <Icon className={`${glyph} drop-shadow-[0_0_0.45rem_currentColor]`} strokeWidth={2} fill={filled ? 'currentColor' : 'none'} fillOpacity={filled ? 0.25 : 0} />
    </span>
  );
}

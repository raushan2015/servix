// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

/** Content card inside a settings section. */
export function SectionCard({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-card border border-line bg-panel px-[1.2rem] pt-[1rem] pb-[1.1rem] ${className ?? ''}`}>
      <header className="mb-[0.9rem] flex items-center justify-between">
        <h2 className="text-[1rem] font-semibold text-white">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

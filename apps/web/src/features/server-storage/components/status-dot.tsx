// Author: RAUSHAN KUMAR CHAUDHARY
/** Coloured dot + label (Mounted, Good, Not Mounted…). */
export function StatusDot({ tone, children }: { tone: 'green' | 'red' | 'amber' | 'gray'; children: React.ReactNode }) {
  const c = { green: 'bg-green text-green', red: 'bg-red text-red', amber: 'bg-amber text-amber', gray: 'bg-subtle text-ink-2' }[tone];
  const [bg, text] = c.split(' ');
  return (
    <span className={`flex items-center gap-[0.45rem] whitespace-nowrap ${text}`}>
      <span className={`h-[0.62rem] w-[0.62rem] shrink-0 rounded-full ${bg}`} />
      {children}
    </span>
  );
}

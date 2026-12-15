// Author: RAUSHAN KUMAR CHAUDHARY
import { Bot } from 'lucide-react';
import { BrandIcon } from '@/components/brand/brand-icon';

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

const MONOGRAM: Record<string, { bg: string; label: string }> = {
  pi: { bg: '#0d3a8a', label: 'π' },
  amp: { bg: '#e11d48', label: 'A' },
  'kiro-cli': { bg: '#7c3aed', label: 'K' },
  droid: { bg: '#ea580c', label: 'D' },
  auggie: { bg: '#4f46e5', label: 'Au' },
  aider: { bg: '#16a34a', label: '>_' },
  crush: { bg: '#db2777', label: 'Cr' },
};

/** Orca's own mark, as its program carries it (resources/logo.svg, MIT): 318.6 × 202.7 after the shift it is drawn with. */
const ORCA =
  'm 177.81311,248.33334 c 23.82304,-41.29793 40.54045,-66.84626 49.51207,-75.66667 6.81685,-6.70196 10.07373,-8.7374 20.07265,-12.54475 34.57822,-13.16655 61.04674,-26.78733 72.37222,-37.24295 9.62924,-8.88966 9.34286,-9.01142 -23.43671,-9.964 -35.71756,-1.03796 -43.72989,0.42119 -62.17546,11.323 -16.72118,9.88265 -34.20103,30.11225 -42.74704,49.47157 -2.57353,5.82985 -14.81294,44.3056 -27.96399,87.90747 -2.86036,9.48343 -3.02466,11.71633 -0.86213,11.71633 0.44382,0 7.29659,-11.25 15.22839,-25 z m -65.14644,-8.32267 C 120,239.3326 130.5,237.50979 136,235.95998 c 5.5,-1.5498 12.25,-3.13783 15,-3.52895 2.75,-0.39111 5,-0.95485 5,-1.25275 0,-0.29789 2.15135,-7.58487 4.78078,-16.19328 8.49209,-27.80201 12.21334,-40.41629 21.13747,-71.65166 4.81891,-16.86667 11.23502,-39.185 14.25802,-49.596301 5.12803,-17.66103 5.74763,-23.07037 2.64253,-23.07037 -1.84887,0 -4.07048,6.908293 -16.72243,52.000001 -21.78975,77.65896 -20.80806,74.74393 -26.84794,79.72251 -7.5925,6.25838 -25.03916,14.82524 -36.10856,17.73044 -17.0947,4.48656 -33.410599,3.86724 -53.116765,-2.01622 -18.569242,-5.54403 -23.142662,-5.80284 -33.639754,-1.9037 -5.875424,2.18242 -9.864152,5.04363 -16.716684,11.99127 -4.95,5.0187 -9.0000001,10.02884 -9.0000001,11.13364 0,1.75174 5.9276921,2.00299 46.3333351,1.96383 25.483334,-0.0247 52.333338,-0.59969 59.666668,-1.27777 z M 252.69513,104.63708 c 12.18267,-3.48651 15.77304,-7.895503 9.63821,-11.835773 -10.19296,-6.546726 -36.19849,-1.77301 -41.19436,7.561863 -1.2556,2.3461 -0.98698,3.2037 1.68353,5.375 2.69471,2.19098 4.59991,2.47691 12.53928,1.88189 5.14899,-0.3859 12.94899,-1.72824 17.33334,-2.98298 z';

export function AgentLogo({ tool, size = '2.2rem' }: { tool: string; size?: string }) {
  if (BRAND[tool]) return <BrandIcon brand={BRAND[tool]} size={size} />;
  if (tool === 'orca')
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <rect x="0.5" y="0.5" width="23" height="23" rx="5.2" fill="#151515" stroke="#3b3b3b" />
        <path fill="#ffffff" transform="translate(3 6.27) scale(0.0565) translate(-6.6667 -70.6667)" d={ORCA} />
      </svg>
    );
  // Hermes Agent's own icon (assets/icon-master-dark.svg of its repository, MIT), made small.
  if (tool === 'hermes') return <img src="/images/agents/hermes-agent.png" alt="" width={144} height={144} style={{ width: size, height: size }} />;
  const tile = MONOGRAM[tool];
  return (
    <span className="flex items-center justify-center rounded-[0.45rem] font-bold text-white" style={{ width: size, height: size, backgroundColor: tile?.bg ?? '#0d3a8a' }} aria-hidden="true">
      {tile ? (
        <span className={tool === 'pi' ? 'font-serif font-normal' : 'tracking-tight'} style={{ fontSize: `calc(${size} * ${tool === 'pi' ? 0.62 : 0.48})` }}>
          {tile.label}
        </span>
      ) : (
        <Bot style={{ width: `calc(${size} * 0.6)`, height: `calc(${size} * 0.6)` }} />
      )}
    </span>
  );
}

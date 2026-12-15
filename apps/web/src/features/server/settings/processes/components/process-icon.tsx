// Author: RAUSHAN KUMAR CHAUDHARY
import { Code2, Container, Cpu, Database, FolderSymlink, Globe, KeyRound, Settings, SquareTerminal, Timer } from 'lucide-react';

/** Docker's whale, for dockerd/containerd (as in the mockup). */
function Whale({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 44" className={className} aria-hidden>
      <g fill="#2496ed">
        {[
          [14, 14],
          [21, 14],
          [28, 14],
          [21, 7],
          [28, 7],
          [28, 0],
          [7, 14],
          [35, 14],
        ].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="6" height="6" rx="1" />
        ))}
        <path d="M2 22h50c2-4 6-6 10-5-1 3-3 5-6 6-3 11-14 19-29 19C12 42 3 34 2 22z" />
      </g>
      <circle cx="16" cy="29" r="1.6" fill="#0b1b33" />
    </svg>
  );
}

const MAP: [RegExp, typeof Cpu, string][] = [
  [/^(sshd|ssh-agent)$/, KeyRound, 'text-amber'],
  [/^(smbd|nmbd|samba)/, FolderSymlink, 'text-[#60a5fa]'],
  [/^(cron|crond|atd)$/, Timer, 'text-green'],
  [/^(postgres|mysqld|mariadbd|redis-server|mongod)$/, Database, 'text-[#60a5fa]'],
  [/^(nginx|apache2|httpd|caddy|traefik)$/, Globe, 'text-green'],
  [/^(node|python\d?|ruby|java|php|deno|bun)/, Code2, 'text-[#facc15]'],
  [/^(systemd|init)/, Settings, 'text-brand-2'],
  [/^(runc|containerd-shim)/, Container, 'text-[#2496ed]'],
];

/** Icon for a program in Process Details. */
export function ProcessIcon({ name, kernel, className = 'h-[3rem] w-[3.6rem]' }: { name: string; kernel: boolean; className?: string }) {
  if (/^(dockerd|containerd|docker)$/.test(name)) return <Whale className={className} />;
  if (kernel) return <Cpu className={`${className} text-brand-2`} />;
  const hit = MAP.find(([re]) => re.test(name));
  const Icon = hit?.[1] ?? SquareTerminal;
  return <Icon className={`${className} ${hit?.[2] ?? 'text-brand-2'}`} strokeWidth={1.5} />;
}

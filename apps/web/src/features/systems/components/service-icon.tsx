// Author: RAUSHAN KUMAR CHAUDHARY
import { LogoMark } from '@servix/ui';
import { Bot, Database, HardDrive, LockKeyhole, Server, ShieldCheck, Workflow } from 'lucide-react';
import { BrandIcon } from '@/components/brand/brand-icon';

/** Icon for a registry service (table rows, inspector, topology). */
export function ServiceIcon({ serviceKey, size = '1rem' }: { serviceKey: string; size?: string }) {
  const s = { width: size, height: size };
  switch (serviceKey) {
    case 'control-plane-api':
      return (
        <span style={s} className="inline-flex shrink-0">
          <LogoMark className="h-full w-full" glow={false} />
        </span>
      );
    case 'postgresql':
      return <Database style={s} className="text-brand-2" />;
    case 'redis':
      return <BrandIcon brand="redis" size={size} />;
    case 'host-agent':
      return <HardDrive style={s} className="text-green" />;
    case 'agent-runtime':
      return <Bot style={s} className="text-ink" />;
    case 'authentication':
      return <LockKeyhole style={s} className="text-brand-2" />;
    case 'audit-service':
      return <ShieldCheck style={s} className="text-brand-2" />;
    case 'worker':
      return <Workflow style={s} className="text-brand-2" />;
    default:
      return <Server style={s} className="text-ink-2" />;
  }
}

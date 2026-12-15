// Author: RAUSHAN KUMAR CHAUDHARY
import type { ActorType } from '@servix/types';
import { Cog } from 'lucide-react';
import { Avatar } from '@/components/shell/avatar';

/** Who did it, in an activity list: initials for people, a gear for the system. `size` in rem. */
export function ActorAvatar({ type, name, size }: { type: ActorType; name: string; size: number }) {
  const box = { width: `${size}rem`, height: `${size}rem` };
  if (type === 'system')
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-full border border-line-strong bg-panel-3 text-ink-2" style={box} aria-hidden="true">
        <Cog className="h-[60%] w-[60%]" />
      </span>
    );
  return (
    <span className="inline-flex shrink-0" style={{ ...box, fontSize: `${size * 0.4}rem` }}>
      <Avatar user={{ name, email: '', image: null, title: null, role: '' }} className="!h-full !w-full !border" />
    </span>
  );
}

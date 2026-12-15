// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetInterface } from '@servix/types';
import { Cable, EthernetPort, Network, Wifi } from 'lucide-react';

/** Device picture for the interface kind. */
export function KindIcon({ i }: { i: NetInterface }) {
  const Icon = i.kind === 'wifi' ? Wifi : i.kind === 'ethernet' ? EthernetPort : i.kind === 'vlan' || i.kind === 'bridge' || i.kind === 'bond' ? Network : Cable;
  return (
    <span className="flex h-[3.3rem] w-[3.3rem] shrink-0 items-center justify-center rounded-[0.45rem] border border-line-strong bg-gradient-to-b from-[#e8eef7] to-[#b9c6d8] text-[#1a2b45]">
      <Icon className="h-[1.9rem] w-[1.9rem]" strokeWidth={1.8} />
    </span>
  );
}

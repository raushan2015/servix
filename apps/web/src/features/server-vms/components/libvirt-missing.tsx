// Author: RAUSHAN KUMAR CHAUDHARY
import { Cpu } from 'lucide-react';
import { t, tk } from '@/lib/i18n';

const STEPS: [string, string][] = [
  [
    tk('Ubuntu / Debian'),
    tk('sudo apt install qemu-kvm libvirt-daemon-system && sudo systemctl enable --now libvirtd'),
  ],
  [
    tk('Fedora / RHEL / Rocky'),
    tk('sudo dnf install @virtualization && sudo systemctl enable --now libvirtd'),
  ],
  [tk('Unraid'), tk('Settings → VM Manager → Enable VMs: Yes')],
  [tk('Proxmox'), tk('Proxmox runs its own VM stack (qm) — libvirt is not used there')],
];

/** Shown instead of the VM list when the host has no libvirt. */
export function LibvirtMissing({ reason, kvm }: { reason: string | null; kvm: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[0.8rem] border-t border-line px-[2rem] text-center">
      <Cpu className="h-[2.2rem] w-[2.2rem] text-brand-2" />
      <div>
        <p className="text-[1rem] font-semibold text-white">
          {t('Virtualization isn’t set up on this server')}
        </p>
        <p className="mt-[0.2rem] text-[0.8rem] text-ink-2">
          {(reason ?? 'libvirt is not running').replace(/\.?$/, '.')}{' '}
          {kvm
            ? t('The CPU supports hardware virtualization (KVM is available).')
            : t('KVM (/dev/kvm) was not found — enable VT-x / AMD-V in the BIOS.')}
        </p>
      </div>
      <ul className="w-full max-w-[40rem] space-y-[0.35rem] text-left">
        {STEPS.map(([os, cmd]) => (
          <li
            key={os}
            className="rounded-[0.4rem] border border-line bg-panel-2/60 px-[0.7rem] py-[0.4rem]"
          >
            <span className="block text-[0.7rem] text-ink-2">{t(os)}</span>
            <code className="font-mono text-[0.72rem] text-ink">{t(cmd)}</code>
          </li>
        ))}
      </ul>
      <p className="text-[0.74rem] text-ink-2">
        {t('This page picks it up automatically once libvirtd is running.')}
      </p>
    </div>
  );
}

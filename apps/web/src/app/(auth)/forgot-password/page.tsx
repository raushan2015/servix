// Author: RAUSHAN KUMAR CHAUDHARY
import { Logo } from '@servix/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { t } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Reset password' };

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0b1420] p-[1.5rem]">
      <div className="w-full max-w-[30rem] rounded-[0.75rem] border border-[#1e2a3a] bg-[#0a131c] p-[3rem] text-center">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <h1 className="mt-[2.5rem] text-[1.6rem] font-semibold text-white">{t('Reset your password')}</h1>
        <p className="mt-[0.8rem] text-[0.95rem] text-ink-2">
          {t('Passwords are reset on the server itself. Ask its administrator, or sign in to the server and run:')}
        </p>
        <p className="mt-[1rem] rounded-[0.4rem] bg-black/40 px-[1rem] py-[0.7rem] font-mono text-[0.85rem] text-ink">sudo servix reset-password you@example.com</p>
        <Link href="/login" className="mt-[2rem] inline-block text-link hover:underline">
          {t('Back to sign in')}
        </Link>
      </div>
    </div>
  );
}

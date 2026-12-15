// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { registerSchema } from '@servix/validation';
import { ArrowRight, CircleCheck, Gift, Lock, Mail, User, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, api } from '@/lib/api';
import { passwordRules } from '../password-rules';
import { CardHeader } from './register/card-header';
import { FieldRow } from './register/field-row';
import { inputCls } from './register/input-class';
import { PasswordInput } from './register/password-input';
import { PasswordRule } from './register/password-rule';
import { t as tr } from '@/lib/i18n';

type Field = string;

export function RegisterForm() {
  const [admin, setAdmin] = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [show, setShow] = useState({ password: false, confirm: false });
  const [invalid, setInvalid] = useState<Set<Field>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const rules = passwordRules(admin.password, admin.email, admin.fullName);
  const score = Object.values(rules).filter(Boolean).length;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parsed = registerSchema.safeParse({ company: { timezone }, admin });
    const bad = new Set<Field>(parsed.success ? [] : parsed.error.issues.map((i) => i.path.join('.')));
    if (!rules.notGuessable && admin.password) bad.add('admin.password');
    setInvalid(bad);
    if (!parsed.success || bad.size) {
      setError(parsed.success ? tr('Choose a password that is harder to guess.') : (parsed.error.issues[0]?.message ?? tr('Check the highlighted fields.')));
      return;
    }
    setPending(true);
    try {
      await api('/onboarding/register', { method: 'POST', body: JSON.stringify(parsed.data) });
      window.location.replace('/server');
    } catch (err) {
      setPending(false);
      setError(err instanceof ApiError ? err.message : tr('Something went wrong. Please try again.'));
    }
  }

  const isBad = (f: Field) => invalid.has(f);

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="flex min-h-0 flex-col gap-[0.8rem]" suppressHydrationWarning>
      {/* Banner */}
      <div className="flex h-[8.45rem] shrink-0 items-center rounded-[0.5rem] border border-[#3a7bff]/40 bg-gradient-to-r from-[#2068fb] to-[#1e56d4] pr-[2.3rem] pl-[2.1rem] shadow-[0_0_2rem_rgba(32,104,251,0.25)]">
        <Gift className="h-[3.4rem] w-[3.4rem] shrink-0 text-white" strokeWidth={1.3} />
        <div className="ml-[1.5rem] flex-1">
          <p className="text-[1.45rem] font-semibold text-white">{tr('Free & Open Source Server Panel')}</p>
          <p className="mt-[0.3rem] text-[0.9rem] text-white/90">{tr('All features included under the AGPL-3.0-only license. No license key required.')}</p>
        </div>
        <span className="mx-[2.2rem] h-[5.6rem] w-px bg-white/25" />
        <ul className="space-y-[0.28rem] text-[0.8rem] text-white">
          {['Full platform access', 'Manage your whole server', 'Docker, VMs, files, storage', 'Servix included'].map((t) => (
            <li key={t} className="flex items-center gap-[0.6rem]">
              <CircleCheck className="h-[1rem] w-[1rem] fill-white text-[#2068fb]" strokeWidth={2.4} />
              {t}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex min-h-0 items-start justify-center">
        {/* Administrator */}
        <section className="flex w-full max-w-[32rem] flex-col rounded-[0.6rem] bg-[#eaeef4] px-[1.5rem] pt-[1.6rem] pb-[1.6rem] text-[#111c2d]">
          <CardHeader icon={UserRound} title={tr('Administrator Details')} sub={tr('This will be your main account.')} />
          <div className="mt-[1.1rem] space-y-[0.9rem]">
            <FieldRow icon={User} label={tr('Full Name')} required compact>
              <input
                className={inputCls(isBad('admin.fullName'), true)}
                placeholder={tr('e.g. Tenzin Sherpa')}
                autoComplete="name"
                value={admin.fullName}
                onChange={(e) => setAdmin((was) => ({ ...was, fullName: e.target.value }))}
              />
            </FieldRow>
            <FieldRow icon={Mail} label={tr('Email Address')} required compact>
              <input
                type="email"
                className={inputCls(isBad('admin.email'), true)}
                placeholder={tr('you@example.com')}
                autoComplete="email"
                value={admin.email}
                onChange={(e) => setAdmin((was) => ({ ...was, email: e.target.value }))}
              />
            </FieldRow>
            <FieldRow icon={Lock} label={tr('Password')} required compact>
              <PasswordInput
                value={admin.password}
                visible={show.password}
                bad={isBad('admin.password')}
                placeholder={tr('Create a strong password')}
                autoComplete="new-password"
                onToggle={() => setShow((was) => ({ ...was, password: !was.password }))}
                onChange={(v) => setAdmin((was) => ({ ...was, password: v }))}
              />
              <div className="mt-[0.55rem] h-[0.2rem] rounded-full bg-[#d5dbe5]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${(score / 3) * 100}%`, background: ['#f0435a', '#f9b250', '#22c55e'][Math.max(score - 1, 0)] }}
                />
              </div>
              <ul className="mt-[0.55rem] space-y-[0.1rem] text-[0.72rem] text-[#3d4859]">
                <PasswordRule ok={rules.length}>{tr('At least 8 characters')}</PasswordRule>
                <PasswordRule ok={rules.mix}>{tr('Include letters, numbers and a symbol')}</PasswordRule>
                <PasswordRule ok={rules.notGuessable}>{tr('Not easy to guess')}</PasswordRule>
              </ul>
            </FieldRow>
            <FieldRow icon={Lock} label={tr('Confirm Password')} required compact>
              <PasswordInput
                value={admin.confirmPassword}
                visible={show.confirm}
                bad={isBad('admin.confirmPassword')}
                placeholder={tr('Confirm your password')}
                autoComplete="new-password"
                onToggle={() => setShow((was) => ({ ...was, confirm: !was.confirm }))}
                onChange={(v) => setAdmin((was) => ({ ...was, confirmPassword: v }))}
              />
            </FieldRow>
          </div>

          <p role="alert" className="mt-[1rem] h-[1.1rem] text-[0.75rem] text-[#d9304a]">
            {error}
          </p>
          <button
            type="submit"
            disabled={pending}
            className="mt-[0.25rem] flex h-[2.75rem] items-center justify-center gap-[0.6rem] rounded-[0.35rem] bg-gradient-to-r from-[#1f6bff] to-[#3a8cff] text-[1rem] font-medium text-white shadow-[0_0.3rem_1rem_rgba(31,107,255,0.35)] hover:brightness-110 disabled:opacity-70"
          >
            {pending ? tr('Creating account…') : tr('Create Account')} <ArrowRight className="h-[1.1rem] w-[1.1rem]" />
          </button>
          <p className="mt-[1.3rem] text-center text-[0.85rem] leading-[1.2rem] text-[#3d4859]">
            {tr('Free and open-source software (AGPL-3.0-only).')}
            <br />
            {tr('All features are unlocked from day one.')}
          </p>
        </section>
      </div>
    </form>
  );
}

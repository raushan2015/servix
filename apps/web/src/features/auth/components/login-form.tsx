// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Logo } from '@servix/ui';
import { ArrowRight, Check, Eye, EyeOff, Fingerprint, Lock, Mail } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { loginSchema } from '@servix/validation';
import { authClient } from '@/lib/auth-client';
import { TwoFactorStep } from './two-factor-step';
import { t } from '@/lib/i18n';
import { usePlainHttp } from '@/lib/use-plain-http';

export function LoginForm() {
  const params = useSearchParams();
  const plainHttp = usePlainHttp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [secondStep, setSecondStep] = useState(false);

  const next = params.get('next');
  const destination = next?.startsWith('/') && !next.startsWith('//') ? next : '/server';

  const done = () => {
    window.location.replace(destination);
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password, rememberMe });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? t('Check your details'));
      return;
    }
    setPending(true);
    try {
      const { data, error: err } = await authClient.signIn.email(parsed.data);
      if (!err && data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
        setPending(false);
        setSecondStep(true);
        return;
      }
      if (err) {
        setPending(false);
        setError(
          err.status === 429
            ? t('Too many attempts. Try again in a minute.')
            : t('Invalid email or password.'),
        );
        return;
      }
      done();
    } catch {
      setPending(false);
      setError(t('Something went wrong. Please try again.'));
    }
  }

  // Browsers that support it offer saved passkeys right in the email field (conditional UI).
  useEffect(() => {
    let active = true;
    void (async () => {
      if (
        typeof PublicKeyCredential === 'undefined' ||
        !(await PublicKeyCredential.isConditionalMediationAvailable?.())
      )
        return;
      const r = await authClient.signIn.passkey({ autoFill: true });
      if (active && r && !r.error) done();
    })();
    return () => {
      active = false;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- start once when the page opens
  }, []);

  async function withPasskey() {
    setError(null);
    if (typeof window !== 'undefined' && !window.isSecureContext)
      return setError(t('Passkeys need HTTPS — open Servix over a secure connection.'));
    const r = await authClient.signIn.passkey();
    if (r?.error)
      return setError(
        /cancel|NotAllowed|abort/i.test(r.error.message ?? '')
          ? t('Passkey sign-in was cancelled.')
          : t('No passkey for this site on this device — sign in with your password, then add one in Profile › Security.'),
      );
    done();
  }

  const input =
    'h-[3.45rem] w-full rounded-[0.5rem] border border-[#2a3646] bg-[#0b1522] pr-[3rem] pl-[3.4rem] text-[1.05rem] text-ink outline-none placeholder:text-[#8390a3] focus:border-brand';

  return (
    <div className="mx-auto w-full max-w-[32.1rem] rounded-[0.75rem] border border-[#1e2a3a] bg-[#0a131c]/90 px-[1.5rem] pt-[3.5rem] pb-[3.2rem] lg:mx-0 lg:h-[51.25rem] lg:max-w-none lg:px-[3.2rem]">
      <div className="flex justify-center">
        <Logo size="lg" />
      </div>

      <h1 className="mt-[3.75rem] text-[1.9rem] font-semibold text-white">{t('Welcome Back')}</h1>
      <p className="mt-[0.3rem] text-[1.03rem] leading-[1.55rem] text-[#aab6c6]">
        {t('Sign in to Servix to manage your server.')}
      </p>
      {plainHttp === 'public' && (
        <p role="alert" className="mt-[0.8rem] rounded-[0.4rem] border border-amber/40 bg-amber/10 px-[0.8rem] py-[0.5rem] text-[0.8rem] leading-[1.2rem] text-amber">
          {t('This page is not encrypted: your password travels over the internet in clear text. Turn HTTPS on first — on the server: sudo servix https <domain>')}
        </p>
      )}

      {secondStep ? (
        <TwoFactorStep
          onDone={done}
          onCancel={() => (setSecondStep(false), setPassword(''))}
        />
      ) : (
        <form method="post" onSubmit={onSubmit} noValidate className="mt-[2.3rem]" suppressHydrationWarning>
          <div className="relative">
            <Mail
              className="absolute top-1/2 left-[1.15rem] h-[1.3rem] w-[1.3rem] -translate-y-1/2 text-[#aab6c6]"
              strokeWidth={1.6}
            />
            <input
              type="email"
              name="email"
              // oxlint-disable-next-line jsx-a11y/autocomplete-valid -- "webauthn" is the WebAuthn autofill token (passkeys in the email field)
            autoComplete="username webauthn"
              placeholder={t('Email address')}
              aria-label={t('Email address')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={input}
              suppressHydrationWarning
            />
          </div>
          <div className="relative mt-[1.3rem]">
            <Lock
              className="absolute top-1/2 left-[1.15rem] h-[1.3rem] w-[1.3rem] -translate-y-1/2 text-[#aab6c6]"
              strokeWidth={1.6}
            />
            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              placeholder={t('Password')}
              aria-label={t('Password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={input}
              suppressHydrationWarning
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? t('Hide password') : t('Show password')}
              className="absolute top-1/2 right-[1.1rem] -translate-y-1/2 text-ink-2 hover:text-white"
            >
              {showPassword ? (
                <Eye className="h-[1.25rem] w-[1.25rem]" />
              ) : (
                <EyeOff className="h-[1.25rem] w-[1.25rem]" />
              )}
            </button>
          </div>

          <div className="mt-[1.6rem] flex items-center justify-between">
            <label className="flex cursor-pointer items-center gap-[0.8rem] text-[1rem] text-ink">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="peer sr-only"
              />
              <span className="flex h-[1.4rem] w-[1.4rem] items-center justify-center rounded-[0.3rem] border border-[#3b82f6] bg-transparent peer-checked:bg-[#2e7cf6] peer-focus-visible:outline-2 peer-focus-visible:outline-brand">
                {rememberMe && <Check className="h-[1rem] w-[1rem] text-white" strokeWidth={3} />}
              </span>
              {t('Remember me')}
            </label>
            <Link href="/forgot-password" className="text-[1rem] text-link hover:underline">
              {t('Forgot password?')}
            </Link>
          </div>

          <p role="alert" className="h-[2rem] pt-[0.45rem] text-[0.85rem] text-red">
            {error}
          </p>

          <button
            type="submit"
            disabled={pending}
            className="bg-brand-gradient flex h-[3.56rem] w-full items-center justify-center gap-[0.6rem] rounded-[0.5rem] text-[1.15rem] font-medium text-white shadow-[0_0_1.5rem_rgba(47,132,252,0.3)] transition hover:brightness-110 disabled:opacity-70"
          >
            {pending ? t('Signing in…') : t('Sign In')} <ArrowRight className="h-[1.25rem] w-[1.25rem]" />
          </button>
        </form>
      )}

      {!secondStep && (
        <>
          <button
            type="button"
            onClick={() => void withPasskey()}
            className="mt-[1.65rem] flex h-[3.25rem] w-full items-center justify-center gap-[0.55rem] rounded-[0.45rem] border border-[#2a3646] bg-[#111a23] text-[1rem] text-ink transition hover:border-[#4a5a70]"
          >
            <Fingerprint className="h-[1.3rem] w-[1.3rem] text-brand-2" /> {t('Sign in with a passkey')}
          </button>
        </>
      )}
    </div>
  );
}

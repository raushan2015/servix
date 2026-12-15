// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronDown } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

const control =
  'w-full rounded-[0.4rem] border bg-field px-[0.75rem] text-[0.85rem] text-ink outline-none placeholder:text-muted focus:border-brand';

export function Field({ label, error, hint, children, required }: { label: string; error?: string; hint?: string; children: ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-[0.35rem] block text-[0.8rem] text-ink-2">
        {label}
        {required && <span className="ml-[0.2rem] text-red">*</span>}
      </span>
      {children}
      {error ? <span className="mt-[0.3rem] block text-[0.72rem] text-red">{error}</span> : hint ? <span className="mt-[0.3rem] block text-[0.72rem] text-muted">{hint}</span> : null}
    </label>
  );
}

export function TextInput({ invalid, className, ...props }: ComponentProps<'input'> & { invalid?: boolean }) {
  return <input {...props} className={`${control} h-[2.35rem] ${invalid ? 'border-red' : 'border-line-strong'} ${className ?? ''}`} />;
}

export function TextArea({ invalid, className, ...props }: ComponentProps<'textarea'> & { invalid?: boolean }) {
  return <textarea {...props} className={`${control} min-h-[5rem] py-[0.55rem] ${invalid ? 'border-red' : 'border-line-strong'} ${className ?? ''}`} />;
}

export function SelectInput({ invalid, className, children, ...props }: ComponentProps<'select'> & { invalid?: boolean }) {
  return (
    <span className="relative block">
      <select {...props} className={`${control} h-[2.35rem] appearance-none pr-[2rem] ${invalid ? 'border-red' : 'border-line-strong'} ${className ?? ''}`}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-[0.65rem] h-[0.9rem] w-[0.9rem] -translate-y-1/2 text-ink-2" />
    </span>
  );
}

/** Maps API problem+json field errors (or Zod flatten output) to first message per field. */
export function firstErrors(fieldErrors?: Record<string, string[] | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(fieldErrors ?? {}).flatMap(([k, v]) => (v?.[0] ? [[k, v[0]]] : [])));
}

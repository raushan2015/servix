// Author: RAUSHAN KUMAR CHAUDHARY
export const panel = 'min-w-0 space-y-4 rounded-[1.15rem] border border-line-strong/70 bg-panel-2 p-5 sm:p-6';
export const heading = 'text-xl leading-tight font-bold text-ink';
export const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line-strong bg-field px-4 py-2 text-center font-semibold text-ink transition hover:border-brand disabled:opacity-50';
export const primary = button + ' bg-brand-deep! text-white hover:brightness-110';
export const choice = (active: boolean) => button + (active ? ' border-brand! bg-nav-pill! text-brand-2!' : '');

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * One error/notice line for the open My Server page. The state is shared, so
 * an action hook deep inside a card reports in the same place as the page:
 * the page's FeedbackBar when it has one, otherwise the FeedbackToast.
 */
interface State {
  error?: string;
  notice?: string;
  /** FeedbackBars on screen; the toast stays out of the way while there is one. */
  bars: number;
}

let state: State = { bars: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const snapshot = () => state;

const setError = (error?: string) => set({ error, notice: undefined });
const setNotice = (notice?: string) => set({ notice, error: undefined });
const dismiss = () => set({ error: undefined, notice: undefined });

/** For FeedbackBar / FeedbackToast only. */
export const feedbackStore = { subscribe, snapshot, addBar: () => set({ bars: state.bars + 1 }), removeBar: () => set({ bars: Math.max(0, state.bars - 1) }), dismiss };

/** Error/notice state for a Settings page, and `run` to await an action and report how it went. */
export function useFeedback() {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  const run = useCallback(<T>(p: Promise<T>, done?: string | ((r: T) => string)): Promise<T | undefined> => {
    set({ error: undefined });
    return p.then(
      (r) => {
        if (done) setNotice(typeof done === 'function' ? done(r) : done);
        return r;
      },
      (e: unknown) => {
        if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
        return undefined;
      },
    );
  }, []);
  return { error: s.error, notice: s.notice, setError, setNotice, run, dismiss };
}

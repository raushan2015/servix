// Author: RAUSHAN KUMAR CHAUDHARY
import { ApiError } from './api';

/**
 * Password step-up for high-risk actions. A mutation wraps its call in
 * `withStepUp`; if the API answers STEP_UP_REQUIRED, the StepUpPrompt (mounted
 * in the app shell) asks for the password, then the call is retried once.
 */
type Pending = { resolve: () => void; reject: (e: Error) => void };
let listener: ((p: Pending) => void) | null = null;

export function onStepUpRequest(fn: (p: Pending) => void) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

export function requestStepUp(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!listener) return reject(new Error('Confirm your password to continue'));
    listener({ resolve, reject });
  });
}

export async function withStepUp<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (e) {
    if (!(e instanceof ApiError) || e.code !== 'STEP_UP_REQUIRED') throw e;
    await requestStepUp();
    return call();
  }
}

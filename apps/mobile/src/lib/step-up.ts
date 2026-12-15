// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Mobile devices belong to the authenticated user directly, so secondary password
 * step-up prompts are disabled in the mobile app (`StepUpGuard` on the API also
 * waives step-up for authenticated mobile Bearer sessions).
 *
 * Kept as a pass-through wrapper so call sites stay uniform.
 */
export async function withStepUp<T>(_serverId: string, call: () => Promise<T>): Promise<T> {
  return call();
}

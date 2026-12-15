// Author: RAUSHAN KUMAR CHAUDHARY
import { StepUpService } from '../../../core/auth/step-up.js';
import { currentContext } from '../../../core/context/request-context.js';
import { problem } from '../../../core/errors/problem.js';

/** Files that usually hold secrets: reading them needs a recent password step-up. */
const SENSITIVE = [/(^|\/)\.env(\.[\w-]+)?$/, /\.(pem|key|p12|pfx|kdbx|keystore|jks)$/i, /(^|\/)id_(rsa|ed25519|ecdsa|dsa)$/, /(^|\/)(secrets?|credentials?)(\.[\w]+)?$/i, /(^|\/)\.htpasswd$/, /(^|\/)\.pgpass$/, /(^|\/)\.netrc$/];

export const isSensitive = (path: string) => SENSITIVE.some((re) => re.test(path));

export async function assertMayRead(stepUp: StepUpService, path: string): Promise<void> {
  if (!isSensitive(path)) return;
  if (!(await stepUp.until(currentContext().sessionId))) throw problem(403, 'STEP_UP_REQUIRED', 'This file may contain secrets — confirm your password to open it');
}

export const q = (path: string) => encodeURIComponent(path);

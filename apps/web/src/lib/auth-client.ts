// Author: RAUSHAN KUMAR CHAUDHARY
import { passkeyClient } from '@better-auth/passkey/client';
import { twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

/**
 * Same-origin: /api/auth/* is rewritten to the API by next.config.ts.
 * The two-factor redirect is handled by the Login form itself (second step).
 */
export const authClient = createAuthClient({ plugins: [twoFactorClient(), passkeyClient()] });

// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * GET /api/v1/panel, without signing in: what a phone app asks an address before it signs in there. An address
 * that does not answer this is no Servix panel, or one older than the apps.
 */
export interface PanelInfo {
  product: 'servix';
  /** The running release, e.g. v1.0.330 ("dev" for a development build). */
  version: string;
  /** No account yet: the first one is made in the browser (Create Account), not in an app. */
  firstRun: boolean;
  /** Sign-in with a password always works; these SSO providers when set up on this panel. */
  sso: { google: boolean; microsoft: boolean; github: boolean };
}

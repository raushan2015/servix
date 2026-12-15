// Author: RAUSHAN KUMAR CHAUDHARY
/** Where WebSockets to the API go: this origin, or the API's own port when developing on localhost (the dev proxy carries no upgrades) — the port the development stack publishes it on (DEV_API_PORT), never another install's on the same machine. */
export function wsOrigin(): string {
  if (process.env.NODE_ENV === 'development' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) return `ws://${location.hostname}:${process.env.NEXT_PUBLIC_DEV_API_PORT || '3221'}`;
  return location.origin.replace(/^http/, 'ws');
}

// Author: RAUSHAN KUMAR CHAUDHARY
/** "Chrome on Windows" from a User-Agent string (Sessions tab). */
export function deviceLabel(ua: string | null | undefined): { browser: string; os: string; mobile: boolean } {
  const s = ua ?? '';
  const browser =
    /Edg\//.test(s) ? 'Edge'
    : /OPR\//.test(s) ? 'Opera'
    : /Firefox\//.test(s) ? 'Firefox'
    : /HeadlessChrome/.test(s) ? 'Headless Chrome'
    : /Chrome\//.test(s) ? 'Chrome'
    : /Safari\//.test(s) ? 'Safari'
    : /curl|node|undici/i.test(s) ? 'API client'
    : 'Browser';
  const os =
    /iPhone|iPad/.test(s) ? 'iOS'
    : /Android/.test(s) ? 'Android'
    : /Windows/.test(s) ? 'Windows'
    : /Mac OS X/.test(s) ? 'macOS'
    : /Linux/.test(s) ? 'Linux'
    : 'Unknown OS';
  return { browser, os, mobile: /Mobile|iPhone|Android/.test(s) };
}

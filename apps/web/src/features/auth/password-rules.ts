// Author: RAUSHAN KUMAR CHAUDHARY
/** Password rules shown under the Register password field. */
const COMMON_PASSWORDS = ['password', '12345678', 'qwerty', 'letmein', 'welcome', 'admin', 'iloveyou', 'techshan', 'servix'];

export function passwordRules(pw: string, email: string, name: string) {
  const lower = pw.toLowerCase();
  const personal = [email.split('@')[0], ...name.toLowerCase().split(/\s+/)].filter((s): s is string => !!s && s.length >= 3);
  return {
    length: pw.length >= 8,
    mix: /[A-Za-z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw),
    notGuessable:
      pw.length >= 8 &&
      !COMMON_PASSWORDS.some((c) => lower.includes(c)) &&
      !personal.some((p) => lower.includes(p.toLowerCase())) &&
      !/(.)\1{3,}/.test(pw),
  };
}

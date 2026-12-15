// Author: RAUSHAN KUMAR CHAUDHARY
export interface CsvUser {
  name: string;
  fullName: string;
  groups: string[];
}

/** "name,full name,group1 group2" lines → rows. Pure. */
export function parseCsv(text: string): { rows: CsvUser[]; bad: number[] } {
  const rows: CsvUser[] = [];
  const bad: number[] = [];
  text.split('\n').forEach((line, i) => {
    const l = line.trim();
    if (!l || l.startsWith('#') || /^username\s*,/i.test(l)) return;
    const [name = '', fullName = '', groups = ''] = l.split(',').map((x) => x.trim());
    if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(name) || fullName.includes(':')) bad.push(i + 1);
    else rows.push({ name, fullName, groups: groups.split(/[\s;]+/).filter(Boolean) });
  });
  return { rows, bad };
}

/** The user list as CSV (Export User List). */
export function usersCsv(users: { name: string; fullName: string; uid: number; primaryGroup: string | null; groups: string[]; home: string; shell: string; system: boolean; locked: boolean; sudo: boolean; lastLogin: string | null }[]): string {
  const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const head = 'username,full name,uid,primary group,groups,home,shell,type,status,sudo,last login';
  return `${[head, ...users.map((u) => [u.name, u.fullName, String(u.uid), u.primaryGroup ?? '', u.groups.join(' '), u.home, u.shell, u.system ? 'system' : 'regular', u.locked ? 'disabled' : 'active', u.sudo ? 'yes' : 'no', u.lastLogin ?? ''].map(q).join(','))].join('\n')}\n`;
}

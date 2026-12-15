// Author: RAUSHAN KUMAR CHAUDHARY
import type { Fail2banOverview, FirewallStatus, LoginPolicy, MacStatus, OpenPort, SecurityCheck, SshConfig } from '@servix/types';

/** The Security Audit list, from what the other panels already read. Pure (tested). */
export function securityChecks(i: { firewall: FirewallStatus; fail2ban: Fail2banOverview; mac: MacStatus; ssh: SshConfig | null; policy: LoginPolicy; ports: OpenPort[]; updates: number | null }): SecurityCheck[] {
  const { firewall: fw, fail2ban: f2b, mac, ssh, policy: p, ports, updates } = i;
  const fwName = fw.backend === 'ufw' ? 'Firewall (UFW)' : fw.backend === 'firewalld' ? 'Firewall (firewalld)' : 'Firewall';
  const sshJail = f2b.jails.some((j) => j.name === 'sshd' || j.name === 'ssh');
  const pub = ports.filter((x) => x.public);
  const strongPw = (p.minLength ?? 0) >= 10 && p.complexity && p.qualityEnforced;
  return [
    { id: 'firewall', label: fwName, status: fw.active && fw.manageable ? 'good' : fw.active ? 'warn' : 'bad', value: fw.active ? 'Active' : fw.installed ? 'Inactive' : 'Not installed', detail: fw.active ? `${fw.rules.length} rules, incoming ${fw.defaultIncoming ?? '?'} by default` : 'Nothing filters incoming connections' },
    { id: 'fail2ban', label: 'Fail2ban', status: f2b.running && sshJail ? 'good' : f2b.installed ? 'warn' : 'warn', value: f2b.running ? 'Active' : f2b.installed ? 'Stopped' : 'Not installed', detail: f2b.running ? `${f2b.jails.length} jail${f2b.jails.length === 1 ? '' : 's'}${sshJail ? '' : ' (no SSH jail)'}` : 'Brute-force logins are not blocked' },
    { id: 'mac', label: mac.kind === 'selinux' ? 'SELinux' : 'AppArmor', status: mac.kind === 'selinux' ? (mac.mode === 'enforcing' ? 'good' : 'warn') : mac.enabled && mac.profiles.some((x) => x.mode === 'enforce') ? 'good' : 'warn', value: mac.kind === 'selinux' ? (mac.mode ?? 'Disabled').replace(/^./, (c) => c.toUpperCase()) : mac.enabled ? (mac.profiles.some((x) => x.mode === 'enforce') ? 'Enforcing' : 'Complain') : 'Not available', detail: mac.kind ? `${mac.profiles.length || ''} ${mac.kind === 'apparmor' ? 'profiles' : `policy ${mac.policy ?? ''}`}`.trim() : 'The kernel has no AppArmor or SELinux' },
    { id: 'ssh', label: 'SSH Configuration', status: !ssh ? 'warn' : ssh.permitEmptyPasswords ? 'bad' : ssh.passwordAuthentication && ssh.permitRootLogin === 'yes' ? 'bad' : ssh.passwordAuthentication ? 'warn' : 'good', value: !ssh ? 'Not installed' : ssh.permitEmptyPasswords ? 'Empty passwords' : ssh.passwordAuthentication ? 'Password login' : 'Secure', detail: ssh ? `Port ${ssh.ports.join(', ')}, max ${ssh.maxAuthTries} tries${ssh.passwordAuthentication ? ', passwords allowed' : ', keys only'}` : 'No SSH server' },
    { id: 'root', label: 'Root Login', status: !ssh || ssh.permitRootLogin === 'no' ? 'good' : ssh.permitRootLogin === 'yes' ? 'bad' : 'good', value: !ssh ? 'No SSH' : ssh.permitRootLogin === 'no' ? 'Disabled' : ssh.permitRootLogin === 'yes' ? 'Allowed' : 'Keys only', detail: 'Direct root logins over SSH' },
    { id: 'password', label: 'Password Policy', status: strongPw ? 'good' : (p.minLength ?? 0) >= 8 ? 'warn' : 'warn', value: strongPw ? 'Strong' : (p.minLength ?? 0) >= 8 ? 'Basic' : 'Weak', detail: `${p.minLength ? `At least ${p.minLength} characters` : 'No length rule'}${p.complexity ? ', mixed characters' : ''}${p.qualityEnforced ? '' : ' (not enforced by PAM)'}` },
    { id: 'ports', label: 'Open Ports', status: !pub.length || fw.active ? 'good' : 'warn', value: `${pub.length} open`, detail: pub.slice(0, 8).map((x) => `${x.port}/${x.protocol}${x.process ? ` ${x.process}` : ''}`).join(', ') || 'Nothing listens on the network' },
    { id: 'updates', label: 'Security Updates', status: updates == null ? 'warn' : updates === 0 ? 'good' : 'bad', value: updates == null ? 'Unknown' : updates === 0 ? 'Up to date' : `${updates} pending`, detail: updates ? 'Security fixes are waiting to be installed' : updates === 0 ? 'No security fixes pending' : 'This package manager does not flag security updates' },
  ];
}

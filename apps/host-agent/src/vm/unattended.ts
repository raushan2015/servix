// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Installing a system by itself: what each installer is started with and the answers it is handed, so that a
 * new VM comes up installed — root's password set, SSH on — without anyone walking through the installer.
 *
 * Every recipe here was run to its end on a VM (2026-10-13). An installer reads its answers from one of two
 * places, neither of which needs a network: a file placed behind its initrd (Debian, Fedora and the Enterprise
 * Linux family, openSUSE), or a small second disk (Ubuntu: cloud-init's "CIDATA"; Alpine: an overlay).
 */

/** The installer families that have a recipe. */
export type UnattendedKind = 'debian' | 'ubuntu' | 'fedora' | 'el' | 'suse' | 'alpine';

/** What the recipe is told about the VM and may ask of the ISO. */
export interface UnattendedContext {
  /** The VM's name as a host name (letters, digits, -). */
  hostname: string;
  /** root's password as a SHA-512 crypt hash ($6$…): the password itself is in no file. */
  hash: string;
  /** The ISO's volume label. */
  label: string;
  /** Whether the ISO has this file or folder. */
  exists: (path: string) => Promise<boolean>;
}

export interface UnattendedPlan {
  /** Kernel and initrd of the installer inside the ISO, and what the kernel is started with; null = the VM starts from the ISO itself. */
  boot: { kernel: string; initrd: string; cmdline: string } | null;
  /** Files placed in the installer's own file system (behind its initrd). */
  initrdFiles: Record<string, string>;
  /** A small second disk (FAT) with this label and these files; null = none. */
  seed: { label: string; files: Record<string, string> } | null;
}

/** Template → the recipe that installs it. A template that is not here is installed by hand, as before. */
export const UNATTENDED: Record<string, UnattendedKind> = {
  'ubuntu-26.04': 'ubuntu',
  'ubuntu-24.04': 'ubuntu',
  'ubuntu-22.04': 'ubuntu',
  'debian-13': 'debian',
  'debian-12': 'debian',
  'fedora-server': 'fedora',
  // Rocky 10 and AlmaLinux 9 and 10 share Rocky 9's recipe but were not run to their end, and Arch's live system did not
  // start a script handed to it this way: they are installed by hand until a recipe of theirs has been run to its end.
  'rocky-9': 'el',
  'opensuse-leap-15.6': 'suse',
  alpine: 'alpine',
};

/** Who signs in to a system installed this way, with the password given when the VM was created. */
export const unattendedUsers = (template: string): string[] => (UNATTENDED[template] === 'ubuntu' ? ['root', 'ubuntu'] : ['root']);

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** root may sign in over SSH with the password: that is how the person reaches a VM that has no desktop. */
const ROOT_SSH = 'mkdir -p /etc/ssh/sshd_config.d && echo "PermitRootLogin yes" > /etc/ssh/sshd_config.d/10-root.conf';

function debian(c: UnattendedContext): UnattendedPlan {
  const preseed = `d-i debian-installer/locale string en_US.UTF-8
d-i keyboard-configuration/xkb-keymap select us
d-i netcfg/choose_interface select auto
d-i netcfg/get_hostname string ${c.hostname}
d-i netcfg/get_domain string
d-i netcfg/hostname string ${c.hostname}
d-i mirror/country string manual
d-i mirror/http/hostname string deb.debian.org
d-i mirror/http/directory string /debian
d-i mirror/http/proxy string
d-i passwd/root-login boolean true
d-i passwd/make-user boolean false
d-i passwd/root-password-crypted password ${c.hash}
d-i clock-setup/utc boolean true
d-i time/zone string UTC
d-i clock-setup/ntp boolean true
d-i partman-auto/disk string /dev/vda
d-i partman-auto/method string regular
d-i partman-auto/choose_recipe select atomic
d-i partman-partitioning/confirm_write_new_label boolean true
d-i partman/choose_partition select finish
d-i partman/confirm boolean true
d-i partman/confirm_nooverwrite boolean true
d-i apt-setup/cdrom/set-first boolean false
tasksel tasksel/first multiselect standard, ssh-server
d-i pkgsel/include string qemu-guest-agent curl sudo
d-i pkgsel/upgrade select full-upgrade
popularity-contest popularity-contest/participate boolean false
d-i grub-installer/only_debian boolean true
d-i grub-installer/bootdev string /dev/vda
d-i preseed/late_command string in-target sh -c '${ROOT_SSH}'
d-i finish-install/reboot_in_progress note
d-i debian-installer/exit/poweroff boolean true
`;
  return {
    boot: { kernel: '/install.amd/vmlinuz', initrd: '/install.amd/initrd.gz', cmdline: `auto=true priority=critical hostname=${c.hostname} domain= interface=auto ---` },
    initrdFiles: { 'preseed.cfg': preseed },
    seed: null,
  };
}

function ubuntu(c: UnattendedContext): UnattendedPlan {
  // Ubuntu's installer wants a person's account beside root: "ubuntu", with the same password.
  const userData = `#cloud-config
autoinstall:
  version: 1
  locale: en_US.UTF-8
  keyboard:
    layout: us
  identity:
    hostname: ${c.hostname}
    username: ubuntu
    password: '${c.hash}'
  ssh:
    install-server: true
    allow-pw: true
  storage:
    layout:
      name: direct
      match:
        size: largest
  packages:
    - qemu-guest-agent
  late-commands:
    - [curtin, in-target, --, usermod, -p, '${c.hash}', root]
    - [sh, -c, 'mkdir -p /target/etc/ssh/sshd_config.d && echo "PermitRootLogin yes" > /target/etc/ssh/sshd_config.d/10-root.conf']
  shutdown: poweroff
`;
  return {
    boot: { kernel: '/casper/vmlinuz', initrd: '/casper/initrd', cmdline: 'autoinstall ---' },
    initrdFiles: {},
    seed: { label: 'CIDATA', files: { 'user-data': userData, 'meta-data': `instance-id: ${c.hostname}\n`, 'vendor-data': '' } },
  };
}

/** Fedora's network installer and the Enterprise Linux ISOs (Rocky, AlmaLinux) share Anaconda and its kickstart. */
async function anaconda(c: UnattendedContext, kind: 'fedora' | 'el', template: string): Promise<UnattendedPlan> {
  let source: string;
  if (kind === 'fedora') {
    // The release is the end of the ISO's label ("Fedora-S-dvd-x86_64-44").
    const release = /-(\d+)$/.exec(c.label)?.[1] ?? '$releasever';
    source = `url --mirrorlist="https://mirrors.fedoraproject.org/mirrorlist?repo=fedora-${release}&arch=x86_64"\nrepo --name=updates --mirrorlist="https://mirrors.fedoraproject.org/mirrorlist?repo=updates-released-f${release}&arch=x86_64"`;
  } else if (await c.exists('/BaseOS')) {
    // The "minimal" and "dvd" ISOs carry the packages themselves.
    source = 'cdrom';
  } else {
    // The "boot" ISO carries the installer alone.
    const major = /(\d+)$/.exec(template)?.[1] ?? '9';
    const base = template.startsWith('almalinux') ? `https://repo.almalinux.org/almalinux/${major}` : `https://dl.rockylinux.org/pub/rocky/${major}`;
    source = `url --url="${base}/BaseOS/x86_64/os/"\nrepo --name=AppStream --baseurl="${base}/AppStream/x86_64/os/"`;
  }
  const ks = `text
lang en_US.UTF-8
keyboard us
timezone UTC --utc
network --bootproto=dhcp --device=link --activate --hostname=${c.hostname}
rootpw --iscrypted --allow-ssh ${c.hash}
${source}
zerombr
clearpart --all --initlabel
autopart
bootloader --location=mbr
firewall --enabled --ssh
selinux --enforcing
services --enabled=sshd
poweroff
%packages --ignoremissing
@core
qemu-guest-agent
curl
%end
`;
  return {
    boot: { kernel: '/images/pxeboot/vmlinuz', initrd: '/images/pxeboot/initrd.img', cmdline: `inst.stage2=hd:LABEL=${c.label} inst.ks=file:/ks.cfg` },
    initrdFiles: { 'ks.cfg': ks },
    seed: null,
  };
}

function suse(c: UnattendedContext): UnattendedPlan {
  const profile = `<?xml version="1.0"?>
<!DOCTYPE profile>
<profile xmlns="http://www.suse.com/1.0/yast2ns" xmlns:config="http://www.suse.com/1.0/configns">
  <general>
    <mode>
      <confirm config:type="boolean">false</confirm>
      <second_stage config:type="boolean">false</second_stage>
      <halt config:type="boolean">true</halt>
    </mode>
    <self_update config:type="boolean">false</self_update>
  </general>
  <partitioning config:type="list">
    <drive>
      <device>/dev/vda</device>
      <initialize config:type="boolean">true</initialize>
      <use>all</use>
    </drive>
  </partitioning>
  <software>
    <install_recommended config:type="boolean">false</install_recommended>
    <patterns config:type="list">
      <pattern>base</pattern>
      <pattern>minimal_base</pattern>
    </patterns>
    <packages config:type="list">
      <package>kernel-default</package>
      <package>grub2</package>
      <package>openssh</package>
      <package>qemu-guest-agent</package>
      <package>curl</package>
      <package>sudo</package>
      <package>wicked</package>
    </packages>
  </software>
  <users config:type="list">
    <user>
      <username>root</username>
      <user_password>${xml(c.hash)}</user_password>
      <encrypted config:type="boolean">true</encrypted>
    </user>
  </users>
  <networking>
    <keep_install_network config:type="boolean">true</keep_install_network>
    <dns>
      <hostname>${c.hostname}</hostname>
    </dns>
  </networking>
  <firewall>
    <enable_firewall config:type="boolean">false</enable_firewall>
  </firewall>
  <services-manager>
    <default_target>multi-user</default_target>
    <services>
      <enable config:type="list">
        <service>sshd</service>
        <service>qemu-guest-agent</service>
      </enable>
    </services>
  </services-manager>
  <timezone>
    <timezone>Etc/UTC</timezone>
    <hwclock>UTC</hwclock>
  </timezone>
  <scripts>
    <chroot-scripts config:type="list">
      <script>
        <chrooted config:type="boolean">true</chrooted>
        <filename>root-ssh.sh</filename>
        <interpreter>shell</interpreter>
        <source><![CDATA[${ROOT_SSH}]]></source>
      </script>
    </chroot-scripts>
  </scripts>
</profile>
`;
  return {
    // The network ISO carries the installer alone: the packages come from the distribution's own server.
    boot: {
      kernel: '/boot/x86_64/loader/linux',
      initrd: '/boot/x86_64/loader/initrd',
      cmdline: 'autoyast=file:///autoinst.xml install=http://download.opensuse.org/distribution/leap/15.6/repo/oss/ YAST_SKIP_XML_VALIDATION=1',
    },
    initrdFiles: { 'autoinst.xml': profile },
    seed: null,
  };
}

function alpine(c: UnattendedContext): UnattendedPlan {
  const answers = `KEYMAPOPTS="us us"
HOSTNAMEOPTS="-n ${c.hostname}"
INTERFACESOPTS="auto lo
iface lo inet loopback

auto eth0
iface eth0 inet dhcp
"
DNSOPTS=""
TIMEZONEOPTS="-z UTC"
PROXYOPTS="none"
APKREPOSOPTS="-1 -c"
USEROPTS="none"
SSHDOPTS="-c openssh"
NTPOPTS="-c chrony"
DISKOPTS="-m sys /dev/vda"
`;
  const install = `#!/bin/sh
# Servix: installs Alpine onto /dev/vda by itself, then switches the VM off.
exec > /dev/tty1 2>&1
set -ex
ifconfig eth0 up
udhcpc -i eth0 -q -t 30
yes | ERASE_DISKS=/dev/vda setup-alpine -e -f /etc/servix/answers
mount /dev/vda3 /mnt
sed -i 's|^root:[^:]*:|root:${c.hash}:|' /mnt/etc/shadow
echo "PermitRootLogin yes" >> /mnt/etc/ssh/sshd_config
mount -t proc none /mnt/proc
mount -o bind /dev /mnt/dev
cp /etc/resolv.conf /mnt/etc/resolv.conf
chroot /mnt apk add qemu-guest-agent acpid curl bash sudo
chroot /mnt rc-update add qemu-guest-agent default
chroot /mnt rc-update add acpid default
umount /mnt/proc /mnt/dev
umount /mnt
poweroff
`;
  return {
    // The live system starts from the ISO itself and runs what an overlay on any disk tells it to (the media layer packs it).
    boot: null,
    initrdFiles: {},
    seed: { label: 'APKOVL', files: { 'etc/servix/answers': answers, 'etc/local.d/servix-install.start': install } },
  };
}

/** The plan that installs this template by itself. */
export async function unattendedPlan(template: string, c: UnattendedContext): Promise<UnattendedPlan> {
  const kind = UNATTENDED[template];
  switch (kind) {
    case 'debian':
      return debian(c);
    case 'ubuntu':
      return ubuntu(c);
    case 'fedora':
    case 'el':
      return anaconda(c, kind, template);
    case 'suse':
      return suse(c);
    case 'alpine':
      return alpine(c);
    default:
      throw new Error(`${template} has no unattended install`);
  }
}

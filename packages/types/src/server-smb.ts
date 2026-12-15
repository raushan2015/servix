// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › SMB Shares: Samba on the host (smb.conf, pdbedit, smbstatus). */

export interface SmbService {
  installed: boolean;
  running: boolean;
  /** "4.19.5" */
  version: string | null;
  /** systemd unit (smbd / smb), when systemd manages Samba. */
  unit: string | null;
  uptimeSec: number | null;
  /** Package manager Install Samba would use (apt, dnf…); null = can't install from here. */
  packageManager: string | null;
  configPath: string;
}

export type SmbAccessLevel = 'full' | 'write' | 'read' | 'none';

/**
 * One grant on a share: everyone (guests, no password), every Samba user,
 * one user, or a group (@name in smb.conf).
 */
export interface SmbGrant {
  kind: 'everyone' | 'users' | 'user' | 'group';
  /** User or group name; '' for everyone / users. */
  name: string;
  level: SmbAccessLevel;
}

export interface SmbShareSettings {
  path: string;
  comment: string;
  enabled: boolean;
  browseable: boolean;
  guestOk: boolean;
  readOnly: boolean;
  /** Hide the share from users who can't open it (access based share enum). */
  hideUnreadable: boolean;
  recycleBin: boolean;
  /** Log file operations (create, modify, delete…) for Recent Activity. */
  audit: boolean;
  /** Other VFS modules, e.g. "fruit streams_xattr" for macOS. */
  customVfs: string;
  hostsAllow: string;
  hostsDeny: string;
  grants: SmbGrant[];
}

export interface SmbShare extends SmbShareSettings {
  name: string;
  /** Size of the shared folder (du, refreshed in the background); null until measured. */
  sizeBytes: number | null;
  connections: number;
  /** Created in Servix (vs. already in smb.conf). */
  managed: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  /** "Read/Write" / "Read Only" + who: "Everyone", "Family", "Admins", "Owner Only"… */
  accessLabel: string;
  whoLabel: string;
  /** The folder exists on the server. */
  pathExists: boolean;
}

export interface SmbSummary {
  service: SmbService;
  totalShares: number;
  activeShares: number;
  disabledShares: number;
  totalSizeBytes: number;
  /** Capacity of the filesystems the shares live on. */
  capacityBytes: number;
  connections: number;
  devices: number;
  /** Bytes/s sent to clients (reads) and received (writes), over the last few seconds. */
  readBps: number;
  writeBps: number;
}

export interface SmbConnection {
  /** smbd process serving the session (used to disconnect it). */
  pid: number;
  user: string;
  group: string;
  ip: string;
  machine: string;
  protocol: string | null;
  encrypted: boolean;
  signed: boolean;
  connectedAt: string | null;
  shares: string[];
  openFiles: number;
}

export interface SmbUser {
  name: string;
  fullName: string;
  uid: number | null;
  enabled: boolean;
  groups: string[];
  /** Shares this user can open, with the level. */
  access: { share: string; level: SmbAccessLevel }[];
}

export interface SmbGroup {
  name: string;
  gid: number | null;
  members: string[];
  /** Created in Servix. */
  managed: boolean;
}

export type SmbActivityAction = 'created' | 'modified' | 'deleted' | 'renamed' | 'permissions' | 'folder' | 'other';

export interface SmbActivity {
  at: string;
  user: string;
  ip: string;
  share: string;
  action: SmbActivityAction;
  /** "Created file", "Deleted folder"… */
  label: string;
  path: string;
}

export type SmbProtocol = 'NT1' | 'SMB2' | 'SMB2_02' | 'SMB2_10' | 'SMB3' | 'SMB3_00' | 'SMB3_02' | 'SMB3_11';

export interface SmbGlobalSettings {
  workgroup: string;
  serverString: string;
  netbiosName: string;
  /** Lowest protocol clients may use. */
  minProtocol: SmbProtocol;
  /** Server-wide encryption: default (client decides), desired, required, off. */
  encryption: 'default' | 'desired' | 'required' | 'off';
  /** Unknown users become guests (map to guest = bad user). */
  guestAccess: boolean;
  hostsAllow: string;
  hostsDeny: string;
  logLevel: number;
}

export interface SmbAccessSummary {
  level: SmbAccessLevel;
  users: number;
  groups: number;
}

export interface SmbStorage {
  share: string;
  path: string;
  usedBytes: number | null;
  /** The filesystem the share lives on. */
  totalBytes: number;
  freeBytes: number;
}

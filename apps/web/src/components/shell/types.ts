// Author: RAUSHAN KUMAR CHAUDHARY
export interface ShellUser {
  name: string;
  email: string;
  image: string | null;
  title: string | null;
  role: string;
}

export interface ShellData {
  user: ShellUser;
  /** The organization owns this server — shows the server menu. */
  serverAccess: boolean;
  /** The person may act on the server — shows the AI menu (the assistant works as root). */
  serverManage: boolean;
  /** The parts of My Server this person opens (docker, vms, files, storage, smb, settings): the menu shows these. */
  areas: readonly string[];
  /** The person may change the settings of the panel — shows Settings. */
  settingsAccess: boolean;
}

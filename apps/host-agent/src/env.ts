// Author: RAUSHAN KUMAR CHAUDHARY
import { existsSync } from 'node:fs';

/** Configuration (environment). The token is shared with the API only. */
export const env = {
  token: process.env.HOST_AGENT_TOKEN ?? '',
  socket: process.env.HOST_AGENT_SOCKET ?? '/run/servix/host-agent.sock',
  /** Numeric group that may open the socket (native installs: the API's service user); unset = everyone who reaches it. */
  socketGid: /^\d+$/.test(process.env.HOST_AGENT_SOCKET_GID ?? '') ? Number(process.env.HOST_AGENT_SOCKET_GID) : null,
  /** Host root filesystem, mounted read-only (compose: `/:/host:ro`). */
  hostRoot: process.env.HOST_ROOT ?? '/host',
  dockerSocket: process.env.DOCKER_SOCKET ?? '/var/run/docker.sock',
  stateDir: process.env.HOST_AGENT_STATE ?? '/var/lib/servix-host-agent',
  /** Where stacks deployed from Servix live (same path on the host and in the agent). */
  stacksDir: process.env.HOST_STACKS_DIR ?? '/mnt/user/appdata/servix-stacks',
  /**
   * File manager roots (host paths). Each is mounted read-write at /hostrw<root>
   * in the agent; everything outside them is unreachable from the web app.
   */
  fileRoots: (process.env.HOST_FILES_ROOTS ?? '/mnt,/home,/opt,/srv').split(',').map((r) => r.trim().replace(/\/+$/, '')).filter((r) => r.startsWith('/') && r.length > 1),
  /** Roots that are browsable but never written (e.g. /var/log). */
  readOnlyRoots: (process.env.HOST_FILES_READONLY ?? '/var/log').split(',').map((r) => r.trim().replace(/\/+$/, '')).filter((r) => r.startsWith('/') && r.length > 1),
  hostRw: process.env.HOST_RW_ROOT ?? '/hostrw',
  /** libvirt on the host, through the read-only host mount or native /run/libvirt/libvirt-sock when running directly on host. */
  libvirtUri:
    process.env.LIBVIRT_URI ??
    (!existsSync('/host/run/libvirt/libvirt-sock') && existsSync('/run/libvirt/libvirt-sock')
      ? 'qemu:///system'
      : 'qemu+unix:///system?socket=/host/run/libvirt/libvirt-sock'),
  sampleMs: Number(process.env.HOST_AGENT_SAMPLE_MS ?? 5000),
  version: process.env.APP_VERSION || '0.1.0',
};

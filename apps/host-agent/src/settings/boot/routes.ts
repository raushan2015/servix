// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { bad, str } from '../../http.js';
import { bootLog, installKernel, kernelConfig, moduleAction, reboot, regenerateInitramfs, removeKernel } from './actions.js';
import { bootloaderConfig, requireBootloader } from './bootloader.js';
import { bootEntryAction, bootOrder, setBootOrder } from './efi.js';
import { kernelInfo, loadedModules } from './info.js';
import { availableKernels, bootSummary } from './summary.js';

const ok = { ok: true } as const;

/** My Server › Settings › Boot & Kernel. */
export function bootRoutes(): Routes {
  return {
    'GET /v1/boot/summary': () => bootSummary(),
    'GET /v1/boot/kernel': () => kernelInfo(),
    'GET /v1/boot/bootloader': () => bootloaderConfig(),
    'GET /v1/boot/order': () => bootOrder(),
    'GET /v1/boot/modules': () => loadedModules(),
    'GET /v1/boot/logs': ({ url }) => bootLog(Number(url.searchParams.get('lines') ?? 400)),
    'GET /v1/boot/kernel-config': ({ url }) => kernelConfig(url.searchParams.get('version')),
    'GET /v1/boot/available': () => availableKernels(),

    'POST /v1/boot/bootloader': async ({ body }) => {
      const timeout = body.timeout;
      if (timeout != null && (typeof timeout !== 'number' || !Number.isInteger(timeout) || timeout < 0 || timeout > 600)) throw bad('INVALID_INPUT', 'timeout: 0–600 seconds');
      await (await requireBootloader()).save({ defaultId: typeof body.defaultId === 'string' ? body.defaultId : undefined, timeout: timeout as number | undefined });
      return bootloaderConfig();
    },
    'POST /v1/boot/bootloader/content': async ({ body }) => {
      await (await requireBootloader()).writeContent(str(body.content, 'content', 256 * 1024));
      return bootloaderConfig();
    },
    'POST /v1/boot/bootloader/reset': async () => {
      await (await requireBootloader()).reset();
      return bootloaderConfig();
    },
    'POST /v1/boot/bootloader/update': async () => ({ output: await (await requireBootloader()).update() }),
    'POST /v1/boot/params': async ({ body }) => {
      await (await requireBootloader()).setParams(typeof body.params === 'string' ? body.params : '', typeof body.kernel === 'string' && body.kernel ? body.kernel : null);
      return bootloaderConfig();
    },
    'POST /v1/boot/default': async ({ body }) => {
      await (await requireBootloader()).save({ defaultId: str(body.entryId, 'entryId', 1000) });
      return ok;
    },
    'POST /v1/boot/order': ({ body }) => setBootOrder(body.order),
    'POST /v1/boot/order/entry': ({ body }) => bootEntryAction(body.num, body.action),
    'POST /v1/boot/modules': ({ body }) => moduleAction(body.name, body.action),
    'POST /v1/boot/initramfs': () => regenerateInitramfs(),
    'POST /v1/boot/kernels/install': ({ body }) => installKernel(body.package),
    'POST /v1/boot/kernels/remove': ({ body }) => removeKernel(body.version),
    'POST /v1/boot/reboot': ({ body }) => reboot(body),
  };
}

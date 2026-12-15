// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { parseLspciGpus, parseNvidiaSmiCsv } from '../src/collectors/gpu.js';

describe('gpu collector parsers', () => {
  it('parses nvidia-smi CSV lines including unavailable metrics', () => {
    const out = [
      '0, NVIDIA GeForce RTX 4090, 42, 4096, 24564, 58',
      '1, NVIDIA T4, [N/A], 1024, 15360, [Not Supported]',
    ].join('\n');
    expect(parseNvidiaSmiCsv(out)).toEqual([
      {
        index: 0,
        vendor: 'NVIDIA',
        model: 'NVIDIA GeForce RTX 4090',
        utilizationPct: 42,
        memoryUsedBytes: 4096 * 1024 * 1024,
        memoryTotalBytes: 24564 * 1024 * 1024,
        temperatureC: 58,
      },
      {
        index: 1,
        vendor: 'NVIDIA',
        model: 'NVIDIA T4',
        utilizationPct: null,
        memoryUsedBytes: 1024 * 1024 * 1024,
        memoryTotalBytes: 15360 * 1024 * 1024,
        temperatureC: null,
      },
    ]);
  });

  it('parses lspci -mm display controllers without fabricating utilization', () => {
    const out = [
      '00:02.0 "VGA compatible controller" "Intel Corporation" "UHD Graphics 770" -r0c "ASUSTeK Computer Inc." "Device 8694"',
      '01:00.0 "Audio device" "NVIDIA Corporation" "Device 22bd" -ra1',
      '03:00.0 "3D controller" "Advanced Micro Devices, Inc. [AMD/ATI]" "Navi 31 [Radeon RX 7900 XT]"',
    ].join('\n');
    expect(parseLspciGpus(out)).toEqual([
      {
        index: 0,
        vendor: 'Intel',
        model: 'UHD Graphics 770',
        utilizationPct: null,
        memoryUsedBytes: null,
        memoryTotalBytes: null,
        temperatureC: null,
      },
      {
        index: 1,
        vendor: 'AMD',
        model: 'Navi 31 [Radeon RX 7900 XT]',
        utilizationPct: null,
        memoryUsedBytes: null,
        memoryTotalBytes: null,
        temperatureC: null,
      },
    ]);
  });
});

// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ResourceManagerPanel } from './resource-manager-panel';

const mockSave = jest.fn();
const mockPolicy = {
  revision: 5, enabled: false, reserveMiB: 2048, cpuThresholdPct: 80, backgroundCpuPct: 100,
  backgroundMemoryMiB: 2048, idleMinutes: 30, deferTagged: false, units: [], apps: [],
};
jest.mock('@/lib/i18n', () => ({ t: (s: string) => s, tk: (s: string) => s }));
jest.mock('./api/use-resource-manager', () => ({
  useResourceManager: () => ({ data: {
    policy: mockPolicy, pressure: 'busy', issues: [], events: [], apps: [],
    units: [{ name: 'servix-batch-build.service', available: true, limited: false }],
    processes: [{ pid: 234, name: 'compiler', cpuPct: 88, rss: 52428800 }],
  } }),
}));
jest.mock('./api/use-save-resource-policy', () => ({ useSaveResourcePolicy: () => ({ mutate: mockSave }) }));

it('shows top processes and only sends explicitly selected targets when saved', async () => {
  const view = await render(<ResourceManagerPanel serverId="local" editable />);
  expect(view.getByText(/Monitor only/)).toBeTruthy();
  await fireEvent.press(view.getByText('Top CPU and memory users'));
  expect(view.getByText(/compiler.*50 MiB/)).toBeTruthy();
  await fireEvent.press(view.getByText('Resource limits and scheduling'));
  await fireEvent.press(view.getByText('Enable automatic resource management'));
  await fireEvent.press(view.getByText('servix-batch-build.service'));
  expect(mockSave).not.toHaveBeenCalled();
  await fireEvent.press(view.getByText('Save policy'));
  expect(mockSave).toHaveBeenCalledWith({ ...mockPolicy, enabled: true, units: ['servix-batch-build.service'] });
});

it('shows a read-only policy to users without server management permission', async () => {
  const view = await render(<ResourceManagerPanel serverId="local" editable={false} />);
  await fireEvent.press(view.getByText('Resource limits and scheduling'));
  expect(view.queryByText('Save policy')).toBeNull();
  expect(view.getByRole('switch', { name: 'Enable automatic resource management' })).toBeDisabled();
});

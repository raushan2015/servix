// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { BuildsPanel } from './builds-panel';

const mockSave = jest.fn();
const mockSettings = { enabled: false, revision: 0, repositories: [] as string[] };
jest.mock('@/lib/i18n', () => ({ t: (s: string) => s, tk: (s: string) => s }));
jest.mock('./api/use-builds', () => ({ useBuilds: () => ({ data: {
  settings: mockSettings, phase: mockSettings.enabled ? 'running' : 'off',
  legacy: !mockSettings.enabled, needsDefaults: false, repository: 'owner/first',
} }) }));
jest.mock('./api/use-build-projects', () => ({ useBuildProjects: () => ({ data: [
  { name: 'owner/first', private: true, previous: true },
  { name: 'owner/second', private: false, previous: false },
] }) }));
jest.mock('./api/use-save-builds', () => ({ useSaveBuilds: () => ({ mutate: mockSave }) }));

it('preselects only old projects, requires confirmation and sends no technical settings', async () => {
  const view = await render(<BuildsPanel serverId="server" />);
  await fireEvent.press(view.getByText('Choose projects'));
  expect(view.getByRole('switch', { name: 'owner/first' }).props.accessibilityState.checked).toBe(true);
  expect(view.getByRole('switch', { name: 'owner/second' }).props.accessibilityState.checked).toBe(false);
  await fireEvent.press(view.getByText('Clear selection'));
  expect(view.getByRole('button', { name: 'Switch to Servix' })).toBeDisabled();
  await fireEvent.press(view.getByText('owner/second'));
  expect(mockSave).not.toHaveBeenCalled();
  await fireEvent.press(view.getByText('Switch to Servix'));
  expect(mockSave.mock.calls[0][0]).toEqual({
    revision: 0, enabled: true, repositories: ['owner/second'], replaceLegacy: true, configureDefaults: false,
  });
});

it('keeps the project selection when stopping new builds', async () => {
  mockSettings.enabled = true;
  mockSettings.revision = 1;
  mockSettings.repositories = ['owner/first'];
  const view = await render(<BuildsPanel serverId="server" />);
  await fireEvent.press(view.getByText('Stop new builds'));
  expect(mockSave.mock.calls.at(-1)[0]).toEqual({ ...mockSettings, enabled: false, replaceLegacy: false, configureDefaults: false });
});

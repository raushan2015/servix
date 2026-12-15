// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { signInTechshan, syncTechshanServers } from '@/lib/techshan';
import { TechshanConnectCard } from './techshan-connect-card';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({})) }));
jest.mock('@/lib/i18n', () => ({ t: (key: string) => key }));
jest.mock('@/lib/techshan', () => ({
  TECHSHAN_DEFAULT_URL: 'https://techshan.app',
  useTechshanAccount: () => null,
  signInTechshan: jest.fn(),
  syncTechshanServers: jest.fn(),
}));

it.each([true, false])('offers registration without sending server or login details (compact %s)', async (compact) => {
  jest.clearAllMocks();
  const view = await render(<TechshanConnectCard compact={compact} />);
  expect(openBrowserAsync).not.toHaveBeenCalled();
  if (!compact) await fireEvent.changeText(view.getByPlaceholderText('you@example.com'), 'user@example.com');
  await fireEvent.press(view.getByText('Create Account'));
  expect(openBrowserAsync).toHaveBeenCalledWith('https://techshan.app/register');
  expect(signInTechshan).not.toHaveBeenCalled();
  expect(syncTechshanServers).not.toHaveBeenCalled();
  if (compact) await fireEvent.press(view.getByText('Sign in with techshan.app'));
  expect(view.getByText('Sign in & Sync Servers')).toBeTruthy();
});

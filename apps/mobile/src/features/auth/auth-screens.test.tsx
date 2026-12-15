// Author: RAUSHAN KUMAR CHAUDHARY
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AddServerView } from '@/features/servers/add-server-view';
import {
  clearAllServersForTest,
  deleteServerToken,
  getServerCredentials,
  getServerToken,
  upsertServer,
} from '@/lib/servers';
import { SignInView } from './sign-in-view';
import { TwoFactorView } from './two-factor-view';

describe('Server address and sign-in screens (Phase 3)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearAllServersForTest();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('checks the server address on Continue via GET /api/v1/panel and saves the server', async () => {
    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          product: 'servix',
          version: 'v1.0.316',
          firstRun: false,
          sso: { google: false, microsoft: false, github: false },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const onServerReady = jest.fn();
    const { getByLabelText, getByText } = await render(
      <AddServerView onServerReady={onServerReady} />,
    );

    await fireEvent.changeText(getByLabelText('Server address'), '192.168.1.10:3210');
    expect(getByText('Not encrypted (home network)')).toBeTruthy();

    await fireEvent.press(getByText('Continue'));

    await waitFor(() => {
      expect(onServerReady).toHaveBeenCalledTimes(1);
    });
    expect(mockFetch).toHaveBeenCalledWith(
      'http://192.168.1.10:3210/api/v1/panel',
      expect.objectContaining({ method: 'GET', credentials: 'omit' }),
    );
  });

  it('asks for confirmation before connecting over unencrypted HTTP to a public address', async () => {
    const onServerReady = jest.fn();
    const { getByLabelText, getByText } = await render(
      <AddServerView onServerReady={onServerReady} />,
    );

    await fireEvent.changeText(getByLabelText('Server address'), 'http://panel.example.com');
    await fireEvent.press(getByText('Continue'));

    expect(
      getByText('Your password and everything you do here travel unencrypted. Use HTTPS (servix https).'),
    ).toBeTruthy();
  });

  it('renders SignInView, validates input, and triggers two-factor or sign-in completion', async () => {
    const srv = upsertServer({
      id: 'srv_signin_ui',
      name: 'Home Panel',
      address: 'http://192.168.1.10:3210',
      version: 'v1.0.316',
      sso: { google: true, microsoft: false, github: false },
    });

    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>().mockResolvedValueOnce(
      new Response(JSON.stringify({ twoFactorRedirect: true }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-cookie': 'better-auth.two_factor=cookie123; Path=/; HttpOnly',
        },
      }),
    );
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const onSignedIn = jest.fn();
    const onTwoFactorRequired = jest.fn();
    const onChangeServer = jest.fn();

    const { getByLabelText, getByText } = await render(
      <SignInView
        server={srv}
        onSignedIn={onSignedIn}
        onTwoFactorRequired={onTwoFactorRequired}
        onChangeServer={onChangeServer}
      />,
    );

    expect(getByText('http://192.168.1.10:3210')).toBeTruthy();
    expect(
      getByText('This server also offers SSO: sign in with a password here, or use the browser.'),
    ).toBeTruthy();

    await fireEvent.changeText(getByLabelText('Email address'), 'raushan@example.com');
    await fireEvent.changeText(getByLabelText('Password'), 'Password123!');
    await fireEvent.press(getByText('Sign In'));

    await waitFor(() => {
      expect(onTwoFactorRequired).toHaveBeenCalledTimes(1);
    });

    // Credentials were saved even before/after logout
    expect(await getServerCredentials(srv.id)).toEqual({
      email: 'raushan@example.com',
      password: 'Password123!',
    });

    // Simulate logout (token deleted) and remount SignInView — credentials should auto-fill
    await deleteServerToken(srv.id);
    const remount = await render(
      <SignInView
        server={srv}
        onSignedIn={onSignedIn}
        onTwoFactorRequired={onTwoFactorRequired}
        onChangeServer={onChangeServer}
      />,
    );
    await waitFor(() => {
      expect(remount.getByText('Saved credentials filled in')).toBeTruthy();
    });
    expect(remount.getByLabelText('Email address').props.value).toBe('raushan@example.com');
    expect(remount.getByLabelText('Password').props.value).toBe('Password123!');
  });

  it('renders TwoFactorView, toggles backup code mode, and verifies code', async () => {
    const srv = upsertServer({
      id: 'srv_2fa_ui',
      name: 'Home Panel',
      address: 'http://192.168.1.10:3210',
      version: 'v1.0.316',
    });

    const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>().mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: 'u1' } }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-auth-token': 'signed.2fa.ui.token',
        },
      }),
    );
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const onVerified = jest.fn();
    const onCancel = jest.fn();

    const { getByLabelText, getByText } = await render(
      <TwoFactorView server={srv} onVerified={onVerified} onCancel={onCancel} />,
    );

    await fireEvent.press(getByText('Use a backup code'));
    expect(getByText('Enter one of your backup codes. Each code works once.')).toBeTruthy();

    await fireEvent.changeText(getByLabelText('Backup code'), 'BACKUP-1234');
    await fireEvent.press(getByText('Verify'));

    await waitFor(() => {
      expect(onVerified).toHaveBeenCalledTimes(1);
    });
    expect(await getServerToken(srv.id)).toBe('signed.2fa.ui.token');
  });
});

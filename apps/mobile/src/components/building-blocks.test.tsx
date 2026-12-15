// Author: RAUSHAN KUMAR CHAUDHARY
import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';
import { Badge } from './badge';
import { Button } from './button';
import { Card } from './card';
import { ConfirmSheet } from './confirm-sheet';
import { ConnectionTimeoutView } from './connection-timeout-view';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { IconButton } from './icon-button';
import { ListRow } from './list-row';
import { Section } from './section';
import { Sheet } from './sheet';
import { Skeleton } from './skeleton';
import { StatusPill } from './status-pill';
import { Switch } from './switch';
import { TextField } from './text-field';

describe('Building blocks (Phase 3)', () => {
  it('renders Button and handles press and disabled/loading states', async () => {
    const onPress = jest.fn();
    const { getByText, rerender } = await render(<Button label="Continue" onPress={onPress} />);
    await fireEvent.press(getByText('Continue'));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<Button label="Continue" onPress={onPress} disabled />);
    await fireEvent.press(getByText('Continue'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders IconButton and calls onPress', async () => {
    const onPress = jest.fn();
    const { getByLabelText } = await render(
      <IconButton label="Refresh" icon={<Text>R</Text>} onPress={onPress} />,
    );
    await fireEvent.press(getByLabelText('Refresh'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders Card, Section, ListRow, StatusPill, Badge and Skeleton', async () => {
    const onRowPress = jest.fn();
    const { getByText, getByTestId } = await render(
      <Card testID="card-1">
        <Section title="Containers" subtitle="Running on host">
          <ListRow
            title="nginx-proxy"
            subtitle="nginx:alpine"
            trailing={<StatusPill label="Running" tone="success" />}
            onPress={onRowPress}
          />
          <Badge label={3} tone="brand" />
          <Skeleton testID="skel-1" height={20} />
        </Section>
      </Card>,
    );

    expect(getByTestId('card-1')).toBeTruthy();
    expect(getByText('Containers')).toBeTruthy();
    expect(getByText('Running on host')).toBeTruthy();
    expect(getByText('nginx-proxy')).toBeTruthy();
    expect(getByText('Running')).toBeTruthy();
    expect(getByText('3')).toBeTruthy();
    expect(getByTestId('skel-1')).toBeTruthy();

    await fireEvent.press(getByText('nginx-proxy'));
    expect(onRowPress).toHaveBeenCalledTimes(1);
  });

  it('renders EmptyState and ErrorState with retry button', async () => {
    const onRetry = jest.fn();
    const { getByText } = await render(
      <>
        <EmptyState title="No containers" description="Start a container to see it here." />
        <ErrorState message="Could not load containers" onRetry={onRetry} />
      </>,
    );

    expect(getByText('No containers')).toBeTruthy();
    expect(getByText('Start a container to see it here.')).toBeTruthy();
    expect(getByText('Could not load containers')).toBeTruthy();
    await fireEvent.press(getByText('Try again'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders ConnectionTimeoutView and ErrorState timeout mode with Log Out button', async () => {
    const onRetry = jest.fn();
    const onLogout = jest.fn();
    const { getByText } = await render(
      <ConnectionTimeoutView
        serverName="demo-server"
        serverAddress="http://100.101.102.103:3210"
        onRetry={onRetry}
        onLogout={onLogout}
      />,
    );

    expect(getByText('Connection Timeout')).toBeTruthy();
    await fireEvent.press(getByText('Try again'));
    await fireEvent.press(getByText('Log Out'));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onLogout).toHaveBeenCalledTimes(1);

    const onErrLogout = jest.fn();
    const res2 = await render(
      <ErrorState
        title="Could not load server dashboard"
        message="Connection Timeout — unable to connect to demo-server."
        onRetry={onRetry}
        onLogout={onErrLogout}
      />,
    );
    expect(res2.getByText('Connection Timeout')).toBeTruthy();
    await fireEvent.press(res2.getByText('Log Out'));
    expect(onErrLogout).toHaveBeenCalledTimes(1);
  });

  it('renders TextField with label, value change, and error alert', async () => {
    const onChangeText = jest.fn();
    const { getByLabelText, getByText } = await render(
      <TextField
        label="Server address"
        placeholder="http://192.168.1.10:3210"
        value=""
        onChangeText={onChangeText}
        error="Enter a valid server address"
      />,
    );

    await fireEvent.changeText(getByLabelText('Server address'), '192.168.1.10:3210');
    expect(onChangeText).toHaveBeenCalledWith('192.168.1.10:3210');
    expect(getByText('Enter a valid server address')).toBeTruthy();
  });

  it('renders Switch and toggles value', async () => {
    const onValueChange = jest.fn();
    const { getByLabelText } = await render(
      <Switch label="App lock" value={false} onValueChange={onValueChange} />,
    );
    await fireEvent.press(getByLabelText('App lock'));
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('renders Sheet and ConfirmSheet when visible', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    const { getByText } = await render(
      <>
        <Sheet visible title="Details" onClose={onCancel}>
          <Text>Sheet body content</Text>
        </Sheet>
        <ConfirmSheet
          visible
          title="Remove container"
          message="Are you sure?"
          confirmLabel="Remove"
          danger
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      </>,
    );

    expect(getByText('Details')).toBeTruthy();
    expect(getByText('Sheet body content')).toBeTruthy();
    expect(getByText('Remove container')).toBeTruthy();
    await fireEvent.press(getByText('Remove'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

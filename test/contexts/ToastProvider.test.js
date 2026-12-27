// ToastProvider and Toast: one non-blocking message at a time,
// replaced by the next one, closed on touch or after its delay, announced to
// the screen reader.

import React from 'react';
import { AccessibilityInfo, Pressable, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { toastDuration, useToast } from '../../contexts/ToastProvider';
import { renderWithProviders } from '../helpers/renderWithProviders';
import { finishAnimations, holdAnimations } from '../helpers/animations';

function Trigger({ toast, label = 'show' }) {
  const { show } = useToast();
  return (
    <Pressable accessibilityRole="button" onPress={() => show(toast)}>
      <Text>{label}</Text>
    </Pressable>
  );
}

// Lets the recommended-timeout promise resolve so the hide timer is set.
const flushTimeout = () => act(async () => {});

describe('ToastProvider', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    jest
      .spyOn(AccessibilityInfo, 'getRecommendedTimeoutMillis')
      .mockImplementation((ms) => Promise.resolve(ms));
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows the message, with its title, and nothing before', async () => {
    await renderWithProviders(
      <Trigger toast={{ type: 'success', title: 'Done', message: 'Recipe published' }} />,
      {
        withNavigation: false,
      },
    );
    expect(screen.queryByTestId('toast')).toBeNull();

    await fireEvent.press(screen.getByText('show'));
    await flushTimeout();

    expect(screen.getByTestId('toast')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.getByText('Recipe published')).toBeTruthy();
  });

  it('replaces the current toast with the new one', async () => {
    await renderWithProviders(
      <>
        <Trigger toast={{ type: 'info', message: 'First' }} label="first" />
        <Trigger toast={{ type: 'error', message: 'Second' }} label="second" />
      </>,
      { withNavigation: false },
    );

    await fireEvent.press(screen.getByText('first'));
    await flushTimeout();
    await fireEvent.press(screen.getByText('second'));
    await flushTimeout();

    expect(screen.queryByText('First')).toBeNull();
    expect(screen.getByText('Second')).toBeTruthy();
    expect(screen.getAllByTestId('toast')).toHaveLength(1);
  });

  it('closes on touch of its close button', async () => {
    await renderWithProviders(<Trigger toast={{ type: 'info', message: 'Coming soon' }} />, {
      withNavigation: false,
    });
    await fireEvent.press(screen.getByText('show'));
    await flushTimeout();

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText('Coming soon')).toBeNull();
  });

  it('arms no timer for a toast closed before its delay is known', async () => {
    await renderWithProviders(<Trigger toast={{ type: 'info', message: 'Quick' }} />, {
      withNavigation: false,
    });
    // The recommended timeout stays unknown until the test says so: an awaited
    // press lets every pending promise resolve.
    let resolveTimeout;
    AccessibilityInfo.getRecommendedTimeoutMillis.mockImplementation(
      (ms) =>
        new Promise((resolve) => {
          resolveTimeout = () => resolve(ms);
        }),
    );
    const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
    // The fade-out keeps running, as on a device.
    holdAnimations();

    await fireEvent.press(screen.getByText('show'));
    // Closed before the recommended-timeout promise resolves, twice.
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await act(async () => resolveTimeout());

    const base = toastDuration({ type: 'info', message: 'Quick' });
    expect(setTimeoutSpy.mock.calls.some(([, ms]) => ms >= base)).toBe(false);
    // One fade-out, not one per tap.
    expect(global.__reanimatedHeld).toHaveLength(1);

    await act(() => finishAnimations());
    expect(screen.queryByText('Quick')).toBeNull();
  });

  it('closes by itself after its delay, stretched by the accessibility setting', async () => {
    AccessibilityInfo.getRecommendedTimeoutMillis.mockImplementation(() => Promise.resolve(20000));
    await renderWithProviders(<Trigger toast={{ type: 'error', message: 'Upload failed' }} />, {
      withNavigation: false,
    });
    await fireEvent.press(screen.getByText('show'));
    await flushTimeout();

    const base = toastDuration({ type: 'error', message: 'Upload failed' });
    expect(AccessibilityInfo.getRecommendedTimeoutMillis).toHaveBeenCalledWith(base);

    await act(() => jest.advanceTimersByTime(base + 100));
    expect(screen.getByText('Upload failed')).toBeTruthy();

    await act(() => jest.advanceTimersByTime(20000));
    expect(screen.queryByText('Upload failed')).toBeNull();
  });

  it('keeps the replacing toast for its own full delay', async () => {
    await renderWithProviders(
      <>
        <Trigger toast={{ type: 'info', message: 'First' }} label="first" />
        <Trigger toast={{ type: 'info', message: 'Second' }} label="second" />
      </>,
      { withNavigation: false },
    );
    await fireEvent.press(screen.getByText('first'));
    await flushTimeout();
    await act(() => jest.advanceTimersByTime(3000));
    await fireEvent.press(screen.getByText('second'));
    await flushTimeout();

    // The first toast's timer would have fired here.
    await act(() => jest.advanceTimersByTime(1500));
    expect(screen.getByText('Second')).toBeTruthy();
  });

  it('announces the toast to the screen reader on iOS', async () => {
    await renderWithProviders(
      <Trigger toast={{ type: 'success', title: 'Done', message: 'Recipe published' }} />,
      {
        withNavigation: false,
      },
    );
    await fireEvent.press(screen.getByText('show'));
    await flushTimeout();

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      'Done. Recipe published',
    );
  });

  it('clears its timer on unmount', async () => {
    const { unmount } = await renderWithProviders(
      <Trigger toast={{ type: 'info', message: 'Bye' }} />,
      {
        withNavigation: false,
      },
    );
    const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
    await fireEvent.press(screen.getByText('show'));
    await flushTimeout();
    // The press and the renderer leave timers of their own: follow the toast's.
    const base = toastDuration({ type: 'info', message: 'Bye' });
    const toastTimer =
      setTimeoutSpy.mock.results[setTimeoutSpy.mock.calls.findIndex(([, ms]) => ms >= base)]?.value;
    expect(toastTimer).toBeDefined();
    const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout');

    await unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledWith(toastTimer);
  });

  it('gives an error at least 5 s, and a long text more time', () => {
    expect(toastDuration({ type: 'error', message: 'No' })).toBeGreaterThanOrEqual(5000);
    expect(toastDuration({ type: 'info', message: 'No' })).toBeLessThan(5000);
    expect(toastDuration({ type: 'info', message: 'x'.repeat(120) })).toBeGreaterThan(
      toastDuration({ type: 'info', message: 'x'.repeat(20) }),
    );
    expect(toastDuration({ type: 'info', message: 'x'.repeat(1000) })).toBe(10000);
  });
});

describe('useToast without a provider', () => {
  it('returns a show that does nothing', async () => {
    await render(<Trigger toast={{ type: 'info', message: 'Nowhere' }} />);
    await fireEvent.press(screen.getByText('show'));
    expect(screen.queryByText('Nowhere')).toBeNull();
  });
});

import { Keyboard } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import useKeyboardShown from '../../hooks/useKeyboardShown';

// Jest runs as iOS, which says it before the keyboard moves.
function fakeKeyboard() {
  const listeners = {};
  jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
    listeners[event] = listener;
    return { remove: () => delete listeners[event] };
  });
  return { listeners, send: (event) => act(async () => listeners[event]()) };
}

afterEach(() => jest.restoreAllMocks());

it('follows the keyboard', async () => {
  const { listeners, send } = fakeKeyboard();
  const { result, unmount } = await renderHook(() => useKeyboardShown());
  expect(result.current).toBe(false);
  await send('keyboardWillShow');
  expect(result.current).toBe(true);
  await send('keyboardWillHide');
  expect(result.current).toBe(false);

  await unmount();
  expect(listeners).toEqual({});
});

it('starts with a keyboard already there', async () => {
  fakeKeyboard();
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
  const { result } = await renderHook(() => useKeyboardShown());
  expect(result.current).toBe(true);
});

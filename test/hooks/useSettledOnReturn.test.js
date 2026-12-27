// The camera of Kickoff waits for the end of the slide that brings the screen
// back: started earlier, Android could leave its preview in a corner.
import { Platform } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import useSettledOnReturn from '../../hooks/useSettledOnReturn';
import { fakeNavigation } from '../helpers/fakeNavigation';

const renderSettled = (navigation) => renderHook(() => useSettledOnReturn(navigation));

let platform;
beforeEach(() => {
  jest.useFakeTimers();
  platform = jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => {
  platform.restore();
  jest.useRealTimers();
});

describe('useSettledOnReturn', () => {
  it('is settled at the first opening', async () => {
    const { result } = await renderSettled(fakeNavigation('stack'));
    expect(result.current).toBe(true);
  });

  it('waits for the end of the slide on the way back', async () => {
    const navigation = fakeNavigation('stack');
    const { result } = await renderSettled(navigation);
    await act(async () => navigation.leave());
    await act(async () => navigation.comeBack());
    expect(result.current).toBe(false);
    await act(async () => navigation.endSlide());
    expect(result.current).toBe(true);
  });

  it('ignores the end of the slide that left the screen, when back too fast', async () => {
    const navigation = fakeNavigation('stack');
    const { result } = await renderSettled(navigation);
    await act(async () => navigation.leave());
    await act(async () => navigation.comeBack());
    await act(async () => navigation.endSlide({ closing: true }));
    expect(result.current).toBe(false);
  });

  it('stays unsettled when the screen is left again before the end', async () => {
    const navigation = fakeNavigation('stack');
    const { result } = await renderSettled(navigation);
    await act(async () => navigation.leave());
    await act(async () => navigation.comeBack());
    await act(async () => navigation.leave());
    await act(async () => navigation.endSlide());
    await act(async () => jest.advanceTimersByTime(5000));
    expect(result.current).toBe(false);
  });

  it('does not wait for ever for an end that never comes', async () => {
    const navigation = fakeNavigation('stack');
    const { result } = await renderSettled(navigation);
    await act(async () => navigation.leave());
    await act(async () => navigation.comeBack());
    await act(async () => jest.advanceTimersByTime(1000));
    expect(result.current).toBe(true);
  });

  it('follows the stack above the tabs, not a change of tab', async () => {
    const stack = fakeNavigation('stack');
    const tab = fakeNavigation('tab', stack);
    const { result } = await renderSettled(tab);
    await act(async () => tab.leave());
    await act(async () => tab.comeBack());
    expect(result.current).toBe(true);
    await act(async () => stack.leave());
    await act(async () => stack.comeBack());
    expect(result.current).toBe(false);
    await act(async () => stack.endSlide());
    expect(result.current).toBe(true);
  });

  it('never waits on iOS', async () => {
    platform.replaceValue('ios');
    const navigation = fakeNavigation('stack');
    const { result } = await renderSettled(navigation);
    await act(async () => navigation.leave());
    await act(async () => navigation.comeBack());
    expect(result.current).toBe(true);
  });

  it('stops listening once the screen is gone', async () => {
    const navigation = fakeNavigation('stack');
    const { unmount } = await renderSettled(navigation);
    await unmount();
    expect(navigation.listenerCount()).toBe(0);
  });
});

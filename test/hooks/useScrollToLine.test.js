// Scrolls to a line of the page, unless it can be read where it is. Run as
// written, then compiled by the React Compiler, as the app runs it.
import path from 'node:path';
import { Dimensions } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import { renderHook } from '@testing-library/react-native';

import { requireCompiled } from '../helpers/reactCompiler';

const HOOK = path.resolve(__dirname, '../../hooks/useScrollToLine.js');
const { height: PAGE } = Dimensions.get('window');
const TOP = 100;
const BOTTOM = 150;
const START = 1000;

// The frames asked for, until the test plays them.
let frames;
const nextFrame = () => frames.splice(0).forEach((frame) => frame());

beforeEach(() => {
  frames = [];
  jest.spyOn(global, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
});
afterEach(() => jest.restoreAllMocks());

describe.each([
  ['as written', () => require('../../hooks/useScrollToLine').default],
  ['compiled', () => requireCompiled(HOOK).default],
])('useScrollToLine, %s', (_how, load) => {
  const setUp = async () => {
    const useScrollToLine = load();
    const scrollY = { get: () => START };
    const { result } = await renderHook(() =>
      useScrollToLine({ scrollY, top: TOP, bottom: BOTTOM }),
    );
    const page = {};
    const scrollTo = jest.fn();
    const { scrollView, scrollToLine } = result.current;
    scrollView.current = { getInnerViewRef: () => page, scrollTo };
    const goTo = (y, height) => {
      const measureLayout = jest.fn((from, give) => from === page && give(0, y, 300, height));
      scrollToLine({ measureLayout });
      return measureLayout;
    };
    return { goTo, scrollView, scrollTo };
  };

  it('scrolls the scroll view inside a list', async () => {
    const { goTo, scrollView, scrollTo } = await setUp();
    const inside = scrollView.current;
    scrollView.current = { getScrollResponder: () => inside };
    goTo(5000, 80);
    nextFrame();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('waits for the next frame, where the line has its place', async () => {
    const { goTo, scrollTo } = await setUp();
    const measureLayout = goTo(5000, 80);
    expect(measureLayout).not.toHaveBeenCalled();
    nextFrame();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['below', 5000],
    ['above', 200],
    ['under the header', START + TOP - 1],
    ['under the button', START + PAGE - BOTTOM - 80 + 1],
  ])('puts a line %s a third of the way down', async (_label, y) => {
    const { goTo, scrollTo } = await setUp();
    goTo(y, 80);
    nextFrame();
    const above = (PAGE - TOP - BOTTOM - 80) / 3;
    expect(scrollTo).toHaveBeenCalledWith({ y: y - TOP - above, animated: true });
  });

  it.each([
    ['first', START + TOP],
    ['last', START + PAGE - BOTTOM - 80],
  ])('moves nothing for the %s line in sight', async (_label, y) => {
    const { goTo, scrollTo } = await setUp();
    goTo(y, 80);
    nextFrame();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('shows the start of a line taller than the page', async () => {
    const { goTo, scrollTo } = await setUp();
    goTo(5000, 2 * PAGE);
    nextFrame();
    expect(scrollTo).toHaveBeenCalledWith({ y: 5000 - TOP, animated: true });
  });

  it('goes there at once when motion is reduced', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const { goTo, scrollTo } = await setUp();
    goTo(5000, 80);
    nextFrame();
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ animated: false }));
  });

  it('does nothing once the page is gone', async () => {
    const { goTo, scrollView } = await setUp();
    const measureLayout = goTo(5000, 80);
    scrollView.current = null;
    nextFrame();
    expect(measureLayout).not.toHaveBeenCalled();
  });
});

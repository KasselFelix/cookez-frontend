import { useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/**
 * Scrolls to a line of a page, unless it is on screen already.
 *
 *   const { scrollView, scrollToLine } = useScrollToLine({ scrollY, top, bottom });
 *   <Animated.ScrollView ref={scrollView} … />, or a FlatList
 *
 * @param {{
 *   scrollY: import('react-native-reanimated').SharedValue<number>,
 *   top: number,
 *   bottom: number,
 * }} page `scrollY`: how far it is scrolled; `top` and `bottom`: what its header
 *   and its floating button cover
 * @returns {{ scrollView: object, scrollToLine: (line: object) => void }}
 *   `line`: the view to bring on screen, just drawn
 */
export default function useScrollToLine({ scrollY, top, bottom }) {
  const scrollView = useRef(null);
  const { height } = useWindowDimensions();
  const isMotionReduced = useReducedMotion();

  const scrollToLine = (line) => {
    // In the next frame: Android scrolls before it adds the views of the same
    // update, so it would stop where the page ended until then.
    requestAnimationFrame(() => {
      // The scroll view inside a list, or the scroll view itself.
      const view = scrollView.current?.getScrollResponder?.() ?? scrollView.current;
      const page = view?.getInnerViewRef?.();
      if (!page) return;
      line.measureLayout(page, (_x, y, _width, lineHeight) => {
        const start = scrollY.get();
        if (y >= start + top && y + lineHeight <= start + height - bottom) return;
        // A third of the way down: what comes before it stays in sight.
        const room = Math.max(0, height - bottom - top - lineHeight);
        view.scrollTo({ y: y - top - room / 3, animated: !isMotionReduced });
      });
    });
  };

  return { scrollView, scrollToLine };
}

/**
 * The navigation prop of a screen, with the events its navigator sends.
 *
 * @param {'stack' | 'tab'} type navigator that holds the screen
 * @param {object} [parent] navigation of the navigator above
 * @returns navigation, plus `leave()`, `comeBack()` (the slide starts) and
 *   `endSlide()` to play a visit to the screen above
 */
export function fakeNavigation(type, parent) {
  const listeners = {};
  let focused = true;
  const emit = (name, data) => [...(listeners[name] ?? [])].forEach((run) => run({ data }));
  return {
    navigate: jest.fn(),
    getState: () => ({ type }),
    getParent: () => parent,
    isFocused: () => focused,
    addListener: (name, run) => {
      listeners[name] = [...(listeners[name] ?? []), run];
      return () => {
        listeners[name] = listeners[name].filter((other) => other !== run);
      };
    },
    leave: () => {
      focused = false;
      emit('blur');
    },
    comeBack: () => {
      focused = true;
      emit('focus');
    },
    endSlide: ({ closing = false } = {}) => emit('transitionEnd', { closing }),
    listenerCount: () => Object.values(listeners).flat().length,
  };
}

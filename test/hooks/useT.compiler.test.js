// useT as the app runs it: compiled by the React Compiler, which Jest does
// not apply (babel-preset-expo enables it only for Metro). Compiled, a
// translator that read only the i18n singleton was hoisted to a module
// constant: `t` never changed, and text memoised on it (Dashboard greeting,
// Profile tabs) stayed in the old language after a change in Settings.
import path from 'node:path';
import Module from 'node:module';
import React, { useMemo } from 'react';
import { Text } from 'react-native';
import { act, screen } from '@testing-library/react-native';
import { transformFileSync } from '@babel/core';

import { setLocale } from '../../reducers/locale';
import { renderWithProviders } from '../helpers/renderWithProviders';

const USE_T = path.resolve(__dirname, '../../i18n/useT.js');

// i18n/useT.js through the app's Babel pipeline, React Compiler on.
function compiledUseT() {
  const { code } = transformFileSync(USE_T, {
    caller: { name: 'metro', bundler: 'metro', platform: 'android', supportsReactCompiler: true },
  });
  expect(code).toContain('react/compiler-runtime');
  const mod = new Module(USE_T, module);
  mod.filename = USE_T;
  mod.paths = Module._nodeModulePaths(path.dirname(USE_T));
  // Resolve the module's own imports with Jest's registry, so it shares the
  // store's react-redux and the i18n singleton with the rest of the test.
  mod.require = (request) =>
    request.startsWith('.')
      ? require(path.resolve(path.dirname(USE_T), request))
      : require(request);
  mod._compile(code, USE_T);
  return mod.exports.default;
}

describe('useT compiled by the React Compiler', () => {
  it('gives a new translator when the language changes', async () => {
    const useT = compiledUseT();
    function Memoised() {
      const t = useT();
      const label = useMemo(() => t('common.save'), [t]);
      return <Text testID="memoised">{label}</Text>;
    }

    const { store } = await renderWithProviders(<Memoised />, {
      withNavigation: false,
      preloadedState: { locale: { value: { lang: 'en' } } },
    });
    expect(screen.getByTestId('memoised')).toHaveTextContent('Save');

    await act(() => store.dispatch(setLocale('fr')));
    expect(screen.getByTestId('memoised')).toHaveTextContent('Enregistrer');
  });
});

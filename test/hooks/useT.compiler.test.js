// useT as the app runs it: compiled by the React Compiler, which Jest does
// not apply (babel-preset-expo enables it only for Metro). Compiled, a
// translator that read only the i18n singleton was hoisted to a module
// constant: `t` never changed, and text memoised on it (Dashboard greeting,
// Profile tabs) stayed in the old language after a change in Settings.
import path from 'node:path';
import React, { useMemo } from 'react';
import { Text } from 'react-native';
import { act, screen } from '@testing-library/react-native';

import { setLocale } from '../../reducers/locale';
import { requireCompiled } from '../helpers/reactCompiler';
import { renderWithProviders } from '../helpers/renderWithProviders';

const USE_T = path.resolve(__dirname, '../../i18n/useT.js');

describe('useT compiled by the React Compiler', () => {
  it('gives a new translator when the language changes', async () => {
    const useT = requireCompiled(USE_T).default;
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

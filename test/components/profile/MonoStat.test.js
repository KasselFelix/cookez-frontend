// A stat label stays on one line and may shrink to fit its cell, so a long
// translated label ("CUISINÉS" on a 320 dp screen) is not cut by an ellipsis.
// What it looks like is checked on the emulator; this pins the props.
import React from 'react';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '../../helpers/renderWithProviders';
import MonoStat from '../../../components/profile/MonoStat';

describe('MonoStat label', () => {
  it('shrinks to fit on one line instead of ending in an ellipsis', () => {
    renderWithProviders(<MonoStat value={0} label="Cuisinés" />, { withNavigation: false });
    const label = screen.getByText('Cuisinés');
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
    expect(label.props.minimumFontScale).toBe(0.8);
  });
});

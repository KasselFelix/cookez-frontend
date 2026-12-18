// The active tab of the Profile screen and the tab a deep link asks for.
import { act, renderHook } from '@testing-library/react-native';

import useProfileTab from '../../hooks/useProfileTab';

const TABS = ['recipes', 'favorites', 'inventory', 'badges'];

const renderTab = (route) => {
  const navigation = { setParams: jest.fn() };
  return renderHook((props) => useProfileTab({ tabs: TABS, navigation, route: props.route }), {
    initialProps: { route },
  }).then((hook) => ({ ...hook, navigation }));
};

describe('useProfileTab', () => {
  it('starts on the first tab and switches on demand', async () => {
    const { result, navigation } = await renderTab(undefined);

    expect(result.current.activeTab).toBe('recipes');
    await act(async () => result.current.setActiveTab('badges'));
    expect(result.current.activeTab).toBe('badges');
    expect(navigation.setParams).not.toHaveBeenCalled();
  });

  it('opens the tab a deep link asks for, then clears the param', async () => {
    const { result, navigation } = await renderTab({ params: { initialTab: 'inventory' } });

    expect(result.current.activeTab).toBe('inventory');
    expect(navigation.setParams).toHaveBeenCalledWith({ initialTab: undefined });
  });

  it('applies a deep link that arrives while the screen is open', async () => {
    const { result, rerender } = await renderTab(undefined);

    await rerender({ route: { params: { initialTab: 'badges' } } });

    expect(result.current.activeTab).toBe('badges');
  });

  it('ignores a tab that does not exist', async () => {
    const { result, navigation } = await renderTab({ params: { initialTab: 'settings' } });

    expect(result.current.activeTab).toBe('recipes');
    expect(navigation.setParams).not.toHaveBeenCalled();
  });
});

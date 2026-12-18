// useProfileTab — the active tab of the Profile screen and the fade of its
// content on each switch.
//
// A deep link can ask for a tab (an `expiry_warning` notification opens the
// inventory with `{ initialTab: 'inventory' }`): it is applied once, then the
// param is cleared so going back and forth does not force it over the user's
// own choice.
import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

/**
 * @param {{
 *   tabs: string[],
 *   route: object|undefined,
 *   navigation: { setParams: Function },
 * }} options - `tabs` the tab keys, the first one active by default
 * @returns {{ activeTab: string, setActiveTab: Function, tabFade: Animated.Value }}
 *   `tabFade` the opacity of the tab content
 */
export default function useProfileTab({ tabs, route, navigation }) {
  const [activeTab, setActiveTab] = useState(tabs[0]);
  // Created once, like useRef(...).current, without reading a ref in render.
  const [tabFade] = useState(() => new Animated.Value(1));

  const requestedTab = route?.params?.initialTab;
  useEffect(() => {
    if (!requestedTab || !tabs.includes(requestedTab)) return;
    setActiveTab(requestedTab);
    navigation.setParams({ initialTab: undefined });
  }, [requestedTab, navigation, tabs]);

  // Starts from 0.6, not 0, so the content stays visible: a 0 -> 1 fade left
  // a ~100 ms window where the screen looked blank between the data swap and
  // the next paint, which the user saw as a flash.
  useEffect(() => {
    tabFade.setValue(0.6);
    Animated.timing(tabFade, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [activeTab, tabFade]);

  return { activeTab, setActiveTab, tabFade };
}

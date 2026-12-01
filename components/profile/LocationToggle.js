// LocationToggle — Switch that requests permission via expo-location,
// fetches the current coordinates if granted, and persists either the
// coords + consent=true, or consent=false (with no coords).
//
// Why a Switch and not a sheet? Location is binary — either we have
// permission or not. The richer "city / region" override lives in the
// Personal info modal so this surface stays uncluttered.

import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';

import { putUserProfile } from '../../modules/recipesApi';
import { profileErrorKey } from '../../modules/profileErrors';
import { updateUserInStore } from '../../reducers/user';
import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { useToast } from '../../contexts/ToastProvider';

// The toggle sends coords and consent, never a region: the shared text of
// "Invalid location" (city or region too long) would not apply.
const LOCATION_ERROR_KEYS = { 'Invalid location': 'settings.location.errorMessage' };

// We import lazily inside the handler so the component still mounts
// even if expo-location isn't installed yet (the dependency is part
// of the Vague 3 install list and the toggle no-ops gracefully).
let Location = null;
try {
  // eslint-disable-next-line global-require
  Location = require('expo-location');
} catch {
  Location = null;
}

export default function LocationToggle() {
  const css = useTheme();
  const t = useT();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.value);
  // Non-blocking messages (plan 020): a Settings row, no modal above it.
  const { show } = useToast();
  const consent = !!user?.location?.consent;

  const [isWorking, setIsWorking] = useState(false);

  // Returns whether the server saved it; a failure already showed its toast.
  const persist = async (payload) => {
    setIsWorking(true);
    try {
      const data = await putUserProfile({ token: user.token, updates: { location: payload } });
      if (data.result) {
        // Backend now returns `{ result, updated }` with only the changed
        // fields (post-normalisation), so we can dispatch it as-is.
        if (data.updated) dispatch(updateUserInStore(data.updated));
        return true;
      }
      const key = profileErrorKey(data.error, LOCATION_ERROR_KEYS);
      // A location refusal reads like the other location errors, with their title.
      const title =
        key === LOCATION_ERROR_KEYS['Invalid location']
          ? t('settings.location.errorTitle')
          : undefined;
      show({ type: 'error', title, message: t(key) });
      return false;
    } catch {
      show({ type: 'error', message: t('common.networkError') });
      return false;
    } finally {
      setIsWorking(false);
    }
  };

  const handleToggle = async (next) => {
    if (!user?.token) return;
    if (!next) {
      // Disabling: store consent=false, drop coords. Region (manual) is
      // preserved server-side because we send a partial location object
      // and the helper merges fields rather than overwriting.
      await persist({ consent: false });
      return;
    }

    if (!Location) {
      show({
        type: 'error',
        title: t('settings.location.errorTitle'),
        message: t('settings.location.errorMessage'),
      });
      return;
    }

    try {
      setIsWorking(true);

      // 1) OS-level pre-check — on Android, even with the runtime
      // permission granted, getCurrentPositionAsync silently throws if
      // GPS / Location services are turned off at the device level.
      // We surface a dedicated message instead of the generic error.
      const servicesOn = await Location.hasServicesEnabledAsync();
      if (!servicesOn) {
        show({
          type: 'info',
          title: t('settings.location.servicesDisabledTitle'),
          message: t('settings.location.servicesDisabledMessage'),
        });
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        // One toast at a time: a failed save keeps its error toast.
        if (!(await persist({ consent: false }))) return;
        show({
          type: 'info',
          title: t('settings.location.deniedTitle'),
          message: t('settings.location.deniedMessage'),
        });
        return;
      }

      // 2) Balanced accuracy + 10s timeout — Android can hang indefinitely
      // on slow / cold-start GPS fixes. Race against a manual timeout so
      // we can fall back to the last-known position rather than freezing
      // the UI on the spinner.
      let pos;
      try {
        pos = await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 10000)),
        ]);
      } catch (err) {
        // 3) Fallback on timeout — try the OS cache. If we get something
        // recent, persist those coords; otherwise show a timeout-specific
        // message rather than the generic one.
        if (err?.message === 'TIMEOUT') {
          const cached = await Location.getLastKnownPositionAsync();
          if (cached?.coords) {
            await persist({
              coords: { lat: cached.coords.latitude, lng: cached.coords.longitude },
              consent: true,
            });
            return;
          }
          show({
            type: 'error',
            title: t('settings.location.errorTitle'),
            message: t('settings.location.timeoutMessage'),
          });
          return;
        }
        throw err;
      }

      await persist({
        coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        consent: true,
      });
    } catch {
      show({
        type: 'error',
        title: t('settings.location.errorTitle'),
        message: t('settings.location.errorMessage'),
      });
    } finally {
      setIsWorking(false);
    }
  };

  return (
    <View style={styles.wrap}>
      {isWorking ? <ActivityIndicator size="small" color={css.palette.neutral900} /> : null}
      <Switch
        value={consent}
        onValueChange={handleToggle}
        disabled={isWorking}
        trackColor={{
          false: css.palette.neutral300,
          true: css.palette.primary500,
        }}
        thumbColor={css.palette.white}
        accessibilityLabel={t('settings.appPrefs.location')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

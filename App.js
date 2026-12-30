import { useCallback, useEffect } from 'react';
import { LogBox, View } from 'react-native';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// FONTS
import {
  FiraSans_400Regular,
  FiraSans_600SemiBold,
  FiraSans_700Bold,
} from '@expo-google-fonts/fira-sans';
import { Varela_400Regular } from '@expo-google-fonts/varela';
import { VarelaRound_400Regular } from '@expo-google-fonts/varela-round';
import { useFonts } from 'expo-font';

// SPLASH
import * as SplashScreen from 'expo-splash-screen';

// NAVIGATION
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// NAVIGATION — custom tab bar (Direction A: floating glass capsule)
import FloatingTabBar from './components/navigation/FloatingTabBar';

// STORE
import { configureStore } from '@reduxjs/toolkit';
import { Provider, useDispatch } from 'react-redux';
import { loadCatalog } from './modules/catalogLoad';
import { installDevWarningFilter } from './modules/devWarnings';
import { navigationRef, onNavigationReady } from './modules/navigationRef';
import { restoreSession } from './modules/session';
import { setupI18n } from './i18n';
import { ThemeProvider } from './contexts/ThemeProvider';
import ThemedStatusBar from './components/ThemedStatusBar';
import SessionExpiryHandler from './components/session/SessionExpiryHandler';
import AuthGateProvider from './contexts/AuthGateProvider';
import CommentSheetProvider from './contexts/CommentSheetProvider';
import ToastProvider from './contexts/ToastProvider';

// SCREENS
import AddRecipeScreen from './screens/AddRecipeScreen';
import CommentScreen from './screens/CommentScreen';
import HomeScreen from './screens/HomeScreen';
import KickoffScreen from './screens/KickoffScreen';
import LoadingScreen from './screens/LoadingScreen';
import LoginScreen from './screens/LoginScreen';
import MoreFeaturesScreen from './screens/MoreFeaturesScreen';
import NotificationsScreen from './screens/NotificationsScreen';
import ProfileScreen from './screens/ProfileScreen';
import PublicProfileScreen from './screens/PublicProfileScreen';
import RecapScreen from './screens/RecapScreen';
import RecipeScreen from './screens/RecipeScreen';
import ResultScreen from './screens/ResultScreen';
import SettingsScreen from './screens/SettingsScreen';
import UserDashboardScreen from './screens/UserDashboardScreen';

// REDUCERS
import appConfig from './reducers/appConfig';
import comment from './reducers/comment';
import follow from './reducers/follow';
import ingredient from './reducers/ingredient';
import locale, { setLocale } from './reducers/locale';
import notifications from './reducers/notifications';
import pantry from './reducers/pantry';
import scan from './reducers/scan';
import picture from './reducers/picture';
import recipe from './reducers/recipe';
import recipeFilters from './reducers/recipeFilters';
import user from './reducers/user';

// Development-only modules: required under __DEV__ so release bundles drop them entirely.
const DevThemeLink = __DEV__ ? require('./components/dev/DevThemeLink').default : null;
const DevGalleryScreen = __DEV__ ? require('./screens/DevGalleryScreen').default : null;

// Keep splash visible until fonts are ready
SplashScreen.preventAutoHideAsync();

// Maestro runs (EXPO_PUBLIC_E2E=1, set for local Maestro runs and by the E2E CI): LogBox toasts cover the bottom
// of the screen, tab bar included. Fatal errors still show their full-screen overlay.
if (__DEV__ && process.env.EXPO_PUBLIC_E2E === '1') {
  LogBox.ignoreAllLogs(true);
}

// Library warnings Cookez cannot fix (list and reasons in modules/devWarnings.js).
if (__DEV__) {
  installDevWarningFilter();
}

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const store = configureStore({
  reducer: {
    user,
    recipe,
    comment,
    ingredient,
    recipeFilters,
    appConfig,
    picture,
    locale,
    notifications,
    follow,
    pantry,
    scan,
  },
});

const TabNavigator = () => {
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="UserDashboard" component={UserDashboardScreen} />
      <Tab.Screen
        name="Kickoff"
        component={KickoffScreen}
        options={{ tabBarStyle: { display: 'none' } }}
      />
      <Tab.Screen name="AddRecipe" component={AddRecipeScreen} />
      <Tab.Screen name="Comment" component={CommentScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
};

const AppContent = ({ onLayout }) => {
  const dispatch = useDispatch();
  useEffect(() => {
    // Hydrate the i18n singleton from AsyncStorage and mirror the
    // resulting mode into the redux locale slice so React subscribers
    // re-render with the right language.
    const bootstrapI18n = async () => {
      try {
        const mode = await setupI18n();
        dispatch(setLocale(mode));
      } catch (error) {
        console.error('Erreur i18n init:', error);
      }
    };

    // The Dashboard catalog, once the session is known: signed in, it leaves
    // out what the saved allergies and diets exclude. Loaded even when the
    // session check fails. The Dashboard joins this request if it mounts first.
    const boot = async () => {
      try {
        await restoreSession(store);
      } finally {
        dispatch(loadCatalog);
      }
    };
    boot();
    bootstrapI18n();
    // dispatch is stable: the startup work still runs once.
  }, [dispatch]);
  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <ThemeProvider>
        <ThemedStatusBar />
        <ToastProvider>
          <SessionExpiryHandler />
          <NavigationContainer ref={navigationRef} onReady={onNavigationReady}>
            <AuthGateProvider>
              {/* The sheets drawn by BottomSheetModal land here, over the screens and
                  their tab bar. */}
              <BottomSheetModalProvider>
                <CommentSheetProvider>
                  {/* Android only, iOS keeps its own push. The default of Android 12 and
                      older zooms both screens, the old one left showing through. */}
                  <Stack.Navigator
                    screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
                  >
                    <Stack.Screen name="Home" component={HomeScreen} />
                    <Stack.Screen name="TabNavigator" component={TabNavigator} />
                    <Stack.Screen name="Login" component={LoginScreen} />
                    <Stack.Screen name="Kickoff" component={KickoffScreen} />
                    <Stack.Screen name="Recap" component={RecapScreen} />
                    <Stack.Screen name="Loading" component={LoadingScreen} />
                    <Stack.Screen name="Result" component={ResultScreen} />
                    <Stack.Screen name="Recipe" component={RecipeScreen} />
                    <Stack.Screen name="MoreFeatures" component={MoreFeaturesScreen} />
                    <Stack.Screen name="Settings" component={SettingsScreen} />
                    <Stack.Screen name="PublicProfile" component={PublicProfileScreen} />
                    <Stack.Screen name="Notifications" component={NotificationsScreen} />
                    {__DEV__ && <Stack.Screen name="DevGallery" component={DevGalleryScreen} />}
                  </Stack.Navigator>
                </CommentSheetProvider>
              </BottomSheetModalProvider>
            </AuthGateProvider>
          </NavigationContainer>
        </ToastProvider>
        {/* Last: Maestro does not see its view under the screens. */}
        {__DEV__ && <DevThemeLink />}
      </ThemeProvider>
    </View>
  );
};

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    FiraSans_400Regular,
    FiraSans_600SemiBold,
    FiraSans_700Bold,
    Varela_400Regular,
    VarelaRound_400Regular,
  });

  // Hide the splash screen only once fonts are ready (or an error occurred)
  const onLayoutRootView = useCallback(async () => {
    if (fontsLoaded || fontError) {
      await SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  // Keep splash visible — return null renders nothing until onLayoutRootView fires
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Provider store={store}>
          <AppContent onLayout={onLayoutRootView} />
        </Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

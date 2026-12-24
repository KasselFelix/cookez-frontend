import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';

import CategoryFilterBar from '../components/dashboard/CategoryFilterBar';
import CommunityRecipeCard from '../components/dashboard/CommunityRecipeCard';
import DashboardSearchBar from '../components/dashboard/DashboardSearchBar';
import {
  DashboardEmpty,
  DashboardLoadError,
  DashboardLoading,
} from '../components/dashboard/DashboardStatus';
import RecentlyViewedSection from '../components/dashboard/RecentlyViewedSection';
import FiltersModal from '../components/FiltersModal';
import StaticScreenStatusBar from '../components/StaticScreenStatusBar';
import { useTheme } from '../contexts/ThemeProvider';
import useCatalogRecipes from '../hooks/useCatalogRecipes';
import useFilteredCatalog from '../hooks/useFilteredCatalog';
import useRecentlyViewed from '../hooks/useRecentlyViewed';
import useRecipeOrigins from '../hooks/useRecipeOrigins';
import useRecipeSearch from '../hooks/useRecipeSearch';
import useTabBarHeight from '../hooks/useTabBarHeight';
import useT from '../i18n/useT';
import { selectCommunityRecipes } from '../modules/dashboardFilters';
import { addRecipe } from '../reducers/recipe';

export default function UserDashboardScreen({ navigation }) {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.value);
  const t = useT();
  const css = useTheme();
  const tabBarHeight = useTabBarHeight();
  const insets = useSafeAreaInsets();

  // The hero header scrolls away with the list: the status bar takes the hero
  // style while the header is behind it, then the theme style over the surface.
  const headerHeight = useRef(0);
  const [isHeaderBehindStatusBar, setIsHeaderBehindStatusBar] = useState(true);
  const handleHeaderLayout = (e) => {
    headerHeight.current = e.nativeEvent.layout.height;
  };
  const handleScroll = (e) => {
    // The clock sits in the middle of the status bar: that line decides.
    const headerBottom = headerHeight.current - e.nativeEvent.contentOffset.y;
    setIsHeaderBehindStatusBar(headerBottom > insets.top / 2);
  };

  // The catalog has its own list in the slice: a ResultScreen search never
  // empties or replaces it.
  const { recipes, isLoading, loadError, reload } = useCatalogRecipes();
  const recentlyViewed = useRecentlyViewed(user?.token);

  const [activeFilter, setActiveFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [requiredTags, setRequiredTags] = useState([]);
  const [excludedTags, setExcludedTags] = useState([]);
  const [requiredOrigins, setRequiredOrigins] = useState([]);
  const [excludedOrigins, setExcludedOrigins] = useState([]);
  const [filtersModalVisible, setFiltersModalVisible] = useState(false);

  const { isSearching, searchResults } = useRecipeSearch(searchQuery);
  // With a tag or origin filter, the list comes from the server, which reaches
  // past the 200 recipes of the catalog. Asked once the panel is closed.
  const filtered = useFilteredCatalog(
    { requiredTags, excludedTags, requiredOrigins, excludedOrigins },
    { paused: filtersModalVisible },
  );
  // The search keeps its own server results, filtered in the app.
  const showFiltered = filtered.isFiltered && !isSearching;

  // Every origin of the database, asked when the panel first opens; the
  // catalog's own origins stand in meanwhile.
  const catalogOrigins = useMemo(
    () => Array.from(new Set(recipes.flatMap((r) => r.origin ?? []))),
    [recipes],
  );
  const selectedOrigins = useMemo(
    () => [...requiredOrigins, ...excludedOrigins],
    [requiredOrigins, excludedOrigins],
  );
  const availableOrigins = useRecipeOrigins({
    active: filtersModalVisible,
    fallback: catalogOrigins,
    selected: selectedOrigins,
  });

  const activeFiltersCount =
    requiredTags.length + excludedTags.length + requiredOrigins.length + excludedOrigins.length;

  const communityRecipes = useMemo(
    () =>
      selectCommunityRecipes(
        isSearching ? searchResults : showFiltered ? filtered.recipes : recipes,
        {
          activeFilter,
          isSearching,
          requiredTags,
          excludedTags,
          requiredOrigins,
          excludedOrigins,
        },
      ),
    [
      recipes,
      showFiltered,
      filtered.recipes,
      activeFilter,
      isSearching,
      searchResults,
      requiredTags,
      excludedTags,
      requiredOrigins,
      excludedOrigins,
    ],
  );

  const navigateToRecipe = useCallback(
    (recipe) => {
      // RecipeScreen reads votes and comments from Redux by _id: a recipe
      // found by the server search may not be in the table yet. addRecipe
      // stores it without adding it to the catalog list.
      const { matchRank, ...stored } = recipe;
      dispatch(addRecipe(stored));
      navigation.navigate('Recipe', { recipe });
    },
    [dispatch, navigation],
  );

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return t('userDashboard.greeting.morning');
    if (hour < 18) return t('userDashboard.greeting.afternoon');
    return t('userDashboard.greeting.evening');
  }, [t]);

  if (recipes.length === 0) {
    if (isLoading) return <DashboardLoading />;
    // Cache cold AND fetch failed.
    if (loadError) return <DashboardLoadError onRetry={reload} />;
    // Loaded, and the database really has no recipe.
    return <DashboardEmpty onAddRecipe={() => navigation.navigate('AddRecipe')} />;
  }

  return (
    <View
      testID="dashboard-screen"
      style={[styles.container, { backgroundColor: css.palette.surface }]}
    >
      <StaticScreenStatusBar
        style={isHeaderBehindStatusBar ? css.heroStatusBarStyle : css.statusBarStyle}
      />
      <ScrollView
        testID="dashboard-scroll"
        style={styles.container}
        contentContainerStyle={{ paddingBottom: tabBarHeight + css.spacing.lg }}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <LinearGradient
          testID="dashboard-header"
          onLayout={handleHeaderLayout}
          colors={css.gradient.hero.colors}
          locations={css.gradient.hero.locations}
          style={[
            styles.headerGradient,
            {
              paddingBottom: css.spacing.lg,
              paddingHorizontal: css.spacing.md,
            },
          ]}
        >
          <Text
            style={{
              fontFamily: css.typography.fontHeading,
              fontSize: css.typography.h2Size,
              lineHeight: css.typography.h2Line,
              color: css.palette.white,
            }}
          >
            {greeting}, {user?.username || t('userDashboard.greeting.fallbackUsername')}
          </Text>
          <Text
            style={{
              fontFamily: css.typography.fontBody,
              fontSize: css.typography.captionSize,
              color: css.palette.secondary200,
              marginTop: css.spacing.xs,
            }}
          >
            {t('userDashboard.greeting.subtitle')}
          </Text>
        </LinearGradient>

        <RecentlyViewedSection recipes={recentlyViewed} onOpen={navigateToRecipe} />

        <DashboardSearchBar
          query={searchQuery}
          onChangeQuery={setSearchQuery}
          activeFiltersCount={activeFiltersCount}
          onOpenFilters={() => setFiltersModalVisible(true)}
        />

        <CategoryFilterBar activeFilter={activeFilter} onSelect={setActiveFilter} />

        <View style={{ marginTop: css.spacing.lg, paddingHorizontal: css.spacing.md }}>
          <Text
            style={{
              fontFamily: css.typography.fontHeading,
              fontSize: css.typography.h3Size,
              color: css.palette.neutral900,
              marginBottom: css.spacing.md,
            }}
          >
            {isSearching
              ? t('userDashboard.searchResults')
              : t(`userDashboard.sectionTitles.${activeFilter.toLowerCase()}`)}
          </Text>

          {showFiltered && filtered.isLoading ? (
            // Never "no recipe" before the server has answered.
            <View style={[styles.filterEmpty, { paddingVertical: css.spacing.xxl }]}>
              <ActivityIndicator
                testID="dashboard-filtered-loading"
                color={css.palette.primary500}
                accessibilityLabel={t('userDashboard.loadingA11y')}
              />
            </View>
          ) : showFiltered && filtered.loadError ? (
            <View style={[styles.filterEmpty, { paddingVertical: css.spacing.xl }]}>
              <Text
                style={{
                  fontFamily: css.typography.fontBody,
                  fontSize: css.typography.bodySize,
                  color: css.palette.neutral500,
                }}
              >
                {t('userDashboard.error.title')}
              </Text>
              <TouchableOpacity
                onPress={filtered.retry}
                accessibilityRole="button"
                accessibilityLabel={t('userDashboard.error.retryA11y')}
                style={[
                  styles.retryButton,
                  { marginTop: css.spacing.sm, paddingHorizontal: css.spacing.lg },
                ]}
              >
                <Text
                  style={[
                    styles.retryText,
                    {
                      fontFamily: css.typography.fontUI,
                      fontSize: css.typography.bodySize,
                      color: css.palette.primary800,
                    },
                  ]}
                >
                  {t('common.retry')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : communityRecipes.length === 0 ? (
            <View style={[styles.filterEmpty, { paddingVertical: css.spacing.xxl }]}>
              <Text
                style={{
                  fontFamily: css.typography.fontBody,
                  fontSize: css.typography.bodySize,
                  color: css.palette.neutral500,
                }}
              >
                {t('userDashboard.emptyFilter')}
              </Text>
            </View>
          ) : (
            communityRecipes.map((item) => (
              <CommunityRecipeCard key={item._id} recipe={item} onOpen={navigateToRecipe} />
            ))
          )}
        </View>
      </ScrollView>

      {/* The list would scroll its text under the clock: a band of the surface
          hides it once the hero, which runs up to the top edge, is gone. */}
      {!isHeaderBehindStatusBar && (
        <View
          testID="dashboard-status-bar-band"
          style={[
            styles.statusBarBand,
            { height: insets.top, backgroundColor: css.palette.surface },
          ]}
        />
      )}

      <FiltersModal
        visible={filtersModalVisible}
        onClose={() => setFiltersModalVisible(false)}
        requiredTags={requiredTags}
        excludedTags={excludedTags}
        setRequiredTags={setRequiredTags}
        setExcludedTags={setExcludedTags}
        requiredOrigins={requiredOrigins}
        excludedOrigins={excludedOrigins}
        setRequiredOrigins={setRequiredOrigins}
        setExcludedOrigins={setExcludedOrigins}
        availableOrigins={availableOrigins}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerGradient: {
    paddingTop: 60,
  },
  statusBarBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'none',
  },
  filterEmpty: {
    alignItems: 'center',
  },
  retryButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  retryText: {
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});

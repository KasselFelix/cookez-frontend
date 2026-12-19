// ProfileScreen — the user's own profile: top bar (preview, share,
// notifications, settings), identity, stats, then four tabs: recipes,
// favorites, the pantry inventory and badges.
//
// The pieces live in components/profile/ and in hooks/ (useProfileTab,
// useUnreadNotifications, useProfileBadges, usePantryInventory); this file
// puts them together and handles the avatar and share actions.

import React, { useMemo, useState } from 'react';
import { Animated, FlatList, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';

import { putUserProfile } from '../modules/recipesApi';
import { profileErrorKey } from '../modules/profileErrors';
import { profileShareMessage } from '../modules/shareLinks';
import { updateUserInStore } from '../reducers/user';
import AvatarPickerModal from '../components/profile/AvatarPickerModal';
import ProfileBadgesTab from '../components/profile/ProfileBadgesTab';
import ProfileIdentityBlock from '../components/profile/ProfileIdentityBlock';
import ProfileRecipeGrid from '../components/profile/ProfileRecipeGrid';
import ProfileStatsRow from '../components/profile/ProfileStatsRow';
import ProfileTabBar from '../components/profile/ProfileTabBar';
import ProfileTopBar from '../components/profile/ProfileTopBar';
import InventoryAddSheet from '../components/inventory/InventoryAddSheet';
import InventoryEmptyState from '../components/inventory/InventoryEmptyState';
import InventoryFilterChips from '../components/inventory/InventoryFilterChips';
import InventoryItemCard from '../components/inventory/InventoryItemCard';
import InventorySearchBar from '../components/inventory/InventorySearchBar';
import InventorySummaryRow from '../components/inventory/InventorySummaryRow';
import { useTheme } from '../contexts/ThemeProvider';
import { useToast } from '../contexts/ToastProvider';
import usePantryInventory from '../hooks/usePantryInventory';
import useProfileBadges from '../hooks/useProfileBadges';
import useProfileTab from '../hooks/useProfileTab';
import useTabBarHeight from '../hooks/useTabBarHeight';
import useUnreadNotifications from '../hooks/useUnreadNotifications';
import useT from '../i18n/useT';
import { useResponsive } from '../styles/responsive';

const TAB_KEYS = ['recipes', 'favorites', 'inventory', 'badges'];

// The fields RecipeScreen reads from a recipe of the user slice.
const recipeParam = (item) => ({
  _id: item._id,
  name: item.name,
  description: item.description,
  ingredients: item.ingredients,
  steps: item.steps,
  votes: item.votes,
  origin: item.origin,
  picture: item.picture,
  date: item.date,
  preparationTime: item.preparationTime,
  difficulty: item.difficulty,
});

export default function ProfileScreen({ navigation, route }) {
  const css = useTheme();
  const t = useT();
  // Errors after the avatar modal or the pantry sheet has closed: toasts.
  const { show: showToast } = useToast();
  const tabBarHeight = useTabBarHeight();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.value);
  const token = user?.token;
  const { gridColumns } = useResponsive();

  const [avatarModalVisible, setAvatarModalVisible] = useState(false);
  const { activeTab, setActiveTab, tabFade } = useProfileTab({ tabs: TAB_KEYS, route, navigation });
  const unread = useUnreadNotifications(token);
  const badges = useProfileBadges(token);
  const inventory = usePantryInventory({
    token,
    onError: (titleKey, error) =>
      showToast(
        error
          ? { type: 'error', title: t(titleKey), message: error }
          : { type: 'error', message: t(titleKey) },
      ),
  });

  const handleImageChange = async (newImage) => {
    setAvatarModalVisible(false);
    try {
      const data = await putUserProfile({ token, updates: { image: newImage } });
      if (data.result) {
        // The back returns `{ result, updated }` with only the changed
        // fields (post-normalisation), dispatched as-is.
        if (data.updated) dispatch(updateUserInStore(data.updated));
      } else {
        showToast({ type: 'error', message: t(profileErrorKey(data.error)) });
      }
    } catch {
      showToast({ type: 'error', message: t('common.networkError') });
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: profileShareMessage(t, user.username),
      });
    } catch {
      // User-cancelled share is not an error worth surfacing.
    }
  };

  const openRecipe = (item) => navigation.navigate('Recipe', { recipe: recipeParam(item) });

  const recipeCount = user?.recipes?.length || 0;
  const favoriteCount = user?.favorites?.length || 0;
  const unlockedBadgesCount = badges.filter((b) => b.unlocked).length;
  const stats = useMemo(
    () => [
      { value: recipeCount, label: t('profile.stats.recipes') },
      { value: favoriteCount, label: t('profile.stats.favorites') },
      { value: '0', label: t('profile.stats.cooked') },
      { value: unlockedBadgesCount, label: t('profile.stats.badges') },
    ],
    [recipeCount, favoriteCount, unlockedBadgesCount, t],
  );

  // Goal-aware identity subtitle; ProfileIdentityBlock falls back to its
  // default subtitle when no goal is set.
  const goalKey = user?.nutritionalGoal;
  const subtitleOverride = goalKey
    ? t(`profile.subtitle.${goalKey}`, { defaultValue: undefined })
    : undefined;

  // Early return must come AFTER hooks (hook ordering safety).
  if (!user || !token) {
    return null;
  }

  const renderTabContent = () => {
    switch (activeTab) {
      case 'recipes':
        return (
          <ProfileRecipeGrid
            data={user.recipes}
            prefix="r"
            emptyLabel={t('profile.empty.recipes')}
            columns={gridColumns}
            onOpen={openRecipe}
          />
        );
      case 'favorites':
        return (
          <ProfileRecipeGrid
            data={user.favorites}
            prefix="f"
            emptyLabel={t('profile.empty.favorites')}
            columns={gridColumns}
            onOpen={openRecipe}
          />
        );
      case 'badges':
      default:
        return <ProfileBadgesTab badges={badges} />;
    }
  };

  // All four tabs share the same FlatList tree so React never remounts the
  // screen scaffolding on a tab change. Only these swap between tabs:
  //   - `data`: the filtered pantry for the inventory, [] for the others;
  //   - the inventory sub-header (summary, search, chips) in the list header;
  //   - ListEmptyComponent: the inventory empty state, or the content of the
  //     three other tabs.
  // Two different return trees used to flash the bare background for
  // ~100 ms on a swap.
  const isInventory = activeTab === 'inventory';

  return (
    <SafeAreaView
      testID="profile-screen"
      style={[styles.container, { backgroundColor: css.palette.surface }]}
      edges={['top']}
    >
      <Animated.View style={{ flex: 1, opacity: tabFade }}>
        <FlatList
          data={isInventory ? inventory.filteredItems : []}
          keyExtractor={(item) => item._id}
          renderItem={({ item }) => (
            <InventoryItemCard
              item={item}
              onEdit={inventory.openEdit}
              onDelete={inventory.deleteItem}
            />
          )}
          ItemSeparatorComponent={() => <View style={{ height: css.spacing.sm }} />}
          ListHeaderComponent={
            <View>
              <ProfileTopBar
                username={user.username}
                unread={unread}
                onPreview={() => navigation.navigate('PublicProfile', { username: user.username })}
                onShare={handleShare}
                onNotifications={() => navigation.navigate('Notifications')}
                onSettings={() => navigation.navigate('Settings')}
              />
              <ProfileIdentityBlock
                user={user}
                editable
                onAvatarPress={() => setAvatarModalVisible(true)}
                subtitleOverride={subtitleOverride}
              />
              <ProfileStatsRow stats={stats} />
              <ProfileTabBar tabs={TAB_KEYS} activeTab={activeTab} onChange={setActiveTab} />
              {isInventory ? (
                <View style={{ paddingTop: css.spacing.md }}>
                  <InventorySummaryRow summary={inventory.summary} />
                  <View style={{ height: css.spacing.sm }} />
                  <InventorySearchBar
                    value={inventory.search}
                    onChange={inventory.setSearch}
                    onAddPress={inventory.openAdd}
                  />
                  <View style={{ height: css.spacing.xs }} />
                  <InventoryFilterChips
                    active={inventory.storageFilter}
                    onChange={inventory.setStorageFilter}
                    categories={inventory.categories}
                  />
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            isInventory ? (
              <InventoryEmptyState onAdd={inventory.openAdd} />
            ) : (
              <View
                style={[
                  styles.tabContent,
                  { paddingTop: css.spacing.md, backgroundColor: 'transparent' },
                ]}
              >
                {renderTabContent()}
              </View>
            )
          }
          contentContainerStyle={{ paddingBottom: tabBarHeight + css.spacing.lg }}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews
          windowSize={7}
          initialNumToRender={8}
        />
      </Animated.View>
      <AvatarPickerModal
        visible={avatarModalVisible}
        onClose={() => setAvatarModalVisible(false)}
        onChoose={handleImageChange}
      />
      <InventoryAddSheet
        bottomSheetRef={inventory.sheetRef}
        initial={inventory.editing}
        onSubmit={inventory.submit}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabContent: {
    height: '100%',
  },
});

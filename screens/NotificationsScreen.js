// NotificationsScreen — chronological feed of in-app events.
//
// API contract:
//   GET /notifications?limit=20&before=<isoDate>
//        Authorization: Bearer <token>
//        → { result, notifications: [...], unread }
//   PATCH /notifications/read
//        Authorization: Bearer <token>
//        body { ids: [string] | 'all' }
//        → { result, unread }
//
// Behavior:
//   - Pull-to-refresh resets pagination (drops `before`).
//   - Infinite scroll fires when the last item enters the viewport.
//   - Tapping a notification navigates to the relevant target and
//     marks the row as read in a single round trip.
//   - The "mark all" header action sends 'all' to /read.
//
// Empty + error states are explicit; the FlatList is never silent.

import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { CheckCheck, ChevronLeft, Trash2 } from 'lucide-react-native';
import { useDispatch, useSelector, useStore } from 'react-redux';

import addressIp from '../modules/addressIp';
import { authHeaders, jsonAuthHeaders } from '../modules/authHeaders';
import { guardSession } from '../modules/sessionExpiry';
import { navigateToProfile } from '../modules/profileNavigation';
import {
  appendNotifications,
  markAllRead,
  markRead,
  removeNotification,
  setNotifications,
  setUnread,
} from '../reducers/notifications';
import NotificationRow from '../components/notifications/NotificationRow';
import ProfileScreenContainer from '../components/profile/ProfileScreenContainer';
import { useTheme } from '../contexts/ThemeProvider';
import useT from '../i18n/useT';

const PAGE_LIMIT = 20;
const OPENS_RECIPE = ['new_recipe', 'comment_reply', 'comment_mention', 'recipe_comment'];

export default function NotificationsScreen({ navigation }) {
  const css = useTheme();
  const t = useT();
  const dispatch = useDispatch();
  const store = useStore();
  const user = useSelector((state) => state.user.value);
  const token = user?.token;
  const { items, hasMore } = useSelector((state) => state.notifications.value);

  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  // An answer that comes once another account has signed in is not for it.
  const isSameSession = useCallback(
    () => store.getState().user.value?.token === token,
    [store, token],
  );

  const fetchPage = useCallback(
    async ({ before, mode }) => {
      if (!token) return;
      // Hermes' URL polyfill is incomplete; build the query string by hand.
      const params = [`limit=${PAGE_LIMIT}`];
      if (before) params.push(`before=${encodeURIComponent(before)}`);
      const url = `${addressIp}/notifications?${params.join('&')}`;

      try {
        const res = await guardSession(
          token,
          fetch(url, {
            headers: authHeaders(token),
          }),
        );
        const data = await res.json();
        if (!isSameSession()) return;
        if (!data.result) {
          setError(data.error || t('common.error'));
          return;
        }

        if (mode === 'append') {
          dispatch(
            appendNotifications({
              items: data.notifications || [],
              hasMore: (data.notifications || []).length >= PAGE_LIMIT,
            }),
          );
        } else {
          dispatch(
            setNotifications({
              items: data.notifications || [],
              unread: typeof data.unread === 'number' ? data.unread : undefined,
              hasMore: (data.notifications || []).length >= PAGE_LIMIT,
            }),
          );
        }
        setError(null);
      } catch {
        setError(t('common.networkError'));
      }
    },
    [token, isSameSession, dispatch, t],
  );

  // Initial load.
  useEffect(() => {
    let cancelled = false;
    if (!token) return;
    setIsLoading(true);
    (async () => {
      await fetchPage({ mode: 'replace' });
      if (!cancelled) setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [token, fetchPage]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await fetchPage({ mode: 'replace' });
    setIsRefreshing(false);
  };

  const onEndReached = async () => {
    if (isLoadingMore || !hasMore || items.length === 0) return;
    const oldest = items[items.length - 1]?.createdAt;
    if (!oldest) return;
    setIsLoadingMore(true);
    await fetchPage({ before: oldest, mode: 'append' });
    setIsLoadingMore(false);
  };

  const sendMarkRead = async (payload) => {
    if (!token) return;
    try {
      const res = await guardSession(
        token,
        fetch(`${addressIp}/notifications/read`, {
          method: 'PATCH',
          headers: jsonAuthHeaders(token),
          body: JSON.stringify({ ids: payload }),
        }),
      );
      const data = await res.json();
      if (!isSameSession()) return;
      if (data.result && typeof data.unread === 'number') {
        dispatch(setUnread(data.unread));
      }
    } catch {
      // Best-effort: optimistic redux update still stands.
    }
  };

  const handleMarkAll = async () => {
    dispatch(markAllRead());
    await sendMarkRead('all');
  };

  // Swipe-to-delete handler. Optimistic remove from Redux + DELETE request;
  // on failure we re-fetch the page so the row reappears (cheaper than
  // keeping a deep clone of the row around for a manual rollback).
  const handleDelete = async (notif) => {
    if (!notif?._id || !token) return;
    dispatch(removeNotification(notif._id));
    try {
      const res = await guardSession(
        token,
        fetch(`${addressIp}/notifications/${notif._id}`, {
          method: 'DELETE',
          headers: authHeaders(token),
        }),
      );
      const data = await res.json();
      if (!isSameSession()) return;
      if (data?.result && typeof data.unread === 'number') {
        dispatch(setUnread(data.unread));
      } else if (!data?.result) {
        fetchPage({ mode: 'replace' });
      }
    } catch {
      fetchPage({ mode: 'replace' });
    }
  };

  // Right swipe action: a full-height red panel with a trash icon. Confirms
  // the delete on press rather than on full-swipe-release to avoid accidental
  // deletes while just exploring the gesture.
  const renderRightActions = (notif) => (
    <TouchableOpacity
      onPress={() => handleDelete(notif)}
      accessibilityRole="button"
      accessibilityLabel={t('notifications.deleteAction')}
      style={[styles.swipeAction, { backgroundColor: css.palette.error }]}
    >
      <Trash2 size={22} color={css.palette.white} />
    </TouchableOpacity>
  );

  const handleTap = async (notif) => {
    if (!notif?._id) return;
    if (!notif.read) {
      dispatch(markRead([notif._id]));
      sendMarkRead([notif._id]);
    }
    // `comment` is null for a new recipe; a comment deleted since opens the recipe
    // as usual.
    if (OPENS_RECIPE.includes(notif.type) && notif.recipe) {
      navigation.navigate('Recipe', { recipe: notif.recipe, commentId: notif.comment });
      return;
    }
    if (notif.type === 'new_follower' && notif.actor?.username) {
      navigateToProfile(navigation, notif.actor.username, user?.username);
      return;
    }
    // Expiry warnings target the Inventory tab inside Profile. We deep-link
    // via the nested-navigator params shape so ProfileScreen can read
    // `route.params.initialTab` and switch its in-screen tab on mount.
    if (notif.type === 'expiry_warning') {
      // `pop`: back to the tabs below this screen, not a second set on top of them.
      navigation.navigate(
        'TabNavigator',
        { screen: 'Profile', params: { initialTab: 'inventory' } },
        { pop: true },
      );
    }
  };

  const renderItem = ({ item }) => (
    <Swipeable
      renderRightActions={() => renderRightActions(item)}
      overshootRight={false}
      friction={2}
    >
      <NotificationRow notif={item} onPress={() => handleTap(item)} />
    </Swipeable>
  );

  const ListEmpty = () => {
    if (isLoading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={css.palette.neutral900} />
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.center}>
          <Text style={{ color: css.palette.neutral700, marginBottom: css.spacing.md }}>
            {error}
          </Text>
          <TouchableOpacity
            onPress={onRefresh}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            style={[
              styles.retryBtn,
              {
                backgroundColor: css.palette.neutral900,
                borderRadius: css.radius.pill,
              },
            ]}
          >
            <Text style={{ color: css.palette.surfaceCard, fontWeight: '600' }}>
              {t('common.retry')}
            </Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={[styles.center, { backgroundColor: css.palette.surface }]}>
        <Text style={{ color: css.palette.neutral700, textAlign: 'center' }}>
          {t('notifications.empty')}
        </Text>
      </View>
    );
  };

  const ListFooter = () => {
    if (!isLoadingMore) return null;
    return (
      <View style={{ paddingVertical: css.spacing.md }}>
        <ActivityIndicator size="small" color={css.palette.neutral500} />
      </View>
    );
  };

  return (
    <ProfileScreenContainer
      scroll={false}
      header={
        <View
          style={[
            styles.header,
            {
              backgroundColor: css.palette.surfaceCard,
              borderBottomColor: css.palette.neutral200,
              paddingVertical: css.spacing.cardGap,
              paddingHorizontal: css.spacing.cardGap,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={8}
            style={styles.headerBtn}
          >
            <ChevronLeft size={22} color={css.palette.neutral900} />
          </TouchableOpacity>
          <Text
            style={[
              styles.headerTitle,
              {
                fontFamily: css.typography.fontHeading,
                fontSize: css.typography.h4Size,
                lineHeight: css.typography.h4Line,
                color: css.palette.neutral900,
              },
            ]}
          >
            {t('notifications.title')}
          </Text>
          <TouchableOpacity
            onPress={handleMarkAll}
            accessibilityRole="button"
            accessibilityLabel={t('notifications.markAllRead')}
            hitSlop={8}
            style={styles.headerBtn}
          >
            <CheckCheck size={20} color={css.palette.neutral900} />
          </TouchableOpacity>
        </View>
      }
    >
      <FlatList
        data={items}
        keyExtractor={(item, idx) => item?._id || `notif-${idx}`}
        renderItem={renderItem}
        ListEmptyComponent={ListEmpty}
        ListFooterComponent={ListFooter}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={css.palette.neutral500}
          />
        }
        onEndReachedThreshold={0.5}
        onEndReached={onEndReached}
        contentContainerStyle={items.length === 0 ? styles.flexFill : null}
      />
    </ProfileScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  headerBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '600',
  },

  flexFill: { flexGrow: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  retryBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeAction: {
    width: 72,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { CircleAlert, MessageCircle } from 'lucide-react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';

import CommentPost from '../components/recipe/CommentPost';
import CommentPostsSkeleton from '../components/recipe/CommentPostsSkeleton';
import { useCommentSheet } from '../contexts/CommentSheetProvider';
import { useTheme } from '../contexts/ThemeProvider';
import useCommentVote from '../hooks/useCommentVote';
import useMyComments from '../hooks/useMyComments';
import useRepliesShown from '../hooks/useRepliesShown';
import useScrollToLine from '../hooks/useScrollToLine';
import useTabBarHeight from '../hooks/useTabBarHeight';
import useT from '../i18n/useT';
import { likesOf, postsOf } from '../modules/commentPosts';
import { navigateToProfile } from '../modules/profileNavigation';

const SORTS = ['recent', 'liked'];

/**
 * CommentScreen — the comments tab
 * What the user wrote, as a feed: one post per recipe, their reviews under it,
 * each with the replies it got. It draws them with the components of the
 * threads under a recipe, and writes through the same sheet.
 */
export default function CommentScreen({ navigation }) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const user = useSelector((state) => state.user.value);
  const commentSheet = useCommentSheet();
  const vote = useCommentVote();

  const { comments, hasFailed, isRefreshing, refresh, retry, reload } = useMyComments();
  const [sort, setSort] = useState('recent');
  const posts = postsOf(comments ?? [], sort);
  const threads = posts.flatMap((post) => post.threads);

  // The reply just published, until the screen has gone to it.
  const [publishedId, setPublishedId] = useState(null);
  const { repliesShown, showReplies, hideReplies } = useRepliesShown(threads, publishedId);
  const scrollY = useSharedValue(0);
  const { scrollView, scrollToLine } = useScrollToLine({
    scrollY,
    top: 0,
    // The list starts under the status bar.
    bottom: insets.top + tabBarHeight,
  });

  const openProfile = (username) => navigateToProfile(navigation, username, user.username);

  const renderPost = ({ item: post }) => {
    const { _id: recipeId, name, image, author } = post.recipe;
    const openRecipe = (commentId) => {
      const recipe = { _id: recipeId, name, picture: image, author };
      navigation.navigate('Recipe', { recipe, commentId });
    };
    const sheetFor = (comment) => ({
      recipeId,
      comment,
      onPublished: ({ _id }) => setPublishedId(_id),
      onGone: reload,
    });
    return (
      <CommentPost
        post={post}
        user={user}
        repliesShown={repliesShown}
        onShowReplies={showReplies}
        onHideReplies={hideReplies}
        onOpenRecipe={() => openRecipe()}
        onOpenProfile={openProfile}
        onOpenComment={({ _id }) => openRecipe(_id)}
        onVote={(comment, direction) => vote(recipeId, comment, direction)}
        onReply={(comment) => commentSheet.current?.reply(sheetFor(comment))}
        onOpenMenu={(comment, replyCount) =>
          commentSheet.current?.openMenu({ ...sheetFor(comment), replyCount })
        }
        revealId={publishedId}
        onReveal={(line) => {
          setPublishedId(null);
          scrollToLine(line);
        }}
      />
    );
  };

  const sortPill = (key) => {
    const label = t(`commentHub.sort.${key}`);
    const isChosen = sort === key;
    return (
      <Pressable
        key={key}
        testID={`comment-sort-${key}`}
        style={styles.sort}
        onPress={() => setSort(key)}
        accessibilityRole="button"
        accessibilityState={{ selected: isChosen }}
        accessibilityLabel={t('commentHub.sort.a11y', { label })}
      >
        {/* A new view for each state: on Android, a background given to this one
            once drawn had square corners. */}
        <View
          key={isChosen ? 'chosen' : 'other'}
          style={[styles.sortPill, isChosen && styles.sortChosen]}
        >
          <Text style={[styles.sortText, isChosen && styles.sortTextChosen]}>{label}</Text>
        </View>
      </Pressable>
    );
  };

  const header = (
    <View style={styles.header}>
      <Text style={styles.title} accessibilityRole="header">
        {t('commentHub.title')}
      </Text>
      {posts.length > 0 ? (
        <>
          <Text style={styles.counts}>
            {t('commentHub.reviews', { count: threads.length })} ·{' '}
            {t('commentHub.likes', { count: likesOf(comments) })}
          </Text>
          <View style={styles.sorts}>{SORTS.map(sortPill)}</View>
        </>
      ) : null}
    </View>
  );

  const notice = ({ Icon, title, body, action, onAction }) => (
    <View style={styles.notice}>
      <Icon size={48} strokeWidth={1.5} color={css.palette.neutral500} />
      <Text style={styles.noticeTitle}>{title}</Text>
      {body ? <Text style={styles.noticeBody}>{body}</Text> : null}
      <Pressable style={styles.noticeButton} onPress={onAction} accessibilityRole="button">
        <Text style={styles.noticeAction}>{action}</Text>
      </Pressable>
    </View>
  );

  const nothing = () => {
    if (hasFailed) {
      return notice({
        Icon: CircleAlert,
        title: t('commentHub.loadFailed'),
        action: t('common.retry'),
        onAction: retry,
      });
    }
    if (!comments) return <CommentPostsSkeleton />;
    return notice({
      Icon: MessageCircle,
      title: t('commentHub.emptyTitle'),
      body: t('commentHub.emptyBody'),
      action: t('commentHub.explore'),
      onAction: () => navigation.navigate('UserDashboard'),
    });
  };

  return (
    <View testID="comment-screen" style={[styles.screen, { paddingTop: insets.top }]}>
      <FlatList
        ref={scrollView}
        testID="comment-list"
        data={posts}
        keyExtractor={(post) => String(post.recipe._id)}
        renderItem={renderPost}
        ListHeaderComponent={header}
        ListEmptyComponent={nothing()}
        contentContainerStyle={[styles.list, { paddingBottom: tabBarHeight }]}
        showsVerticalScrollIndicator={false}
        onScroll={(event) => scrollY.set(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor={css.surface.commentLink}
          />
        }
      />
    </View>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: css.palette.surface,
    },
    list: {
      flexGrow: 1,
    },
    header: {
      paddingTop: css.spacing.lg,
      paddingBottom: css.spacing.sm,
      paddingHorizontal: css.spacing.md,
    },
    title: {
      fontFamily: css.typography.fontDisplay,
      fontSize: css.typography.h1Size,
      lineHeight: css.typography.h1Line,
      color: css.palette.neutral900,
    },
    counts: {
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.palette.neutral700,
    },
    sorts: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: css.spacing.sm,
      marginTop: css.spacing.sm,
    },
    // The pill is lower than what a finger needs.
    sort: {
      minHeight: 48,
      justifyContent: 'center',
    },
    sortPill: {
      paddingVertical: css.spacing.sm,
      paddingHorizontal: css.spacing.md,
      borderRadius: css.radius.pill,
    },
    sortChosen: {
      backgroundColor: css.flow.actionBg,
    },
    sortText: {
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.palette.neutral700,
    },
    sortTextChosen: {
      color: css.flow.actionText,
    },
    notice: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: css.spacing.xl,
    },
    noticeTitle: {
      marginTop: css.spacing.md,
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h3Size,
      lineHeight: css.typography.h3Line,
      color: css.palette.neutral900,
      textAlign: 'center',
    },
    noticeBody: {
      marginTop: css.spacing.sm,
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.palette.neutral700,
      textAlign: 'center',
    },
    noticeButton: {
      minHeight: 52,
      justifyContent: 'center',
      marginTop: css.spacing.lg,
      paddingHorizontal: css.spacing.xl,
      borderRadius: css.radius.pill,
      backgroundColor: css.flow.actionBg,
    },
    noticeAction: {
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.flow.actionText,
    },
  });

import React, { useEffect, useEffectEvent, useRef } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrowRight, Ellipsis, ThumbsDown, ThumbsUp } from 'lucide-react-native';
import { useSelector } from 'react-redux';

import UserAvatar from '../profile/UserAvatar';
import { useTheme } from '../../contexts/ThemeProvider';
import { resolveLocale } from '../../i18n';
import useT from '../../i18n/useT';
import { commentCounts, userCommentVote } from '../../modules/commentVotes';
import { mentionParts } from '../../modules/mentions';
import { timeAgo } from '../../modules/timeAgo';
import { MAIN, REPLY } from './commentGeometry';

// The photo and the name open the same profile: 48 on the photo, whatever its
// size, and what the line leaves free around the name.
const PHOTO_SLOP = {
  main: { top: 4, bottom: 4, left: 4, right: 4 },
  reply: { top: 8, bottom: 12, left: 10, right: 10 },
};
const NAME_SLOP = { top: 8, bottom: 8 };
const MENU_ICON = 20;

/**
 * CommentCard
 * One comment, main or reply: who speaks, the message, then the actions. It
 * draws what it is given; the calls to the API are the caller's. An answer drawn
 * as a main line, out of its thread, says whom it answers above its message.
 *
 * @param {{
 *   comment: object,
 *   user: object,
 *   isReply?: boolean,
 *   onOpenProfile: (username: string) => void,
 *   onVote: (comment: object, direction: 'up' | 'down') => void,
 *   onReply?: (comment: object) => void,
 *   onOpenMenu?: (comment: object) => void,
 *   onPress?: () => void,
 *   onReveal?: (line: object) => void,
 * }} props `comment` as the API sends it, votes in either shape
 *   (modules/commentVotes.js); `user` is `state.user.value`; the menu is on my
 *   own comments only; `onPress`: a touch anywhere but on a button; `onReveal`, for the comment to bring on screen: is given
 *   its line, once there
 */
export default function CommentCard({
  comment,
  user,
  isReply = false,
  onOpenProfile,
  onVote,
  onReply,
  onOpenMenu,
  onPress,
  onReveal,
}) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();
  const line = useRef(null);
  const isRevealed = Boolean(onReveal);
  const reveal = useEffectEvent(() => onReveal(line.current));
  useEffect(() => {
    if (isRevealed) reveal();
  }, [isRevealed]);
  const lang = resolveLocale(useSelector((state) => state?.locale?.value?.lang ?? 'system'));

  const { username, replyTo } = comment;
  const isAlone = !isReply && comment.parent != null;
  const answered = isAlone ? (replyTo ?? comment.parentUsername) : null;
  const counts = commentCounts(comment);
  const myVote = userCommentVote(comment, user);
  // My photo as my profile shows it, even if I changed it since this list was
  // loaded.
  const image = (username === user?.username && user?.image) || comment.avatar;
  // A server older than the replies sends no `parent`: it would take the reply
  // as a new comment.
  const canReply = Boolean(onReply) && comment.parent !== undefined;
  const hasMenu = Boolean(onOpenMenu) && Boolean(user?.username) && username === user.username;

  const nameLink = (name) => (
    <Pressable
      style={styles.nameLink}
      onPress={() => onOpenProfile(name)}
      hitSlop={NAME_SLOP}
      accessibilityRole="button"
      accessibilityLabel={t('comments.openProfile', { username: name })}
    >
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
    </Pressable>
  );

  const voteButton = (direction, count, Icon) => {
    const selected = myVote === direction;
    const color = selected ? css.surface.commentLink : css.palette.neutral700;
    return (
      <TouchableOpacity
        style={styles.action}
        onPress={() => onVote(comment, direction)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={t(`comments.${direction}vote`, { count })}
        accessibilityState={{ selected }}
      >
        <Icon size={18} strokeWidth={1.75} color={color} fill={selected ? color : 'none'} />
        <Text style={[styles.actionText, selected && styles.selectedCount]}>{count}</Text>
      </TouchableOpacity>
    );
  };

  // Not one element for a screen reader, which would hide the buttons: the
  // message says that it can be opened.
  const Row = onPress ? Pressable : View;
  return (
    <Row
      ref={line}
      testID={`comment-${comment._id}`}
      style={[styles.row, isReply && styles.replyRow]}
      {...(onPress && { onPress, accessible: false })}
    >
      {/* The name next to it is the same button for a screen reader. */}
      <Pressable
        testID={`comment-photo-${comment._id}`}
        onPress={() => onOpenProfile(username)}
        hitSlop={isReply ? PHOTO_SLOP.reply : PHOTO_SLOP.main}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <UserAvatar username={username} image={image} size={isReply ? REPLY.photo : MAIN.photo} />
      </Pressable>

      <View style={styles.body}>
        <View
          style={[styles.header, isReply && styles.replyHeader, hasMenu && styles.headerBesideMenu]}
        >
          {nameLink(username)}
          {replyTo && !isAlone ? (
            <>
              <View accessible accessibilityLabel={t('comments.answers')}>
                <ArrowRight size={14} color={css.palette.neutral700} />
              </View>
              {nameLink(replyTo)}
            </>
          ) : null}
          <Text style={styles.date}>{timeAgo(comment.date, lang)}</Text>
        </View>

        {answered ? (
          <Pressable
            style={styles.answered}
            onPress={() => onOpenProfile(answered)}
            hitSlop={NAME_SLOP}
            accessibilityRole="button"
          >
            <Text style={styles.answeredText}>
              {t('comments.inReplyTo')} <Text style={styles.answeredName}>@{answered}</Text>
            </Text>
          </Pressable>
        ) : null}

        <Text
          style={[styles.message, isReply && styles.replyMessage]}
          onPress={onPress}
          suppressHighlighting
          accessibilityRole={onPress && 'button'}
          accessibilityHint={onPress && t('comments.openRecipe')}
        >
          {mentionParts(comment.message, comment.mentions).map((part, index) =>
            part.username ? (
              <Text
                key={index}
                style={styles.mention}
                onPress={() => onOpenProfile(part.username)}
                accessibilityRole="link"
              >
                {part.text}
              </Text>
            ) : (
              part.text
            ),
          )}
        </Text>

        <View style={styles.actions}>
          {voteButton('up', counts.up, ThumbsUp)}
          {voteButton('down', counts.down, ThumbsDown)}
          {canReply ? (
            <TouchableOpacity
              testID="comment-reply"
              style={styles.action}
              onPress={() => onReply(comment)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={t('comments.replyTo', { username })}
            >
              <Text style={styles.actionText}>{t('comments.reply')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {hasMenu ? (
        <TouchableOpacity
          testID="comment-menu"
          style={[styles.menu, isReply && styles.replyMenu]}
          onPress={() => onOpenMenu(comment)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('comments.options')}
        >
          <Ellipsis size={MENU_ICON} color={css.palette.neutral700} />
        </TouchableOpacity>
      ) : null}
    </Row>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    // flex-start: stretched, the photo would open a profile from the whole margin
    // under it.
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: MAIN.gap,
      paddingTop: MAIN.top,
    },
    replyRow: {
      gap: REPLY.gap,
      paddingTop: REPLY.top,
    },
    body: {
      flex: 1,
    },
    // Wraps: two long names push the date to the next line.
    header: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 6,
    },
    // The first line of a reply stands level with its photo.
    replyHeader: {
      minHeight: REPLY.photo,
      alignContent: 'center',
    },
    headerBesideMenu: {
      paddingRight: 32,
    },
    // Its icon stands level with the name, and with the right edge of the
    // message: the padding brings it there, inside a target of 48.
    menu: {
      position: 'absolute',
      top: 2,
      right: (MENU_ICON - 48) / 2,
      width: 48,
      height: 48,
      paddingTop: 14,
      alignItems: 'center',
    },
    replyMenu: {
      top: 0,
      paddingTop: 12,
    },
    nameLink: {
      flexShrink: 1,
    },
    name: {
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h5Size,
      lineHeight: css.typography.h5Line,
      color: css.surface.commentInk,
    },
    date: {
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.captionSize,
      lineHeight: css.typography.captionLine,
      color: css.palette.neutral700,
    },
    answered: {
      alignSelf: 'flex-start',
      marginTop: 2,
    },
    answeredText: {
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.palette.neutral700,
    },
    answeredName: {
      fontFamily: css.typography.fontHeading,
      color: css.surface.commentLink,
    },
    message: {
      marginTop: 2,
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.surface.commentInk,
    },
    mention: {
      color: css.surface.commentLink,
    },
    replyMessage: {
      marginTop: 0,
    },
    // Moved left by the padding of a button: the first icon stands under the
    // first letter of the message.
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: css.spacing.sm,
      marginLeft: -css.spacing.sm,
      marginTop: -2,
    },
    action: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minWidth: 48,
      minHeight: 48,
      paddingHorizontal: css.spacing.sm,
    },
    actionText: {
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.palette.neutral700,
    },
    selectedCount: {
      fontFamily: css.typography.fontHeading,
      color: css.surface.commentLink,
    },
  });

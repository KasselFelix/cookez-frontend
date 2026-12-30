import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';

import { useTheme } from '../../contexts/ThemeProvider';
import useT from '../../i18n/useT';
import { PAGE_SIZE } from '../../modules/commentThreads';
import CommentCard from './CommentCard';
import { LINE, LINE_GAP, LINE_LEFT, MAIN, REPLY } from './commentGeometry';

/**
 * CommentThread
 * A main comment with its replies folded under it, then shown ten by ten, and
 * the line that links them to it.
 *
 * @param {{
 *   thread: import('../../modules/commentThreads').Thread,
 *   user: object,
 *   repliesShown?: number,
 *   onShowReplies: () => void,
 *   onHideReplies: () => void,
 *   onOpenProfile: (username: string) => void,
 *   onVote: (comment: object, direction: 'up' | 'down') => void,
 *   onReply?: (comment: object) => void,
 *   onOpenMenu?: (comment: object, replyCount: number) => void,
 *   onOpenComment?: (comment: object) => void,
 *   revealId?: string | null,
 *   onReveal?: (line: object) => void,
 * }} props `repliesShown`: 0 while the thread is folded; `replyCount`: how many
 *   replies would go with the comment; `onOpenComment`: a touch on a comment, beside
 *   its buttons; `onReveal` is given the line of the
 *   comment `revealId`
 */
export default function CommentThread({
  thread,
  user,
  repliesShown = 0,
  onShowReplies,
  onHideReplies,
  onOpenProfile,
  onVote,
  onReply,
  onOpenMenu,
  onOpenComment,
  revealId = null,
  onReveal,
}) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();

  const { comment, replies } = thread;
  const visible = replies.slice(0, repliesShown);
  const hidden = replies.length - visible.length;
  const isOpen = visible.length > 0;
  const isToReveal = ({ _id }) => revealId != null && String(_id) === String(revealId);
  const row = (shown) => ({
    comment: shown,
    user,
    onOpenProfile,
    onVote,
    onReply,
    onPress: onOpenComment && (() => onOpenComment(shown)),
    onReveal: isToReveal(shown) ? onReveal : undefined,
  });
  const main = (
    <CommentCard
      onOpenMenu={onOpenMenu && (() => onOpenMenu(comment, replies.length))}
      {...row(comment)}
    />
  );

  const toggle = (label, Icon, onPress) => (
    <TouchableOpacity
      testID="comments-toggle"
      style={styles.toggle}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded: isOpen }}
    >
      <View style={styles.toggleLine}>
        <View style={[styles.curve, styles.curveToLabel]} />
        <Text style={styles.toggleText}>{label}</Text>
        <Icon size={18} color={css.surface.commentLink} />
      </View>
    </TouchableOpacity>
  );

  if (replies.length === 0) return main;

  return (
    <View>
      <View style={styles.line} />
      {main}
      <View style={styles.replies}>
        {visible.map((reply) => (
          <View key={reply._id}>
            <View style={[styles.curve, styles.curveToPhoto]} />
            <CommentCard
              isReply
              onOpenMenu={onOpenMenu && (() => onOpenMenu(reply, 0))}
              {...row(reply)}
            />
          </View>
        ))}
        {hidden > 0
          ? toggle(
              isOpen
                ? t('comments.showMoreReplies', { count: Math.min(hidden, PAGE_SIZE) })
                : t('comments.showReplies', { count: hidden }),
              ChevronDown,
              onShowReplies,
            )
          : null}
        {isOpen
          ? toggle(t('comments.hideReplies', { count: replies.length }), ChevronUp, onHideReplies)
          : null}
      </View>
    </View>
  );
}

const TOUCH = 48;
// The replies start where the message of the main comment does.
const REPLIES_LEFT = MAIN.photo + MAIN.gap;
const CURVE = { width: 28, height: 30, radius: 14 };

const makeStyles = (css) =>
  StyleSheet.create({
    // From the main photo to the last button, whose curve takes over.
    line: {
      position: 'absolute',
      left: LINE_LEFT,
      top: MAIN.top + MAIN.photo + LINE_GAP,
      bottom: TOUCH,
      width: LINE,
      backgroundColor: css.border.default,
    },
    replies: {
      marginLeft: REPLIES_LEFT,
    },
    // Taller than its bend, so its straight part lies on the line.
    curve: {
      position: 'absolute',
      left: LINE_LEFT - REPLIES_LEFT,
      width: CURVE.width,
      height: CURVE.height,
      borderColor: css.border.default,
      borderLeftWidth: LINE,
      borderBottomWidth: LINE,
      borderBottomLeftRadius: CURVE.radius,
    },
    curveToPhoto: {
      top: REPLY.top + REPLY.photo / 2 + LINE / 2 - CURVE.height,
    },
    curveToLabel: {
      bottom: '50%',
      marginBottom: -LINE / 2,
    },
    toggle: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
      minHeight: TOUCH,
      marginTop: css.spacing.sm,
      paddingTop: css.spacing.xs,
    },
    toggleLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: css.spacing.xs,
    },
    toggleText: {
      flexShrink: 1,
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.surface.commentLink,
    },
  });

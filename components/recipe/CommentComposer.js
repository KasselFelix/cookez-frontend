import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import InlineMessage from '../feedback/InlineMessage';
import UserAvatar from '../profile/UserAvatar';
import { useTheme } from '../../contexts/ThemeProvider';
import useFollowing from '../../hooks/useFollowing';
import useKeyboardShown from '../../hooks/useKeyboardShown';
import useT from '../../i18n/useT';
import { accountsToMention, mentionAt, putMention } from '../../modules/mentions';
import MentionSuggestions from './MentionSuggestions';
import { REPLY } from './commentGeometry';

/** The most the server takes. */
export const MAX_LENGTH = 500;
const LINES = 3;

/**
 * CommentComposer
 * What the sheet of the comments shows to write one, answer one or edit one's
 * own. It holds the text while it is typed; sending it is the sheet's. While a
 * mention is typed, the accounts to choose from take the place of its title.
 *
 * @param {{
 *   view: 'write' | 'reply' | 'edit',
 *   comment?: object,
 *   initialText: string,
 *   isSending?: boolean,
 *   error?: string | null,
 *   onChange: (text: string) => void,
 *   onSend: (message: string) => void,
 *   onClose: () => void,
 * }} props `comment`: the one answered or edited; `error`: why the last
 *   attempt failed
 */
export default function CommentComposer({
  view,
  comment,
  initialText,
  isSending = false,
  error = null,
  onChange,
  onSend,
  onClose,
}) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();
  const insets = useSafeAreaInsets();
  const isKeyboardShown = useKeyboardShown();
  // The field follows the text size of the phone, up to a point: the button must
  // stay above the keyboard, and the field scrolls.
  const scale = Math.min(useWindowDimensions().fontScale, 1.5);
  const [text, setText] = useState(initialText);
  const [isFocused, setIsFocused] = useState(false);
  const [cursor, setCursor] = useState(initialText.length);
  // Where to put the cursor, once: kept, it would hold it there under the finger.
  const [selection, setSelection] = useState(undefined);
  // A text given back may end with a mention: it is not being typed.
  const [isTyping, setIsTyping] = useState(false);

  const mention = isTyping && !isSending ? mentionAt(text, cursor) : null;
  const following = useFollowing(mention !== null);
  const suggestions = mention
    ? accountsToMention(following, mention.typed).filter(
        ({ username }) => putMention(text, mention, username).text.length <= MAX_LENGTH,
      )
    : [];
  const isMentioning = suggestions.length > 0;

  const change = (next) => {
    setText(next);
    onChange(next);
  };
  const pick = (username) => {
    const next = putMention(text, mention, username);
    change(next.text);
    setCursor(next.cursor);
    setSelection({ start: next.cursor, end: next.cursor });
  };

  const message = text.trim();
  const isUnchanged = view === 'edit' && message === comment.message.trim();
  const isEmpty = message === '' || isUnchanged;
  const isReply = view === 'reply';
  const title = isReply
    ? t('comments.replyTo', { username: comment.username })
    : t(`comments.composer.title.${view}`);

  let fieldBorder = isFocused ? css.input.borderColorFocus : css.input.borderColor;
  if (error) fieldBorder = css.palette.error;

  return (
    // The keyboard covers the bar of the phone: no room to leave for it then.
    <View style={{ paddingBottom: 12 + (isKeyboardShown ? 0 : insets.bottom) }}>
      {isMentioning ? (
        <MentionSuggestions accounts={suggestions} onPick={pick} />
      ) : (
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
            {title}
          </Text>
          <TouchableOpacity
            testID="comment-close"
            style={styles.close}
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <X size={22} color={css.palette.neutral700} />
          </TouchableOpacity>
        </View>
      )}

      {isReply && !isMentioning ? (
        <View style={styles.quote}>
          <View style={styles.quoteLine} />
          <UserAvatar username={comment.username} image={comment.avatar} size={REPLY.photo} />
          <Text style={styles.quoteText} numberOfLines={2}>
            {comment.message}
          </Text>
        </View>
      ) : null}

      <BottomSheetTextInput
        testID="comment-field"
        style={[
          styles.field,
          {
            height: LINES * css.typography.bodyLine * scale + 2 * FIELD_PADDING,
            borderColor: fieldBorder,
          },
        ]}
        value={text}
        onChangeText={(next) => {
          // Not `editable`: turning it off would drop the keyboard at each send.
          if (isSending) return;
          setIsTyping(true);
          setSelection(undefined);
          change(next);
        }}
        selection={selection}
        onSelectionChange={({ nativeEvent }) => {
          setCursor(nativeEvent.selection.end);
          setSelection(undefined);
        }}
        autoFocus
        multiline
        maxLength={MAX_LENGTH}
        placeholder={t('comments.composer.placeholder')}
        placeholderTextColor={css.input.placeholderColor}
        cursorColor={css.surface.commentLink}
        selectionColor={css.surface.commentLink}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        accessibilityLabel={title}
      />

      <InlineMessage
        message={error ? `${error} ${t('comments.composer.kept')}` : null}
        style={styles.error}
      />

      <View style={styles.sendRow}>
        <Text style={styles.count}>
          {text.length} / {MAX_LENGTH}
        </Text>
        <TouchableOpacity
          style={[styles.send, isEmpty && styles.sendOff]}
          onPress={() => onSend(message)}
          activeOpacity={0.7}
          disabled={isEmpty || isSending}
          accessibilityRole="button"
          accessibilityLabel={view === 'edit' ? t('common.save') : t('comments.composer.publish')}
          accessibilityState={{ disabled: isEmpty || isSending, busy: isSending }}
        >
          {isSending ? (
            <ActivityIndicator color={css.flow.sheetActionText} />
          ) : (
            <Text style={[styles.sendText, isEmpty && styles.sendTextOff]}>
              {view === 'edit' ? t('common.save') : t('comments.composer.publish')}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const FIELD_PADDING = 12;

const makeStyles = (css) =>
  StyleSheet.create({
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 48,
    },
    title: {
      flex: 1,
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h3Size,
      lineHeight: css.typography.h3Line,
      color: css.palette.neutral900,
    },
    // Moved right: the cross stands under the edge of the field.
    close: {
      width: 48,
      height: 48,
      marginRight: -13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quote: {
      flexDirection: 'row',
      gap: REPLY.gap,
      paddingBottom: 12,
    },
    // From the photo to the field, as in a thread.
    quoteLine: {
      position: 'absolute',
      left: REPLY.photo / 2 - 1,
      top: REPLY.photo + 4,
      bottom: 0,
      width: 2,
      backgroundColor: css.border.default,
    },
    // Android cuts a long text for a narrower ellipsis than the one of this
    // font: without the room on the right, its last dot is clipped.
    quoteText: {
      flex: 1,
      paddingTop: 4,
      paddingRight: 6,
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySmSize,
      lineHeight: css.typography.bodySmLine,
      color: css.palette.neutral700,
    },
    field: {
      paddingVertical: FIELD_PADDING,
      paddingHorizontal: 14,
      borderWidth: css.input.borderWidth,
      borderRadius: css.input.borderRadius,
      backgroundColor: css.input.bg,
      fontFamily: css.input.fontFamily,
      fontSize: css.input.fontSize,
      lineHeight: css.typography.bodyLine,
      color: css.input.textColor,
      textAlignVertical: 'top',
    },
    error: {
      marginTop: css.spacing.sm,
    },
    sendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: css.spacing.sm,
    },
    count: {
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.captionSize,
      lineHeight: css.typography.captionLine,
      color: css.palette.neutral700,
    },
    send: {
      minWidth: 102,
      minHeight: 48,
      paddingHorizontal: css.spacing.lg,
      borderRadius: css.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: css.flow.sheetActionBg,
    },
    sendOff: {
      backgroundColor: css.button.disabledBg,
    },
    sendText: {
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.flow.sheetActionText,
    },
    sendTextOff: {
      color: css.button.disabledText,
    },
  });

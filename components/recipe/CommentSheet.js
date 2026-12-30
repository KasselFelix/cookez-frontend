import React, { useImperativeHandle, useRef, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetHandle,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthGate } from '../../contexts/AuthGateProvider';
import { useTheme } from '../../contexts/ThemeProvider';
import { useToast } from '../../contexts/ToastProvider';
import useSheetBackButton from '../../hooks/useSheetBackButton';
import useT from '../../i18n/useT';
import commentPublisher from '../../modules/commentPublisher';
import { COMMENT_GONE, USER_BANNED, editComment, removeComment } from '../../modules/commentsApi';
import { addCommentToRecipe, deleteComment, updateCommentMessage } from '../../reducers/recipe';
import CommentComposer from './CommentComposer';
import CommentMenu from './CommentMenu';

const logFailure = (action) => (error) => {
  console.error(`Comment ${action} failed`, error);
  return null;
};

// What a text is for: the same comment answered twice gives the same one.
const draftKey = ({ view, recipeId, comment }) => `${view}:${comment?._id ?? recipeId}`;

/**
 * CommentSheet
 * The one sheet of the comments: write one, answer one, edit or delete one's
 * own. The app draws it once, over every screen and the tab bar
 * (contexts/CommentSheetProvider.js), and a screen opens it through its ref:
 *
 *   sheet.current.write({ recipeId, onPublished })
 *   sheet.current.reply({ recipeId, comment, onPublished, onGone })
 *   sheet.current.openMenu({ recipeId, comment, replyCount, onGone })
 *
 * `onPublished(comment)`: the server has it. `onGone()`: the comment answered or
 * edited no longer exists, the list on screen is out of date.
 *
 * The store follows each answer of the server. Closed before that answer, or
 * its recipe left, the sheet loses nothing: a comment sent joins its thread, a
 * refused one is said by a toast, and its text is there when the sheet opens
 * again.
 *
 * @param {{ ref: import('react').Ref<object> }} props
 */
export default function CommentSheet({ ref }) {
  const css = useTheme();
  const styles = makeStyles(css);
  const t = useT();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const store = useStore();
  const { token, username } = useSelector((state) => state.user.value);
  const { requireAuth } = useAuthGate();
  const { show: showToast } = useToast();

  const sheet = useRef(null);
  // What the sheet shows: `view`, `recipeId`, `comment`, `replyCount`, then
  // `text`, `isSending` and `error` of the draft, `opening` its number. Never
  // null: the React Compiler reads the keys that the callbacks below use while
  // rendering, before anything is shown.
  const [shown, setShown] = useState({ view: null });
  const animatedIndex = useSheetBackButton(sheet, shown.opening);
  const openings = useRef(0);
  // For an answer that comes late: what was asked for last, and whether the sheet
  // is still open. It counts as closed as soon as it starts to close.
  const latest = useRef({});
  const isOpen = useRef(false);
  // The texts not published yet, by draftKey(): { text, isSending, error }, and
  // `attempt`, which sends them and remembers the attempts made (attemptFor).
  const drafts = useRef(new Map());

  // Those the app knows of a recipe, from its threads and from the comments tab:
  // either one may be read again without the other.
  const commentsOf = (recipeId) => {
    const { recipe, comment } = store.getState();
    const underRecipe = recipe.value.find(({ _id }) => _id === recipeId)?.comments;
    const inTab = comment.value?.comments
      .filter((mine) => mine.recipe?._id === recipeId)
      .flatMap((mine) => [mine, ...(mine.replies ?? [])]);
    return underRecipe || inTab ? [...(underRecipe ?? []), ...(inTab ?? [])] : undefined;
  };

  // Sent without an answer, a comment may show in the list read again since: the
  // next text is then another comment, not a correction of that one.
  const forgetPublished = (key, recipeId) => {
    const { text, isSending, attempt } = drafts.current.get(key) ?? {};
    if (isSending) return;
    const published = attempt?.findIn?.({ username, comments: commentsOf(recipeId) });
    if (!published) return;
    if (published.message === text) drafts.current.delete(key);
    else drafts.current.set(key, { text });
  };

  const open = (next) => {
    const key = draftKey(next);
    forgetPublished(key, next.recipeId);
    const { text, isSending, error } = {
      text: next.view === 'edit' ? next.comment.message : '',
      ...drafts.current.get(key),
    };
    latest.current = { ...next, key };
    isOpen.current = true;
    openings.current += 1;
    setShown({ ...next, key, text, isSending, error, opening: openings.current });
    sheet.current?.present();
  };
  const close = () => sheet.current?.close();

  const start = (next) => {
    if (!requireAuth('comment')) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    open(next);
  };

  useImperativeHandle(ref, () => ({
    write: (place) => start({ ...place, view: 'write' }),
    reply: (place) => start({ ...place, view: 'reply' }),
    openMenu: (place) => open({ ...place, view: 'menu' }),
  }));

  // A new comment or reply is kept as it is typed, a closed sheet gives it
  // back. An edit left aside is not, the comment is there as it was, unless it
  // was sent and refused.
  const keepTyped = (text) => {
    const { view, key } = shown;
    const draft = drafts.current.get(key);
    if (view !== 'edit' || draft) drafts.current.set(key, { text, attempt: draft?.attempt });
  };

  const reasonOf = (view, data) => {
    if (!data) return t(`comments.composer.networkError.${view}`);
    if (data.error === COMMENT_GONE) return t(`comments.composer.gone.${view}`);
    if (data.error === USER_BANNED) return t('comments.composer.banned');
    return t(`comments.composer.refused.${view}`);
  };

  const attemptFor = ({ view, recipeId, comment }) => {
    if (view === 'edit') {
      return { send: (attempt) => editComment({ ...attempt, commentId: comment._id }) };
    }
    return commentPublisher({ recipeId, target: comment, comments: commentsOf(recipeId) });
  };

  // What an account hears of its comments is not for the next one.
  const isSignedOut = () => store.getState().user.value.token !== token;

  const send = async (text) => {
    const { key, view, recipeId, comment } = shown;
    // Read here and not from `shown`: two quick taps come before it changes.
    const draft = drafts.current.get(key);
    if (draft?.isSending) return;
    const attempt = draft?.attempt ?? attemptFor(shown);
    drafts.current.set(key, { text, attempt, isSending: true });
    setShown((now) => ({ ...now, isSending: true, error: null }));

    const data = await attempt.send({ token, username, message: text }).catch(logFailure(view));

    const isShown = latest.current.key === key;
    // Its recipe may have been left and opened again since: the last one to ask.
    const { onPublished, onGone } = isShown ? latest.current : shown;
    if (data?.result === true) {
      drafts.current.delete(key);
      if (view === 'edit') {
        const { message, mentions } = data.comment;
        dispatch(updateCommentMessage({ recipeId, commentId: comment._id, message, mentions }));
      } else {
        dispatch(addCommentToRecipe({ recipeId, comment: data.comment }));
        onPublished?.(data.comment);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      // `isSending` stays: the button must not publish again while it closes.
      if (isShown) close();
      return;
    }

    if (isSignedOut()) return;
    const error = reasonOf(view, data);
    drafts.current.set(key, { text, attempt, error });
    if (isShown) setShown((now) => ({ ...now, isSending: false, error }));
    if (!isShown || !isOpen.current) showToast({ type: 'error', message: error });
    if (data?.error === COMMENT_GONE) onGone?.();
  };

  const remove = async ({ recipeId, comment }) => {
    const commentId = comment._id;
    const data = await removeComment({ token, commentId }).catch(logFailure('deletion'));
    // Deleted already, from another phone: it leaves this one too.
    if (data?.result === true || data?.error === COMMENT_GONE) {
      dispatch(deleteComment({ recipeId, commentId }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return;
    }
    if (isSignedOut()) return;
    const reason = data ? 'refused' : 'networkError';
    showToast({ type: 'error', message: t(`comments.delete.${reason}`) });
  };

  const confirmRemoval = () => {
    const target = shown;
    close();
    Alert.alert(
      t('comments.delete.title'),
      t('comments.delete.message', { count: target.replyCount ?? 0 }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('comments.delete.action'),
          style: 'destructive',
          onPress: () => remove(target),
        },
      ],
    );
  };

  const content = () => {
    if (!shown.view) return null;
    if (shown.view === 'menu') {
      const { recipeId, comment, onGone } = shown;
      return (
        <CommentMenu
          onEdit={() => open({ view: 'edit', recipeId, comment, onGone })}
          onDelete={confirmRemoval}
        />
      );
    }
    return (
      <CommentComposer
        key={shown.opening}
        view={shown.view}
        comment={shown.comment}
        initialText={shown.text}
        isSending={shown.isSending}
        error={shown.error}
        onChange={keepTyped}
        onSend={send}
        onClose={close}
      />
    );
  };

  const renderBackdrop = (props) => (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      opacity={0.5}
      pressBehavior="close"
      accessibilityLabel={t('common.close')}
      // Blank rather than absent: the library would add its own, in English.
      accessibilityHint=" "
    />
  );

  return (
    <BottomSheetModal
      ref={sheet}
      animatedIndex={animatedIndex}
      onAnimate={(from, to) => {
        isOpen.current = to >= 0;
      }}
      onDismiss={() => {
        isOpen.current = false;
      }}
      // A finger that scrolls the text being typed must not drag the sheet along.
      enableContentPanningGesture={shown.view === 'menu'}
      topInset={insets.top}
      keyboardBlurBehavior="restore"
      // Grouped, its content would be a single element for a screen reader.
      accessible={false}
      backdropComponent={renderBackdrop}
      handleComponent={Handle}
      handleStyle={styles.handle}
      handleIndicatorStyle={styles.handleIndicator}
      backgroundStyle={styles.background}
    >
      {/* It scrolls when the keyboard leaves it too little room: a large text size
          on a small phone. "handled": a tap on a button is not spent on putting
          the keyboard away. */}
      <BottomSheetScrollView
        testID="comment-sheet"
        style={styles.body}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}
      >
        {content()}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

// The cross, the backdrop and the back button close the sheet: a screen reader
// has no use for its handle.
const Handle = (props) => <BottomSheetHandle {...props} accessible={false} />;

const makeStyles = (css) =>
  StyleSheet.create({
    // The colour of the sheet, said again: without the gesture of its content, a
    // tap beside a button goes through a view without a background on Android,
    // down to the backdrop, which closes the sheet.
    body: { backgroundColor: css.palette.surfaceCard },
    background: {
      backgroundColor: css.palette.surfaceCard,
      borderTopLeftRadius: css.radius.card,
      borderTopRightRadius: css.radius.card,
    },
    handle: {
      paddingTop: css.spacing.sm,
      paddingBottom: css.spacing.xs,
    },
    handleIndicator: {
      width: 48,
      height: 4,
      backgroundColor: css.palette.neutral300,
    },
    content: {
      paddingHorizontal: css.spacing.md,
    },
  });

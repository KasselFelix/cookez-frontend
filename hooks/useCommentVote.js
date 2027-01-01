import * as Haptics from 'expo-haptics';
import { useDispatch, useStore } from 'react-redux';

import { useAuthGate } from '../contexts/AuthGateProvider';
import { useToast } from '../contexts/ToastProvider';
import useT from '../i18n/useT';
import { COMMENT_GONE, downvoteComment, upvoteComment } from '../modules/commentsApi';
import { voteFromResponse } from '../modules/commentVotes';
import { deleteComment, updateCommentVotes } from '../reducers/recipe';
import { setCommentVote } from '../reducers/user';

/**
 * Votes on a comment. The counts and the user's own vote come from the server's
 * answer; a vote that fails is said by a toast, and a comment deleted since
 * leaves the screen. A guest gets the invitation to sign up.
 *
 * @returns {(recipeId: string, comment: object, direction: 'up' | 'down') => Promise<void>}
 */
export default function useCommentVote() {
  const store = useStore();
  const dispatch = useDispatch();
  const { requireAuth } = useAuthGate();
  const { show: showToast } = useToast();
  const t = useT();

  return async (recipeId, comment, direction) => {
    if (!requireAuth('comment_vote')) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const commentId = comment._id;
    const { token } = store.getState().user.value;
    const send = direction === 'up' ? upvoteComment : downvoteComment;
    const data = await send({ token, commentId }).catch((error) => {
      console.error('Comment vote failed', error);
      return null;
    });
    // Signed out since: the vote is not the next account's.
    if (store.getState().user.value.token !== token) return;
    if (data?.result !== true) {
      const isGone = data?.error === COMMENT_GONE;
      if (isGone) dispatch(deleteComment({ recipeId, commentId }));
      const refusal = isGone ? 'gone' : 'refused';
      const message = t(`comments.vote.${data ? refusal : 'networkError'}`);
      showToast({ type: 'error', message });
      return;
    }
    dispatch(setCommentVote({ commentId, vote: voteFromResponse(data) }));
    if (data.comment) {
      dispatch(updateCommentVotes({ recipeId, commentId, comment: data.comment }));
    }
  };
}

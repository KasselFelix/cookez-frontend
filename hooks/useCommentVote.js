import * as Haptics from 'expo-haptics';
import { useDispatch, useStore } from 'react-redux';

import { useAuthGate } from '../contexts/AuthGateProvider';
import { downvoteComment, upvoteComment } from '../modules/commentsApi';
import { voteFromResponse } from '../modules/commentVotes';
import { updateCommentVotes } from '../reducers/recipe';
import { setCommentVote } from '../reducers/user';

/**
 * Votes on the comments of a recipe. The counts and the user's own vote come
 * from the server's answer; a guest gets the invitation to sign up.
 *
 * @param {string} recipeId
 * @returns {(comment: object, direction: 'up' | 'down') => Promise<void>}
 */
export default function useCommentVote(recipeId) {
  const store = useStore();
  const dispatch = useDispatch();
  const { requireAuth } = useAuthGate();

  return async (comment, direction) => {
    if (!requireAuth('comment_vote')) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const commentId = comment._id;
    const { token } = store.getState().user.value;
    const send = direction === 'up' ? upvoteComment : downvoteComment;
    const data = await send({ token, commentId }).catch((error) => {
      console.error('Comment vote failed', error);
      return null;
    });
    if (data?.result !== true) return;
    // Signed out since: the vote is not the next account's.
    if (store.getState().user.value.token !== token) return;
    dispatch(setCommentVote({ commentId, vote: voteFromResponse(data) }));
    if (data.comment) {
      dispatch(updateCommentVotes({ recipeId, commentId, comment: data.comment }));
    }
  };
}

import { createSlice } from '@reduxjs/toolkit';

import { commentCounts, withCountsOf } from '../modules/commentVotes';
import {
  addCommentToRecipe,
  deleteComment,
  updateCommentMessage,
  updateCommentVotes,
} from './recipe';

// What the user wrote, for the comments tab, as GET /comments/:username sends
// it: each comment with its recipe and, for a main one, the replies it got. The
// threads under a recipe are in the recipe slice. An action on a comment, from
// either screen, reaches both slices: neither shows what is no longer true.
const initialState = {
  // { username, comments }, or null until they are loaded.
  value: null,
};

// `loadedUps`: what the tab sorts by, so that a vote moves nothing on screen.
const ranked = (comment) => ({ ...comment, loadedUps: commentCounts(comment).up });

// Changes a comment wherever it is: my reply in my own thread is there twice,
// among my comments and among the replies of the main one.
const change = (state, commentId, update) => {
  if (!state.value) return;
  const next = (comment) => (comment._id === commentId ? update(comment) : comment);
  state.value.comments = state.value.comments.map((comment) => {
    const { replies } = comment;
    return next(replies ? { ...comment, replies: replies.map(next) } : comment);
  });
};

export const commentSlice = createSlice({
  name: 'comment',
  initialState,
  reducers: {
    setMyComments: (state, action) => {
      const { username, comments } = action.payload;
      state.value = { username, comments: comments.map(ranked) };
    },
    clearMyComments: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      // The server's answer tells neither the recipe nor whose thread it is:
      // they come from another comment of mine in the same place. Without one,
      // this comment waits for the next load of the tab.
      .addCase(addCommentToRecipe, (state, action) => {
        if (!state.value) return;
        const { recipeId, comment } = action.payload;
        // Read again before it was sent once more, with another text. What it
        // has here only, its recipe above all, stays.
        const { recipe: _recipeId, ...news } = comment;
        change(state, comment._id, (known) => ({ ...known, ...news }));

        const { username, comments } = state.value;
        const parent = comment.parent ?? null;

        const main = comments.find(({ _id }) => _id === parent);
        if (main) {
          const replies = main.replies ?? [];
          if (!replies.some(({ _id }) => _id === comment._id)) main.replies = [...replies, comment];
          return;
        }
        if (comment.username !== username) return;
        if (comments.some(({ _id }) => _id === comment._id)) return;
        const near = comments.find(
          (mine) => mine.recipe?._id === recipeId && (mine.parent ?? null) === parent,
        );
        if (!near) return;
        const { recipe, parentUsername } = near;
        const place = parent ? { recipe, parentUsername } : { recipe, replies: [] };
        comments.push(ranked({ ...comment, ...place }));
      })
      .addCase(updateCommentVotes, (state, action) => {
        const { commentId, comment: voted } = action.payload;
        change(state, commentId, (comment) => withCountsOf(comment, voted));
      })
      .addCase(updateCommentMessage, (state, action) => {
        const { commentId, message, mentions } = action.payload;
        change(state, commentId, (comment) => ({ ...comment, message, mentions }));
      })
      // With its replies, as the server does.
      .addCase(deleteComment, (state, action) => {
        const { commentId } = action.payload;
        if (!state.value || !commentId) return;
        const isLeft = ({ _id, parent }) => _id !== commentId && parent !== commentId;
        state.value.comments = state.value.comments
          .filter(isLeft)
          .map((comment) =>
            comment.replies ? { ...comment, replies: comment.replies.filter(isLeft) } : comment,
          );
      });
  },
});

export const { setMyComments, clearMyComments } = commentSlice.actions;
export default commentSlice.reducer;

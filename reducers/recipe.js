import { createSelector, createSlice } from '@reduxjs/toolkit';
import { commentCounts } from '../modules/commentVotes';

// One table of every recipe the app knows (`value`, looked up by _id by
// RecipeScreen, the comments and Favorites), plus the order of the two lists
// that show them: the Dashboard catalog (GET /recipes/all) and the last
// ResultScreen search (POST /recipes/result). Each list writes its own ids, so
// a search never empties or replaces the Dashboard and a
// recipe opened from the profile never joins the results (point 26).
const initialState = {
  value: [],
  catalogIds: [],
  resultIds: [],
  // When the catalog was last stored (ms): a Dashboard mounted soon after the
  // boot load shows it without asking again (modules/catalogLoad.js).
  catalogLoadedAt: null,
  // Whom the catalog was loaded for (modules/catalogLoad.js, catalogKey): the
  // Dashboard shows it only to that user with those filters.
  catalogKey: null,
};

const isObject = (value) => typeof value === 'object' && value !== null;

// /recipes/all and /recipes/search send ingredient rows with bare ids;
// /recipes/result and /recipes/detail populate them. A thinner copy must not
// undo a richer one already in the table.
const hasPopulatedIngredients = (recipe) =>
  Array.isArray(recipe?.ingredients) &&
  recipe.ingredients.length > 0 &&
  recipe.ingredients.every((row) => isObject(row?.ingredient));

// Comments are the single source of truth for RecipeScreen: a copy that
// carries bare comment ids (or none) must not replace the objects in the table.
const hasCommentObjects = (recipe) =>
  Array.isArray(recipe?.comments) && recipe.comments.every(isObject);

function mergeRecipe(existing, incoming) {
  const merged = { ...existing, ...incoming };
  // `_filtersKey` says whose allergies and diets the rows are marked for
  // (isMarkedFor): it always comes from the copy the rows come from. A marked
  // copy is a full one, even with a row whose ingredient was deleted.
  const isFull = (recipe) =>
    hasPopulatedIngredients(recipe) || typeof recipe?._filtersKey === 'string';
  if (isFull(existing) && !isFull(incoming)) {
    merged.ingredients = existing.ingredients;
    merged._filtersKey = existing._filtersKey;
  } else if (incoming.ingredients) {
    merged._filtersKey = incoming._filtersKey;
  }
  if (merged._filtersKey === undefined) delete merged._filtersKey;
  if (hasCommentObjects(existing) && !hasCommentObjects(incoming)) {
    merged.comments = existing.comments;
  }
  return merged;
}

// Merges each recipe into the table by _id and returns the ids in the given
// order, duplicates dropped. A recipe without _id cannot be listed.
function upsertRecipes(state, recipes) {
  const indexById = new Map(state.value.map((r, i) => [String(r?._id), i]));
  const ids = [];
  const seen = new Set();
  for (const recipe of Array.isArray(recipes) ? recipes : []) {
    if (!recipe?._id) continue;
    const id = String(recipe._id);
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    const index = indexById.get(id);
    if (index === undefined) {
      indexById.set(id, state.value.length);
      state.value.push(recipe);
    } else {
      state.value[index] = mergeRecipe(state.value[index], recipe);
    }
  }
  return ids;
}

export const recipeSlice = createSlice({
  name: 'recipe',
  initialState,
  reducers: {
    // Stores a recipe without listing it (a Dashboard search hit about to
    // be opened, so RecipeScreen finds its votes and comments). A recipe
    // already in the table is left alone: the card that was tapped may
    // hold an older or thinner copy than the table.
    addRecipe: (state, action) => {
      const incoming = action.payload;
      if (!incoming?._id) return;
      const id = String(incoming._id);
      if (!state.value.some((r) => String(r?._id) === id)) state.value.push(incoming);
    },
    // GET /recipes/all: the Dashboard catalog (App.js boot, Dashboard mount).
    setCatalogRecipes: {
      reducer: (state, action) => {
        state.catalogIds = upsertRecipes(state, action.payload);
        state.catalogLoadedAt = action.meta.loadedAt;
        state.catalogKey = action.meta.key;
      },
      prepare: (recipes, key = null) => ({ payload: recipes, meta: { loadedAt: Date.now(), key } }),
    },
    // POST /recipes/result, or its offline cache: the ResultScreen list.
    setResultRecipes: (state, action) => {
      state.resultIds = upsertRecipes(state, action.payload);
    },
    // Full recipe from GET /recipes/detail/:id: merged over the
    // copy already in the table, or stored when the screen that opened it
    // never did (profile tiles, CommentScreen). Listed nowhere.
    setRecipeDetail: (state, action) => {
      upsertRecipes(state, [action.payload]);
    },
    // Recipes a screen lists by its own ids (the filtered Dashboard catalog):
    // merged into the table, so votes and comments stay in one place, and
    // listed nowhere in the slice: the screen keeps their ids.
    storeRecipes: (state, action) => {
      upsertRecipes(state, action.payload);
    },
    removeRecipe: (state, action) => {
      const id = String(action.payload?._id);
      state.value = state.value.filter((e) => String(e._id) !== id);
      state.catalogIds = state.catalogIds.filter((e) => e !== id);
      state.resultIds = state.resultIds.filter((e) => e !== id);
    },
    clearRecipes: () => initialState,
    // updateRecipeVote: (state, action) => {
    //     const recipe = state.value.find((r) => r._id === action.payload._id);
    //     if (recipe) {
    //         recipe.votes = action.payload.votes;
    //     }
    // },
    updateRecipeVote: (state, action) => {
      state.value = state.value.map((r) => {
        if (r._id === action.payload._id) {
          // On retourne une COPIE de la recette avec les nouveaux votes
          return { ...r, votes: action.payload.votes };
        }
        return r;
      });
    },
    addCommentToRecipe: (state, action) => {
      const { recipeId, comment } = action.payload;
      // Stored as sent: modules/commentVotes reads the counts of either shape.
      const safeComment = { ...comment };
      state.value = state.value.map((r) => {
        if (r._id !== recipeId) return r;
        // Dedup by _id: if a comment with this _id already exists, skip the push.
        // Prevents duplicate-key React errors when the same payload is dispatched twice
        // (e.g. fast double-tap on Post, or stale composer state across navigation).
        const existing = (r.comments || []).some(
          (c) => c._id && safeComment._id && c._id === safeComment._id,
        );
        if (existing) return r;
        return { ...r, comments: [...(r.comments || []), safeComment] };
      });
    },
    // `comment` is the comment of a POST /comments/upvote|downvote response,
    // in either shape. The comment keeps its counts only: the
    // user's own vote lives in state.user.value.commentVotes, so the voter
    // lists of the old shape are dropped.
    updateCommentVotes: (state, action) => {
      const { recipeId, commentId, comment: voted } = action.payload;
      const { up: upCount, down: downCount } = commentCounts(voted);

      state.value = state.value.map((recipe) => {
        if (recipe._id !== recipeId) return recipe;
        const updatedComments = (recipe.comments || []).map((comment) => {
          if (comment._id !== commentId) return comment;
          const { up, down, usersAlreadyUpVoted, usersAlreadyDownVoted, ...rest } = comment;
          return { ...rest, upCount, downCount };
        });
        return { ...recipe, comments: updatedComments };
      });
    },
    // Removes a comment by _id, with its replies: the server deletes them too,
    // and names only the comment. recipeId is optional — when missing, scans
    // every recipe (the comment may have been hydrated from
    // GET /comments/:username, which doesn't carry the parent recipe's full
    // payload through the slice).
    deleteComment: (state, action) => {
      const { recipeId, commentId } = action.payload;
      if (!commentId) return;
      state.value = state.value.map((r) => {
        if (recipeId && r._id !== recipeId) return r;
        const filtered = (r.comments || []).filter(
          (c) => c._id !== commentId && c.parent !== commentId,
        );
        if (filtered.length === (r.comments || []).length) return r;
        return { ...r, comments: filtered };
      });
    },
    // Updates only the `message` field of a single comment, immutably.
    // recipeId optional — same scan-all fallback as deleteComment.
    updateCommentMessage: (state, action) => {
      const { recipeId, commentId, message } = action.payload;
      if (!commentId) return;
      state.value = state.value.map((r) => {
        if (recipeId && r._id !== recipeId) return r;
        const comments = r.comments || [];
        let touched = false;
        const updated = comments.map((c) => {
          if (c._id !== commentId) return c;
          touched = true;
          return { ...c, message };
        });
        if (!touched) return r;
        return { ...r, comments: updated };
      });
    },
  },
});

export const {
  addRecipe,
  setCatalogRecipes,
  setResultRecipes,
  setRecipeDetail,
  storeRecipes,
  removeRecipe,
  clearRecipes,
  updateRecipeVote,
  addCommentToRecipe,
  updateCommentVotes,
  deleteComment,
  updateCommentMessage,
} = recipeSlice.actions;

// Each list resolved against the table. Memoized: the same arrays come back
// until the table or the list changes, so screens do not re-render for nothing.
const selectTable = (state) => state.recipe.value;
const pickByIds = (table, ids) => {
  const byId = new Map(table.map((r) => [String(r?._id), r]));
  return (ids ?? []).map((id) => byId.get(id)).filter(Boolean);
};

export const selectCatalogRecipes = createSelector(
  [selectTable, (state) => state.recipe.catalogIds],
  pickByIds,
);

export const selectResultRecipes = createSelector(
  [selectTable, (state) => state.recipe.resultIds],
  pickByIds,
);

// A list a screen keeps itself (`ids`), resolved against the table. Pass the
// same array while it does not change, or the memo is lost.
export const selectRecipesByIds = createSelector([selectTable, (state, ids) => ids], pickByIds);

export default recipeSlice.reducer;

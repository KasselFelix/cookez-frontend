// The recipe slice keeps one table of known
// recipes and two lists of ids: the Dashboard catalog and the ResultScreen
// search. Each writer touches only its own list.

import reducer, {
  addCommentToRecipe,
  addRecipe,
  clearRecipes,
  deleteComment,
  removeRecipe,
  selectCatalogRecipes,
  selectResultRecipes,
  setCatalogRecipes,
  setRecipeDetail,
  setResultRecipes,
  updateCommentVotes,
  updateRecipeVote,
} from '../../reducers/recipe';

const initial = reducer(undefined, { type: '@@INIT' });
const asRoot = (recipe) => ({ recipe });
const names = (recipes) => recipes.map((r) => r.name);

const catalog = [
  {
    _id: 'c1',
    name: 'Golompke',
    ingredients: [{ ingredient: 'i1', quantity: 1 }],
    imageUrl: 'c1.jpg',
  },
  {
    _id: 'c2',
    name: 'Tarte Tatin',
    ingredients: [{ ingredient: 'i2', quantity: 1 }],
    imageUrl: 'c2.jpg',
  },
];

describe('recipe slice', () => {
  it('starts with an empty table and empty lists', () => {
    expect(initial).toEqual({
      value: [],
      catalogIds: [],
      resultIds: [],
      catalogLoadedAt: null,
      catalogKey: null,
    });
  });

  it('stores whom the catalog was loaded for, and clearRecipes forgets it', () => {
    const state = reducer(initial, setCatalogRecipes(catalog, 'anon'));
    expect(state.catalogKey).toBe('anon');
    expect(reducer(state, clearRecipes()).catalogKey).toBeNull();
  });

  it('dates each catalog load, and clearRecipes forgets the date', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1234);
    const state = reducer(initial, setCatalogRecipes(catalog));
    Date.now.mockRestore();
    expect(state.catalogLoadedAt).toBe(1234);
    expect(reducer(state, clearRecipes()).catalogLoadedAt).toBeNull();
  });

  it('a search result never empties or replaces the catalog (point 1)', () => {
    let state = reducer(initial, setCatalogRecipes(catalog));
    state = reducer(state, setResultRecipes([]));
    expect(names(selectCatalogRecipes(asRoot(state)))).toEqual(['Golompke', 'Tarte Tatin']);
    expect(selectResultRecipes(asRoot(state))).toEqual([]);

    state = reducer(
      state,
      setResultRecipes([
        { _id: 'r1', name: 'Apple Salad' },
        { _id: 'c2', name: 'Tarte Tatin' },
      ]),
    );
    expect(names(selectCatalogRecipes(asRoot(state)))).toEqual(['Golompke', 'Tarte Tatin']);
    expect(names(selectResultRecipes(asRoot(state)))).toEqual(['Apple Salad', 'Tarte Tatin']);
  });

  it('a reloaded catalog leaves the results in place', () => {
    let state = reducer(initial, setResultRecipes([{ _id: 'r1', name: 'Apple Salad' }]));
    state = reducer(state, setCatalogRecipes(catalog));
    expect(names(selectResultRecipes(asRoot(state)))).toEqual(['Apple Salad']);
  });

  it('a recipe opened from the profile joins neither list (point 26)', () => {
    let state = reducer(initial, setCatalogRecipes(catalog));
    state = reducer(state, setResultRecipes([{ _id: 'r1', name: 'Apple Salad' }]));
    state = reducer(state, setRecipeDetail({ _id: 'p1', name: 'Profile Pie', comments: [] }));
    state = reducer(state, addRecipe({ _id: 's1', name: 'Search hit' }));

    expect(names(selectCatalogRecipes(asRoot(state)))).toEqual(['Golompke', 'Tarte Tatin']);
    expect(names(selectResultRecipes(asRoot(state)))).toEqual(['Apple Salad']);
    expect(state.value.map((r) => r._id)).toEqual(expect.arrayContaining(['p1', 's1']));
  });

  it('merges a recipe met twice into one entry, without duplicates', () => {
    let state = reducer(initial, setCatalogRecipes([...catalog, catalog[0]]));
    expect(state.catalogIds).toEqual(['c1', 'c2']);
    state = reducer(
      state,
      setResultRecipes([{ _id: 'c1', name: 'Golompke', missingIngredients: ['x'] }]),
    );
    expect(state.value.filter((r) => r._id === 'c1')).toHaveLength(1);
    // The catalog field and the search field live side by side.
    expect(state.value.find((r) => r._id === 'c1')).toMatchObject({
      imageUrl: 'c1.jpg',
      missingIngredients: ['x'],
    });
  });

  it('a catalog copy with bare ingredient ids keeps the populated rows', () => {
    const populated = [{ ingredient: { _id: 'i1', display_name: 'cabbage' }, quantity: 1 }];
    let state = reducer(
      initial,
      setRecipeDetail({ _id: 'c1', name: 'Golompke', ingredients: populated }),
    );
    state = reducer(state, setCatalogRecipes(catalog));
    expect(state.value.find((r) => r._id === 'c1').ingredients).toEqual(populated);
  });

  // `_filtersKey` says which allergies and diets the rows are marked for: it
  // must never describe rows that came from another copy.
  it('the filters key follows the ingredient rows', () => {
    const rows = [{ ingredient: { _id: 'i1' }, blockedByAllergy: true }];
    const deadRows = [{ ingredient: null, name: 'butter', blockedByAllergy: true }];
    const detail = (ingredients) => setRecipeDetail({ _id: 'c1', ingredients, _filtersKey: 'k' });
    const thin = setCatalogRecipes([{ _id: 'c1', ingredients: [{ ingredient: 'i1' }] }]);
    const recipe = (...actions) => actions.reduce(reducer, initial).value[0];

    expect(recipe(detail(rows), thin)).toMatchObject({ ingredients: rows, _filtersKey: 'k' });
    // A row whose ingredient was deleted: the marked rows stay too, or the
    // shopping list of the open recipe would vanish.
    const kept = { ingredients: deadRows, _filtersKey: 'k' };
    expect(recipe(detail(deadRows), thin)).toMatchObject(kept);
    // Full rows the server did not mark take over, without the old key.
    const unmarked = setRecipeDetail({ _id: 'c1', ingredients: [{ ingredient: { _id: 'i1' } }] });
    expect(recipe(detail(rows), unmarked)).not.toHaveProperty('_filtersKey');
    // A copy without rows (profile tile) changes neither.
    expect(recipe(detail(deadRows), setCatalogRecipes([{ _id: 'c1' }]))).toMatchObject({
      ingredients: deadRows,
      _filtersKey: 'k',
    });
  });

  it('a copy with bare comment ids keeps the comment objects', () => {
    const comments = [{ _id: 'k1', message: 'Great' }];
    let state = reducer(initial, setCatalogRecipes([{ _id: 'c1', name: 'Golompke', comments }]));
    state = reducer(state, setResultRecipes([{ _id: 'c1', name: 'Golompke', comments: ['k1'] }]));
    expect(state.value.find((r) => r._id === 'c1').comments).toEqual(comments);
  });

  it('addRecipe leaves a recipe already in the table untouched', () => {
    let state = reducer(
      initial,
      setCatalogRecipes([{ _id: 'c1', name: 'Golompke', votes: [{ note: 5 }] }]),
    );
    state = reducer(state, addRecipe({ _id: 'c1', name: 'Golompke', votes: [] }));
    expect(state.value).toEqual([{ _id: 'c1', name: 'Golompke', votes: [{ note: 5 }] }]);
  });

  it('a vote updates the recipe in both lists at once', () => {
    let state = reducer(initial, setCatalogRecipes(catalog));
    state = reducer(state, setResultRecipes([{ _id: 'c1', name: 'Golompke' }]));
    state = reducer(state, updateRecipeVote({ _id: 'c1', votes: [{ note: 5 }] }));
    expect(selectCatalogRecipes(asRoot(state))[0].votes).toEqual([{ note: 5 }]);
    expect(selectResultRecipes(asRoot(state))[0].votes).toEqual([{ note: 5 }]);
  });

  it('removeRecipe drops it from the table and both lists', () => {
    let state = reducer(initial, setCatalogRecipes(catalog));
    state = reducer(state, setResultRecipes([{ _id: 'c1', name: 'Golompke' }]));
    state = reducer(state, removeRecipe({ _id: 'c1' }));
    expect(state.value.map((r) => r._id)).toEqual(['c2']);
    expect(state.catalogIds).toEqual(['c2']);
    expect(state.resultIds).toEqual([]);
  });

  it('clearRecipes resets everything (logout)', () => {
    let state = reducer(initial, setCatalogRecipes(catalog));
    state = reducer(state, setResultRecipes([{ _id: 'r1' }]));
    expect(reducer(state, clearRecipes())).toEqual(initial);
  });

  it('selectors return the same array while nothing changed', () => {
    const state = reducer(initial, setCatalogRecipes(catalog));
    expect(selectCatalogRecipes(asRoot(state))).toBe(selectCatalogRecipes(asRoot(state)));
  });
});

// A comment keeps its counts only, from either backend shape.
describe('recipe slice comment votes', () => {
  const oldComment = {
    _id: 'k1',
    username: 'chef',
    message: 'Great',
    up: ['u1'],
    down: [],
    usersAlreadyUpVoted: ['alex'],
    usersAlreadyDownVoted: [],
  };
  const withComment = (comment) =>
    reducer(initial, setCatalogRecipes([{ _id: 'c1', name: 'Golompke', comments: [comment] }]));
  const commentOf = (state) => state.value[0].comments[0];

  it.each([
    ['new shape', { _id: 'k1', upCount: 2, downCount: 1 }],
    ['old shape', { _id: 'k1', up: ['u1', 'u2'], down: ['u3'], usersAlreadyUpVoted: ['a', 'b'] }],
  ])('updateCommentVotes stores the counts of the %s, without voter lists', (label, voted) => {
    const state = reducer(
      withComment(oldComment),
      updateCommentVotes({ recipeId: 'c1', commentId: 'k1', comment: voted }),
    );
    expect(commentOf(state)).toEqual({
      _id: 'k1',
      username: 'chef',
      message: 'Great',
      upCount: 2,
      downCount: 1,
    });
  });

  it('updateCommentVotes leaves the other comments alone', () => {
    let state = reducer(
      initial,
      setCatalogRecipes([{ _id: 'c1', comments: [oldComment, { _id: 'k2', upCount: 4 }] }]),
    );
    state = reducer(
      state,
      updateCommentVotes({ recipeId: 'c1', commentId: 'k1', comment: { upCount: 0 } }),
    );
    expect(state.value[0].comments[1]).toEqual({ _id: 'k2', upCount: 4 });
  });

  it('addCommentToRecipe stores the comment as sent, without voter lists', () => {
    let state = reducer(initial, setCatalogRecipes([{ _id: 'c1', comments: [] }]));
    const fresh = { _id: 'k3', username: 'alex', message: 'Yum', upCount: 0, downCount: 0 };
    state = reducer(state, addCommentToRecipe({ recipeId: 'c1', comment: fresh }));
    expect(commentOf(state)).toEqual(fresh);
  });

  // Read again before its answer came: the text sent last wins.
  it('addCommentToRecipe brings a comment already there up to date', () => {
    const there = { _id: 'k3', username: 'alex', message: 'Yum', upCount: 1 };
    const other = { _id: 'k4', message: 'Hi' };
    let state = reducer(initial, setCatalogRecipes([{ _id: 'c1', comments: [there, other] }]));
    const comment = { _id: 'k3', username: 'alex', message: 'Yummy' };
    state = reducer(state, addCommentToRecipe({ recipeId: 'c1', comment }));
    expect(state.value[0].comments).toEqual([{ ...there, message: 'Yummy' }, other]);
  });
});

// The server deletes the replies of a main comment with it and names only the
// comment: the slice removes the whole thread.
describe('recipe slice deleteComment', () => {
  const comments = [
    { _id: 'k1', parent: null },
    { _id: 'r1', parent: 'k1' },
    { _id: 'k2', parent: null },
    { _id: 'r2', parent: 'k1', replyTo: 'alex' },
    { _id: 'r3', parent: 'k2' },
  ];
  const state = reducer(
    initial,
    setCatalogRecipes([
      { _id: 'c1', comments },
      { _id: 'c2', comments: [{ _id: 'k9', parent: null }] },
    ]),
  );
  const left = (next, index = 0) => next.value[index].comments.map((c) => c._id);

  it.each([
    ['with the recipe', { recipeId: 'c1', commentId: 'k1' }],
    ['without the recipe', { commentId: 'k1' }],
  ])('removes a comment and its replies, %s', (_label, payload) => {
    const next = reducer(state, deleteComment(payload));
    expect(left(next)).toEqual(['k2', 'r3']);
    expect(next.value[1]).toBe(state.value[1]);
  });

  it('removes a reply alone, even one that another reply answers', () => {
    const next = reducer(state, deleteComment({ recipeId: 'c1', commentId: 'r1' }));
    expect(left(next)).toEqual(['k1', 'k2', 'r2', 'r3']);
  });

  it('changes nothing for a comment that is not there', () => {
    expect(reducer(state, deleteComment({ recipeId: 'c1', commentId: 'gone' })).value[0]).toBe(
      state.value[0],
    );
  });
});

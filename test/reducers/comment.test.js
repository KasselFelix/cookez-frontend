// What I wrote, for the comments tab: an action on a comment, sent for the
// threads under the recipes, reaches this list too.
import reducer, { clearMyComments, setMyComments } from '../../reducers/comment';
import {
  addCommentToRecipe,
  deleteComment,
  updateCommentMessage,
  updateCommentVotes,
} from '../../reducers/recipe';

const empty = reducer(undefined, { type: '@@INIT' });
const recipe = { _id: 'r1', name: 'Rice bowl' };
const comment = (_id, overrides) => ({
  _id,
  username: 'alex',
  message: _id,
  parent: null,
  upCount: 0,
  downCount: 0,
  ...overrides,
});
const answer = comment('mine-in-main', { parent: 'main', upCount: 1 });
const loaded = () =>
  reducer(
    empty,
    setMyComments({
      username: 'alex',
      comments: [
        comment('main', {
          recipe,
          upCount: 4,
          replies: [comment('theirs', { username: 'ben', parent: 'main' }), answer],
        }),
        { ...answer, recipe },
        comment('away', { recipe, parent: 'far', parentUsername: 'ben' }),
      ],
    }),
  );
const run = (action, state = loaded()) => reducer(state, action).value.comments;
const find = (comments, id) => comments.find(({ _id }) => _id === id);
const ids = (comments) => comments.map(({ _id }) => _id);

describe('comment slice', () => {
  it('keeps whose comments they are, and the likes they had', () => {
    const { username, comments } = loaded().value;
    expect(username).toBe('alex');
    expect(comments.map(({ loadedUps }) => loadedUps)).toEqual([4, 1, 0]);
    expect(reducer(loaded(), clearMyComments())).toEqual(empty);
  });

  it('counts the likes of the old shape', () => {
    const old = { _id: 'c1', username: 'alex', up: ['u1', 'u2'], down: [] };
    const state = reducer(empty, setMyComments({ username: 'alex', comments: [old] }));
    expect(state.value.comments[0].loadedUps).toBe(2);
  });

  it.each([
    ['a comment', addCommentToRecipe({ recipeId: 'r1', comment: comment('new') })],
    ['a vote', updateCommentVotes({ recipeId: 'r1', commentId: 'main', comment: { upCount: 1 } })],
    ['an edit', updateCommentMessage({ recipeId: 'r1', commentId: 'main', message: 'x' })],
    ['a deletion', deleteComment({ recipeId: 'r1', commentId: 'main' })],
  ])('stays empty on %s before it is loaded', (_label, action) => {
    expect(reducer(empty, action)).toEqual(empty);
  });

  describe('a comment published', () => {
    const publish = (added, recipeId = 'r1') =>
      run(addCommentToRecipe({ recipeId, comment: added }));

    it.each(['alex', 'ben'])('puts the answer of %s last in my thread', (username) => {
      const comments = publish(comment('new', { username, parent: 'main' }));
      expect(ids(comments)).toEqual(['main', 'mine-in-main', 'away']);
      expect(ids(comments[0].replies)).toEqual(['theirs', 'mine-in-main', 'new']);
    });

    it('adds it once', () => {
      const comments = publish(answer);
      expect(ids(comments[0].replies)).toEqual(['theirs', 'mine-in-main']);
      expect(ids(publish(comment('main')))).toHaveLength(3);
    });

    // Sent again with another text once the list showed the first attempt.
    it.each(['away', 'mine-in-main'])('corrects the text of one already there: %s', (id) => {
      const known = find(loaded().value.comments, id);
      const { recipe: _recipe, parentUsername: _name, loadedUps: _ups, ...sent } = known;
      const comments = publish({ ...sent, recipe: 'r1', message: 'Better' });
      expect(find(comments, id)).toEqual({ ...known, message: 'Better' });
      const inThread = comments[0].replies.filter(({ _id }) => _id === id);
      expect(inThread.map(({ message }) => message)).toEqual(id === 'away' ? [] : ['Better']);
    });

    it('adds a new review with the recipe of the others', () => {
      const added = find(publish(comment('new', { upCount: 0 })), 'new');
      expect(added).toMatchObject({ recipe, replies: [], loadedUps: 0 });
      expect(added).not.toHaveProperty('parentUsername');
    });

    it('adds another answer in the thread of someone else', () => {
      const added = find(publish(comment('new', { parent: 'far' })), 'new');
      expect(added).toMatchObject({ recipe, parentUsername: 'ben' });
    });

    it.each([
      ['someone else wrote it', comment('new', { username: 'ben' }), 'r1'],
      ['nothing tells its recipe', comment('new'), 'r2'],
      ['nothing tells whose thread it is in', comment('new', { parent: 'unknown' }), 'r1'],
    ])('leaves it to the next load when %s', (_label, added, recipeId) => {
      expect(ids(publish(added, recipeId))).toEqual(['main', 'mine-in-main', 'away']);
    });
  });

  it('counts a vote in both places, without moving anything', () => {
    const comments = run(
      updateCommentVotes({
        recipeId: 'r1',
        commentId: 'mine-in-main',
        comment: { upCount: 2, downCount: 1 },
      }),
    );
    expect(comments[1]).toMatchObject({ upCount: 2, downCount: 1, loadedUps: 1 });
    expect(comments[0].replies[1]).toMatchObject({ upCount: 2, downCount: 1 });
    expect(comments[0].upCount).toBe(4);
  });

  it('changes the text and its mentions in both places', () => {
    const comments = run(
      updateCommentMessage({
        recipeId: 'r1',
        commentId: 'mine-in-main',
        message: 'Better',
        mentions: ['ben'],
      }),
    );
    expect(comments[1]).toMatchObject({ message: 'Better', mentions: ['ben'] });
    expect(comments[0].replies[1].mentions).toEqual(['ben']);
    expect(comments[0].replies.map(({ message }) => message)).toEqual(['theirs', 'Better']);
  });

  it('deletes a reply in both places', () => {
    const comments = run(deleteComment({ recipeId: 'r1', commentId: 'mine-in-main' }));
    expect(ids(comments)).toEqual(['main', 'away']);
    expect(ids(comments[0].replies)).toEqual(['theirs']);
  });

  it.each([
    ['my review', 'main', ['away']],
    ['the comment of someone else that I answered', 'far', ['main', 'mine-in-main']],
  ])('deletes my answers along with %s', (_label, commentId, left) => {
    expect(ids(run(deleteComment({ recipeId: 'r1', commentId })))).toEqual(left);
  });
});

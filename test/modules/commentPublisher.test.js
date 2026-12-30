// Publishes a comment once, whatever became of the attempts before.
import commentPublisher from '../../modules/commentPublisher';
import { makeResponse } from '../mocks/api';

const comment = (_id, overrides = {}) => ({
  _id,
  date: new Date().toISOString(),
  username: 'ana',
  message: 'Great dish',
  parent: null,
  replyTo: null,
  upCount: 0,
  downCount: 0,
  ...overrides,
});
const LOST = 'lost';

// The server: what it holds, and what becomes of its answers. An answer LOST
// leaves the comment on the server and tells nothing to the app. The same
// `submissionId` gives back the comment it published.
function fakeServer({ comments = [] } = {}) {
  const server = { comments, answers: {}, calls: [], submitted: new Map() };
  global.fetch.mockImplementation(async (url, { method = 'GET', body } = {}) => {
    const route = `${method} ${new URL(url).pathname}`;
    const sent = body && JSON.parse(body);
    server.calls.push(sent ? [route, sent] : [route]);
    const answer = server.answers[route];
    if (answer === 'down') throw new TypeError('Network request failed');
    if (answer && answer !== LOST) return makeResponse(answer);

    let given = { result: true, recipe: { _id: 'r1', comments: server.comments }, isLogged: true };
    const submitted = server.submitted.get(sent?.submissionId);
    if (submitted) {
      given = { result: true, comment: server.comments.find(({ _id }) => _id === submitted) };
    } else if (method === 'POST') {
      const target = server.comments.find(({ _id }) => _id === sent.replyTo);
      const thread = target
        ? { parent: target.parent ?? target._id, replyTo: target.parent ? target.username : null }
        : {};
      const added = comment(`new${server.calls.length}`, { message: sent.message, ...thread });
      server.comments = [...server.comments, added];
      server.submitted.set(sent.submissionId, added._id);
      given = { result: true, comment: added };
    }
    if (method === 'PUT') {
      const id = url.split('/').at(-1);
      server.comments = server.comments.map((one) =>
        one._id === id ? { ...one, message: sent.message } : one,
      );
      given = { result: true, comment: { _id: id, message: sent.message, mentions: ['zoe'] } };
    }
    if (answer === LOST) throw new TypeError('Network request failed');
    return makeResponse(given);
  });
  return server;
}

const ADD = 'POST /comments/add';
const READ = 'GET /recipes/detail/r1';
const attempt = (publisher, message = 'Great dish') =>
  publisher.send({ token: 'tok', username: 'ana', message });
const texts = (server) => server.comments.map(({ message }) => message);
const routes = (server) => server.calls.map(([route]) => route);

describe('commentPublisher', () => {
  it('sends a first attempt straight away', async () => {
    const server = fakeServer();
    const data = await attempt(commentPublisher({ recipeId: 'r1' }));
    expect(data).toMatchObject({ result: true, comment: { message: 'Great dish' } });
    const submissionId = expect.stringMatching(/^[\w-]{8,64}$/);
    expect(server.calls).toEqual([[ADD, { message: 'Great dish', recipe: 'r1', submissionId }]]);
  });

  const submissionIds = (server) =>
    server.calls.filter(([route]) => route === ADD).map(([, { submissionId }]) => submissionId);

  it('gives each comment an identifier of its own, the same for all its attempts', async () => {
    const server = fakeServer();
    const publish = commentPublisher({ recipeId: 'r1' });
    server.answers[ADD] = 'down';
    await expect(attempt(publish)).rejects.toThrow();
    server.answers = {};
    await attempt(publish, 'Great dish!');
    await attempt(commentPublisher({ recipeId: 'r1' }));

    const [first, again, other] = submissionIds(server);
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  // The server wrote the first attempt after the reading that did not find it.
  it.each([
    ['the same text', 'Great dish', [ADD, READ, ADD]],
    ['another text', 'Great dish!', [ADD, READ, ADD, 'PUT /comments/update/new1']],
  ])('keeps one comment when the server is late, with %s', async (_label, text, expected) => {
    const server = fakeServer();
    const publish = commentPublisher({ recipeId: 'r1' });
    server.answers[ADD] = LOST;
    await expect(attempt(publish)).rejects.toThrow();

    server.answers = { [READ]: { result: true, recipe: { _id: 'r1', comments: [] } } };
    const data = await attempt(publish, text);
    expect(data).toMatchObject({ result: true, comment: { _id: 'new1', message: text } });
    expect(texts(server)).toEqual([text]);
    expect(routes(server)).toEqual(expected);
  });

  it('gives the refusal of the server as it is', async () => {
    const server = fakeServer();
    server.answers[ADD] = { result: false, error: 'User banned' };
    const data = await attempt(commentPublisher({ recipeId: 'r1' }));
    expect(data).toEqual({ result: false, error: 'User banned' });
  });

  it('finds the comment whose answer was lost, instead of a second one', async () => {
    const server = fakeServer();
    const publish = commentPublisher({ recipeId: 'r1' });
    server.answers[ADD] = LOST;
    await expect(attempt(publish)).rejects.toThrow();

    server.answers = {};
    const data = await attempt(publish);
    expect(data).toEqual({ result: true, comment: server.comments[0] });
    expect(texts(server)).toEqual(['Great dish']);
    expect(routes(server)).toEqual([ADD, READ]);
  });

  it('sends it again when the server never had it', async () => {
    const server = fakeServer();
    const publish = commentPublisher({ recipeId: 'r1' });
    server.answers[ADD] = 'down';
    await expect(attempt(publish)).rejects.toThrow();

    server.answers = {};
    await attempt(publish);
    expect(texts(server)).toEqual(['Great dish']);
    expect(routes(server)).toEqual([ADD, READ, ADD]);
  });

  it.each([
    ['without network', 'down'],
    ['when the server refuses', { result: false }],
  ])('sends nothing while the comments cannot be read, %s', async (_label, reading) => {
    const server = fakeServer();
    const publish = commentPublisher({ recipeId: 'r1' });
    server.answers[ADD] = LOST;
    await expect(attempt(publish)).rejects.toThrow();

    server.answers = { [READ]: reading };
    await expect(attempt(publish)).rejects.toThrow();
    server.answers = {};
    await attempt(publish);
    expect(texts(server)).toEqual(['Great dish']);
  });

  it('brings it up to date when its text changed since, even if that answer is lost too', async () => {
    const server = fakeServer();
    const publish = commentPublisher({ recipeId: 'r1' });
    server.answers[ADD] = LOST;
    await expect(attempt(publish, 'Great')).rejects.toThrow();

    server.answers = { 'PUT /comments/update/new1': LOST };
    await expect(attempt(publish, 'Great dish')).rejects.toThrow();
    expect(texts(server)).toEqual(['Great dish']);

    server.answers = {};
    const data = await attempt(publish, 'Great dish!');
    expect(data.comment).toMatchObject({
      _id: 'new1',
      username: 'ana',
      message: 'Great dish!',
      mentions: ['zoe'],
    });
    expect(texts(server)).toEqual(['Great dish!']);
  });

  it('keeps to a refusal of that change', async () => {
    const server = fakeServer();
    const publish = commentPublisher({ recipeId: 'r1' });
    server.answers[ADD] = LOST;
    await expect(attempt(publish, 'Great')).rejects.toThrow();
    server.answers = { 'PUT /comments/update/new1': { result: false, error: 'Comment not found' } };
    expect(await attempt(publish)).toEqual({ result: false });
  });

  // Each of these looks like the comment sent, and is another one.
  const reply = { parent: 'c1', replyTo: null };
  it.each([
    ['mine, known before', {}, { known: true }],
    ['of someone else', { username: 'ben' }],
    ['with another text', { message: 'Good' }],
    ['of mine in a thread', reply],
    ['of mine on the recipe', {}, { target: comment('c1') }],
    ['of mine in another thread', { ...reply, parent: 'c2' }, { target: comment('c1') }],
    ['of mine to someone else', { ...reply, replyTo: 'zoe' }, { target: comment('c3', reply) }],
  ])('does not take a comment %s for it', async (_label, overrides, { known, target } = {}) => {
    const other = comment('other', overrides);
    const server = fakeServer({ comments: [comment('c1', { message: 'Hi' }), other] });
    const comments = known ? ['c1', 'other'] : ['c1'];
    const publish = commentPublisher({ recipeId: 'r1', target, comments });
    server.answers[ADD] = 'down';
    await expect(attempt(publish)).rejects.toThrow();
    server.answers = {};
    await attempt(publish);
    expect(routes(server)).toEqual([ADD, READ, ADD]);
  });

  // Opened from a profile, a recipe brings no comments until it is loaded.
  it('does not take an older comment for it when the app knew none', async () => {
    const old = comment('old', { date: '2026-11-01T10:00:00.000Z' });
    const server = fakeServer({ comments: [old] });
    const publisher = commentPublisher({ recipeId: 'r1' });
    server.answers[ADD] = 'down';
    await expect(attempt(publisher)).rejects.toThrow();
    server.answers = {};
    await attempt(publisher, 'Great dish again');
    expect(texts(server)).toEqual(['Great dish', 'Great dish again']);
  });

  it('finds it in a list read since, once it was sent', async () => {
    const server = fakeServer();
    const publisher = commentPublisher({ recipeId: 'r1', comments: [] });
    const list = { username: 'ana', comments: [comment('c1'), 'c2'] };
    expect(publisher.findIn(list)).toBeUndefined();
    server.answers[ADD] = LOST;
    await expect(attempt(publisher)).rejects.toThrow();
    expect(publisher.findIn(list)).toBe(list.comments[0]);
    expect(publisher.findIn({ username: 'ana' })).toBeUndefined();
  });

  it.each([
    ['a comment', comment('c1', { username: 'ben', message: 'Hi' })],
    ['a reply', comment('c2', { username: 'ben', message: 'Hi', parent: 'c1' })],
  ])('finds the answer to %s too', async (_label, target) => {
    const server = fakeServer({ comments: [target] });
    const publish = commentPublisher({ recipeId: 'r1', target, comments: [target] });
    server.answers[ADD] = LOST;
    await expect(attempt(publish)).rejects.toThrow();
    server.answers = {};
    await attempt(publish);
    expect(routes(server)).toEqual([ADD, READ]);
  });
});

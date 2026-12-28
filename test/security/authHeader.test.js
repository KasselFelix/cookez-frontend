// The session token travels in the Authorization header only.
// Every call to an authenticated route builds its headers with
// modules/authHeaders.js, and no body carries a token. No
// authenticated body carries a `username` either (the backend reads the author
// from the token). Each call that sends the token goes through guardSession
// (modules/sessionExpiry.js), so that a refused session signs out from any
// of them.
//
// The analysis lives in helpers/bodyAnalysis.js. A body or an option object
// that cannot be followed fails the test with its location: make it followable
// or extend the analysis, never skip it.
const {
  GUARD_FILE,
  HELPER_FILE,
  OPTIONAL_AUTH_ROUTES,
  analyze,
  appSources,
  fetchKeys,
  isTokenKey,
  isUsernameKey,
  keyLabels,
  label,
} = require('./helpers/bodyAnalysis');

describe('session token in the Authorization header only', () => {
  const app = analyze(appSources());
  const authCalls = app.fetches.filter((f) => f.auth);

  it('scans the app calls and resolves every relative import', () => {
    expect(app.fetches.length).toBeGreaterThan(30);
    expect(app.unresolvedImports).toEqual([]);
    // A fetch passed around (`const f = fetch`) would hide its calls from the guard.
    expect(app.fetchAliases).toEqual([]);
  });

  it('classifies every fetch as authenticated or public', () => {
    expect(app.fetches.filter((f) => !f.auth && !f.public).map(label)).toEqual([]);
  });

  it('calls every authenticated route with the shared helper', () => {
    expect(authCalls.filter((f) => !f.usesHelper).map(label)).toEqual([]);
  });

  it('keeps the multipart uploads free of a JSON Content-Type', () => {
    // jsonAuthHeaders would override the boundary fetch sets for a FormData body.
    const multipart = app.fetches.filter(({ target }) => /\/(upload|vision)\//.test(target));
    expect(multipart.length).toBeGreaterThanOrEqual(2);
    expect(multipart.filter((f) => !f.multipartHeaders).map(label)).toEqual([]);
  });

  it('follows every request body to the literals it is built from', () => {
    expect(app.fetches.flatMap((f) => f.problems)).toEqual([]);
  });

  it('puts no token in a request body', () => {
    // JSON.stringify outside a fetch too: a body may be stringified before the call.
    expect(keyLabels([...fetchKeys(app.fetches), ...app.stringified], isTokenKey)).toEqual([]);
  });

  it('sends no username in the body of an authenticated call', () => {
    expect(keyLabels(fetchKeys(authCalls), isUsernameKey)).toEqual([]);
  });

  // A refused session signs out from any call that sends the token: each one
  // goes through guardSession, with the token its headers carry. Only the
  // startup check of the session reads the refusal itself.
  it('guards every call that sends the token', () => {
    const unguarded = app.fetches.filter((f) => f.usesHelper && f.guard);
    const startup = unguarded.filter(
      (f) => f.at.startsWith('modules/session.js:') && f.inFunction === 'fetchSessionUser',
    );
    expect(startup).toHaveLength(1);
    expect(
      unguarded.filter((f) => !startup.includes(f)).map((f) => `${label(f)}: ${f.guard}`),
    ).toEqual([]);
    expect(app.guardProblems).toEqual([]);
  });

  // An unknown token on these routes answers as a guest (`isLogged: false`):
  // only refusedAsGuest turns that into a sign-out.
  it('calls the optionalAuth routes from modules/recipesApi.js only', () => {
    // searchRecipes, fetchRecipeDetail and fetchRecipeResult check refusedAsGuest themselves;
    // fetchCatalog leaves it to its callers (next test).
    const optional = app.fetches.filter((f) => OPTIONAL_AUTH_ROUTES.some((r) => r.test(f.target)));
    expect(optional).toHaveLength(4);
    expect(optional.filter((f) => !f.at.startsWith('modules/recipesApi.js:')).map(label)).toEqual(
      [],
    );
  });

  it('reads a guest answer wherever the catalog is fetched', () => {
    const fromRecipesApi = (stmt) => /(^|\/)recipesApi(\.js)?$/.test(stmt.source?.value ?? '');
    const imports = (program, name) =>
      program.node.body.some(
        (s) =>
          s.type === 'ImportDeclaration' &&
          s.specifiers.some((spec) => (spec.imported?.name ?? spec.imported?.value) === name),
      );
    const files = Object.values(app.sources).filter(({ program }) => program);
    // A namespace import or a re-export would hide a call of fetchCatalog.
    const hidden = files.filter(({ program }) =>
      program.node.body.some(
        (s) =>
          fromRecipesApi(s) &&
          (s.type !== 'ImportDeclaration' ||
            s.specifiers.some((spec) => spec.type === 'ImportNamespaceSpecifier')),
      ),
    );
    expect(hidden.map(({ file }) => file)).toEqual([]);
    const callers = files.filter(({ program }) => imports(program, 'fetchCatalog'));
    expect(callers.map(({ file }) => file).sort()).toEqual([
      'hooks/useFilteredCatalog.js',
      'modules/catalogLoad.js',
    ]);
    expect(
      callers.filter(({ program }) => !imports(program, 'refusedAsGuest')).map(({ file }) => file),
    ).toEqual([]);
  });

  it('writes the Bearer scheme in the helper only', () => {
    expect(app.sources[HELPER_FILE]).toBeDefined();
    const offenders = Object.values(app.sources).filter(
      ({ file, code }) => file !== HELPER_FILE && /Bearer\s/.test(code),
    );
    expect(offenders.map(({ file }) => file)).toEqual([]);
  });
});

describe('the analysis behind the guard', () => {
  const API =
    "import { jsonAuthHeaders, authHeaders } from './authHeaders';\nconst addressIp = 'x';\n";
  const HELPER = 'export const jsonAuthHeaders = (t) => t;\nexport const authHeaders = (t) => t;\n';
  const authOf = (sources) =>
    analyze({ 'modules/authHeaders.js': HELPER, ...sources }).fetches.filter((f) => f.auth);
  const usernamesIn = (sources) => keyLabels(fetchKeys(authOf(sources)), isUsernameKey);
  const tokensIn = (sources) => keyLabels(fetchKeys(authOf(sources)), isTokenKey);
  const problemsIn = (sources) => authOf(sources).flatMap((f) => f.problems);

  const wrapper = `${API}export const add = async (token, body) =>\n  fetch(\`\${addressIp}/inventory\`, { method: 'POST', headers: jsonAuthHeaders(token), body: JSON.stringify(body) });\n`;

  it('follows a wrapper called through a namespace import', () => {
    const sources = {
      'modules/api.js': wrapper,
      'screens/A.js':
        "import * as api from '../modules/api';\nexport default function A({ t }) {\n  return api.add(t, { username: 'u', q: 1 });\n}\n",
    };
    expect(usernamesIn(sources)).toEqual(['screens/A.js:3: username']);
  });

  it('follows a wrapper re-exported by a barrel file', () => {
    const sources = {
      'modules/api.js': wrapper,
      'modules/index.js': "export { add as addItem } from './api';\nexport * from './api';\n",
      'screens/A.js':
        "import { addItem, add } from '../modules';\naddItem('t', { username: 'a' });\nadd('t', { username: 'b' });\n",
    };
    expect(usernamesIn(sources).sort()).toEqual([
      'screens/A.js:2: username',
      'screens/A.js:3: username',
    ]);
  });

  it('follows a wrapper through an alias, a local handler and a JSX prop', () => {
    const sources = {
      'modules/api.js': wrapper,
      'components/Sheet.js':
        "export default function Sheet({ onSubmit }) {\n  const go = () => {\n    const payload = { qty: 1, username: 'u' };\n    onSubmit?.(payload);\n  };\n  return go;\n}\n",
      'components/Other.js':
        "export default function Other(props) {\n  props?.onSubmit?.({ username: 'v' });\n}\n",
      'screens/P.js':
        "import { add } from '../modules/api';\nimport Sheet from '../components/Sheet';\nimport Other from '../components/Other';\nexport default function P({ t }) {\n  const send = add;\n  const submit = async (payload) => send(t, payload);\n  return [<Sheet onSubmit={submit} />, <Other onSubmit={submit} />];\n}\n",
    };
    expect(usernamesIn(sources).sort()).toEqual([
      'components/Other.js:2: username',
      'components/Sheet.js:3: username',
    ]);
  });

  // The Profile inventory: a hook returns its submit action, which the screen
  // hands to the add sheet as `inventory.submit`.
  it('follows a function a hook returns, by member and by destructuring', () => {
    const sources = {
      'modules/api.js': wrapper,
      'hooks/useItems.js':
        "import { add } from '../modules/api';\nexport default function useItems(t) {\n  const submit = (payload) => add(t, payload);\n  return { submit, count: 1 };\n}\n",
      'components/Sheet.js':
        "export default function Sheet({ onSubmit }) {\n  onSubmit({ username: 'b' });\n}\n",
      'screens/P.js':
        "import useItems from '../hooks/useItems';\nimport Sheet from '../components/Sheet';\nexport default function P() {\n  const items = useItems('t');\n  items.submit({ username: 'a' });\n  return <Sheet onSubmit={items.submit} count={items.count} />;\n}\n",
      'screens/Q.js':
        "import useItems from '../hooks/useItems';\nexport default function Q() {\n  const { submit: send } = useItems('t');\n  send({ username: 'c' });\n}\n",
    };
    expect(usernamesIn(sources).sort()).toEqual([
      'components/Sheet.js:2: username',
      'screens/P.js:5: username',
      'screens/Q.js:4: username',
    ]);
    expect(problemsIn(sources)).toEqual([]);
  });

  // Security review of the same change: names it bound but did not follow.
  it('follows a destructured hook result that is exported, and each name bound to the key', () => {
    const sources = {
      'modules/api.js': wrapper,
      'modules/items.js':
        "import { add } from './api';\nfunction makeItems(t) {\n  const submit = (payload) => add(t, payload);\n  return { submit };\n}\nexport const { submit } = makeItems('t');\nconst { submit: a, submit: b } = makeItems('t');\na({ q: 1 });\nb({ username: 'b' });\nexport { b as send };\n",
      'screens/P.js':
        "import { submit, send } from '../modules/items';\nsubmit({ username: 'a' });\nsend({ username: 'c' });\n",
    };
    expect(usernamesIn(sources).sort()).toEqual([
      'modules/items.js:9: username',
      'screens/P.js:2: username',
      'screens/P.js:3: username',
    ]);
    expect(problemsIn(sources)).toEqual([]);
  });

  it('reports a computed key in a hook result pattern', () => {
    const sources = {
      'modules/api.js': wrapper,
      'hooks/useItems.js':
        "import { add } from '../modules/api';\nexport default function useItems(t) {\n  const submit = (payload) => add(t, payload);\n  return { submit };\n}\n",
      'screens/P.js':
        "import useItems from '../hooks/useItems';\nexport default function P() {\n  const { ['submit']: send } = useItems('t');\n  send({ username: 'c' });\n}\n",
    };
    expect(problemsIn(sources)).toEqual(['screens/P.js:3: computed key in a hook result pattern']);
  });

  it('reports a hook result it cannot follow', () => {
    const sources = {
      'modules/api.js': wrapper,
      'hooks/useItems.js':
        "import { add } from '../modules/api';\nexport const useItems = (t) => ({ submit: (payload) => add(t, payload) });\nexport function useMore(t) {\n  const submit = (payload) => add(t, payload);\n  return { submit };\n}\n",
      'screens/P.js':
        "import { useItems, useMore } from '../hooks/useItems';\nexport default function P() {\n  const items = useMore('t');\n  keep(items);\n  useMore('t').submit({ q: 1 });\n  const { ...rest } = useMore('t');\n  return [useItems, rest];\n}\n",
    };
    expect(problemsIn(sources).sort()).toEqual([
      'hooks/useItems.js:2: unnamed function, its calls cannot be followed',
      'screens/P.js:4: hook result used as a whole, submit cannot be followed',
      'screens/P.js:5: hook result not held in a variable, submit cannot be followed',
      'screens/P.js:6: submit may go through ...rest',
    ]);
  });

  // Security review of the cookez-frontend#25 ship: `{ location: payload }`
  // left the guard green with a username in `payload`.
  it('follows a value held in a variable inside a body: parameter or constant', () => {
    const sources = {
      'modules/api.js': `${API}export async function put({ token, updates }) {\n  return fetch(\`\${addressIp}/users/profile\`, { method: 'PUT', headers: jsonAuthHeaders(token), body: JSON.stringify(updates) });\n}\n`,
      'components/Toggle.js':
        "import { useState } from 'react';\nimport { put } from '../modules/api';\nexport default function Toggle({ token, name, state }) {\n  const persist = (payload) => put({ token, updates: { location: payload } });\n  persist({ consent: false, username: name });\n  const extra = { username: 'u' };\n  const [picked, setPicked] = useState({ username: 'a' });\n  setPicked({ username: 'b' });\n  setPicked((prev) => prev);\n  put({ token, updates: { data: extra, picked, label: name.trim(), value: state.value } });\n}\n",
    };
    expect(usernamesIn(sources).sort()).toEqual([
      'components/Toggle.js:5: username',
      'components/Toggle.js:6: username',
      'components/Toggle.js:7: username',
      'components/Toggle.js:8: username',
    ]);
    // A leaf it cannot follow (a parameter field, a call) is not a problem.
    expect(problemsIn(sources)).toEqual([]);
  });

  // Reviews of the fix/019-authheader-nested ship: a state set by an updater
  // or by a child component, and a setter handed where it cannot be followed.
  it('follows a state through its updaters and a setter passed as a prop', () => {
    const put = `${API}export async function put({ token, updates }) {\n  return fetch(\`\${addressIp}/users/profile\`, { method: 'PUT', headers: jsonAuthHeaders(token), body: JSON.stringify(updates) });\n}\n`;
    const sources = {
      'modules/api.js': put,
      'components/List.js':
        "export default function List({ items, setItems }) {\n  setItems([...items, { username: 'child' }]);\n}\n",
      'components/Form.js':
        "import { useState } from 'react';\nimport { put } from '../modules/api';\nimport List from './List';\nexport default function Form({ token }) {\n  const [picked, setPicked] = useState(() => ({ username: 'lazy' }));\n  setPicked((prev) => ({ ...prev, username: 'updater' }));\n  const [items, setItems] = useState([]);\n  put({ token, updates: { picked, items } });\n  return <List items={items} setItems={setItems} />;\n}\n",
    };
    expect(usernamesIn(sources).sort()).toEqual([
      'components/Form.js:5: username',
      'components/Form.js:6: username',
      'components/List.js:2: username',
    ]);

    // As the body itself, a state whose setter goes to a component outside the
    // app (`onChangeText`) cannot be followed.
    const box = {
      'modules/api.js': put,
      'components/Box.js':
        "import { useState } from 'react';\nimport { TextInput } from 'react-native';\nimport { put } from '../modules/api';\nexport default function Box({ token }) {\n  const [draft, setDraft] = useState({});\n  put({ token, updates: draft });\n  return <TextInput onChangeText={setDraft} />;\n}\n",
    };
    expect(problemsIn(box)).toEqual([
      'components/Box.js:7: component of prop onChangeText not found in the app',
    ]);
  });

  it('reads a value by its name and both sides of a nested ?? or ? :', () => {
    const sources = {
      'modules/api.js': `${API}export async function put({ token, updates }) {\n  return fetch(\`\${addressIp}/users/profile\`, { method: 'PUT', headers: jsonAuthHeaders(token), body: JSON.stringify(updates) });\n}\n`,
      'components/C.js':
        "import { put } from '../modules/api';\nexport default function C({ token, user, ok, payload }) {\n  put({\n    token,\n    updates: {\n      profile: user,\n      author: user.username,\n      data: ok ? { username: 'a' } : null,\n      location: payload ?? { username: 'b' },\n    },\n  });\n}\n",
    };
    expect(usernamesIn(sources).sort()).toEqual([
      'components/C.js:7: author: user.username',
      'components/C.js:8: username',
      'components/C.js:9: username',
    ]);
    // The whole user carries its token.
    expect(tokensIn(sources)).toEqual(['components/C.js:6: profile: user']);
  });

  it('follows a useMemo-returned function and a destructured parameter', () => {
    const sources = {
      'modules/api.js': `${API}export async function patch({ token, partial }) {\n  return fetch(\`\${addressIp}/users/settings\`, { method: 'PATCH', headers: jsonAuthHeaders(token), body: JSON.stringify(partial) });\n}\n`,
      'screens/S.js':
        "import { useMemo } from 'react';\nimport { patch } from '../modules/api';\nexport default function S({ token }) {\n  const save = useMemo(() => {\n    return (partial) => patch({ token, partial });\n  }, [token]);\n  save({ tags: [] });\n  save({ username: 'u' });\n}\n",
    };
    expect(usernamesIn(sources)).toEqual(['screens/S.js:8: username']);
  });

  it('follows spreads, defaults, nested keys, mutations and a body stringified before the fetch', () => {
    const sources = {
      'modules/api.js': `${API}function other() {\n  const body = { ok: 1 };\n  return body;\n}\nexport const add = async (token, body) =>\n  fetch(\`\${addressIp}/inventory\`, { headers: jsonAuthHeaders(token), body: JSON.stringify({ ...body, locale: 'fr' }) });\nexport const vote = async (token) => {\n  const body = JSON.stringify({ data: { username: 'u' } });\n  return fetch(\`\${addressIp}/recipes/vote/1\`, { headers: jsonAuthHeaders(token), body });\n};\nexport const put = async (token) => {\n  const payload = { q: 1 };\n  payload.username = 'u';\n  Object.assign(payload, { sessionToken: token });\n  return fetch(\`\${addressIp}/users/profile\`, { headers: jsonAuthHeaders(token), body: JSON.stringify([payload]) });\n};\n`,
      'screens/A.js': "import { add } from '../modules/api';\nadd('t', { username: 'u' } ?? {});\n",
    };
    const auth = authOf(sources);
    expect(keyLabels(fetchKeys(auth), (key) => key === 'username').sort()).toEqual([
      'modules/api.js:10: username',
      'modules/api.js:15: username',
      'screens/A.js:2: username',
    ]);
    expect(keyLabels(fetchKeys(auth), isTokenKey)).toEqual(['modules/api.js:16: sessionToken']);
    expect(auth.flatMap((f) => f.problems)).toEqual([]);
  });

  it('keeps homonymous wrappers of two modules apart', () => {
    const sources = {
      'modules/a.js': wrapper,
      'modules/b.js': wrapper,
      'screens/A.js': "import { add } from '../modules/a';\nadd('t', { q: 1 });\n",
      'screens/B.js': "import { add } from '../modules/b';\nadd('t', { username: 'u' });\n",
    };
    expect(usernamesIn(sources)).toEqual(['screens/B.js:2: username']);
  });

  it('reports what it cannot follow instead of passing it', () => {
    const sources = {
      'modules/api.js': `${API}export const api = {\n  add(token, body) {\n    return fetch(\`\${addressIp}/inventory\`, { headers: jsonAuthHeaders(token), body: JSON.stringify(body) });\n  },\n};\nexport const add = (token, body) => fetch(\`\${addressIp}/inventory\`, { headers: jsonAuthHeaders(token), body: JSON.stringify(makeBody(body)) });\nexport const send = (opts) => fetch(\`\${addressIp}/inventory\`, opts);\nexport const spread = (token, extra) => fetch(\`\${addressIp}/inventory\`, { headers: jsonAuthHeaders(token), ...extra });\n`,
    };
    expect(problemsIn(sources)).toEqual([
      'modules/api.js:4: unnamed function, its calls cannot be followed',
      'modules/api.js:8: CallExpression cannot be followed',
      'modules/api.js:9: fetch options cannot be followed',
      'modules/api.js:10: SpreadElement in fetch options',
    ]);
  });

  it('reports a wrapper passed around as a value, and an import it cannot find', () => {
    const sources = {
      'modules/api.js': wrapper,
      'screens/A.js':
        "import { add } from '../modules/api';\nimport x from './missing';\nexport const handlers = [add, x];\n",
    };
    expect(problemsIn(sources)).toEqual([
      'screens/A.js:3: function used as a value, its calls cannot be followed',
    ]);
    expect(analyze({ 'modules/authHeaders.js': HELPER, ...sources }).unresolvedImports).toEqual([
      'screens/A.js:2: ./missing',
    ]);
  });

  it('reads token keys, a spread user and FormData fields', () => {
    const sources = {
      'modules/api.js': `${API}export const up = (token, user) => {\n  const form = new FormData();\n  form.append('username', 'u');\n  fetch(\`\${addressIp}/upload/x\`, { headers: authHeaders(token), body: form });\n  return fetch(\`\${addressIp}/users/profile\`, { headers: jsonAuthHeaders(token), body: JSON.stringify({ ...currentUser, sessionToken: token }) });\n};\nconst currentUser = { a: 1 };\n`,
    };
    const fetches = authOf(sources);
    expect(keyLabels(fetchKeys(fetches), isTokenKey)).toEqual([
      'modules/api.js:7: ...currentUser',
      'modules/api.js:7: sessionToken',
    ]);
    expect(keyLabels(fetchKeys(fetches), (key) => key === 'username')).toEqual([
      'modules/api.js:5: username',
    ]);
  });

  it('reads token values, parameter defaults, and reports hand-written bodies', () => {
    const sources = {
      'modules/api.js': `${API}export const a = (t, user) => fetch(\`\${addressIp}/inventory\`, { headers: jsonAuthHeaders(t), body: JSON.stringify({ auth: user.token, k: t }) });\nexport const b = (t, body = { username: 'd' }) => fetch(\`\${addressIp}/inventory\`, { headers: jsonAuthHeaders(t), body: JSON.stringify(body) });\nexport const c = (t) => fetch(\`\${addressIp}/inventory\`, { headers: jsonAuthHeaders(t), body: \`{"token":"\${t}"}\` });\nexport const d = (t) => {\n  const form = new FormData();\n  form.set('token', t);\n  return fetch(\`\${addressIp}/upload/x\`, { headers: authHeaders(t), body: form });\n};\n`,
    };
    const auth = authOf(sources);
    expect(keyLabels(fetchKeys(auth), isTokenKey)).toEqual(['modules/api.js:3: auth: user.token']);
    expect(keyLabels(fetchKeys(auth), (key) => key === 'username')).toEqual([
      'modules/api.js:4: username',
    ]);
    expect(auth.flatMap((f) => f.problems)).toEqual([
      'modules/api.js:5: template literal with expressions cannot be followed',
      'modules/api.js:8: FormData used other than by append() or as a body',
    ]);
  });

  it('finds fetch through globalThis, and reports it passed around or a computed namespace call', () => {
    const sources = {
      'modules/api.js': `${wrapper}export const a = (t) => globalThis.fetch(\`\${addressIp}/inventory\`, { headers: jsonAuthHeaders(t), body: JSON.stringify({ username: 'g' }) });\nexport const get = fetch;\n`,
      'screens/A.js':
        "import * as api from '../modules/api';\nconst name = 'add';\napi[name]('t', { username: 'c' });\n",
    };
    const result = analyze({ 'modules/authHeaders.js': HELPER, ...sources });
    expect(keyLabels(fetchKeys(result.fetches), (key) => key === 'username')).toEqual([
      'modules/api.js:5: username',
    ]);
    expect(result.fetchAliases).toEqual(['modules/api.js:6: fetch used as a value']);
    expect(result.fetches.flatMap((f) => f.problems)).toEqual([
      'screens/A.js:3: computed access to a namespace import',
    ]);
  });

  it('checks how the headers are built', () => {
    const sources = {
      'modules/api.js': `${API}export const a = (t) => fetch(\`\${addressIp}/inventory\`, { headers: { Authorization: t } });\nexport const b = (t, c) => fetch(\`\${addressIp}/inventory\`, { headers: c ? jsonAuthHeaders(t) : { x: 1 } });\nexport const c = (t) => {\n  const h = authHeaders(t);\n  return fetch(\`\${addressIp}/upload/x\`, { headers: h });\n};\nexport const d = (t) => fetch(\`\${addressIp}/vision/x\`, { headers: jsonAuthHeaders(t) });\n`,
    };
    const byLine = Object.fromEntries(authOf(sources).map((f) => [f.at.split(':')[1], f]));
    expect(byLine[3]).toMatchObject({ usesHelper: false });
    expect(byLine[4]).toMatchObject({ usesHelper: false });
    expect(byLine[7]).toMatchObject({ usesHelper: true, multipartHeaders: true });
    expect(byLine[9]).toMatchObject({ usesHelper: true, multipartHeaders: false });
  });

  it('blanks comments before looking for the Bearer scheme', () => {
    const { sources } = analyze({
      'a.js': '// Bearer in prose\nconst x = 1; /* Bearer */\n',
      'b.js': "const h = { Authorization: 'Bearer ' + t };\n",
    });
    expect(/Bearer\s/.test(sources['a.js'].code)).toBe(false);
    expect(/Bearer\s/.test(sources['b.js'].code)).toBe(true);
  });
});

describe('the guardSession check', () => {
  const HELPER = 'export const jsonAuthHeaders = (t) => t;\n';
  const GUARD = 'export function guardSession(token, call) {\n  return call;\n}\n';
  const head =
    "import { jsonAuthHeaders } from './authHeaders';\nimport { guardSession } from './sessionExpiry';\n";
  const call = (token = 't') => `fetch(\`/inventory\`, { headers: jsonAuthHeaders(${token}) })`;
  const run = (sources) =>
    analyze({ 'modules/authHeaders.js': HELPER, [GUARD_FILE]: GUARD, ...sources });
  // Each fetch of the sources, as `line: why it is not guarded` (null when it is).
  const guardsIn = (sources) =>
    run(sources).fetches.map((f) => `${f.at.split(':')[1]}: ${f.guard}`);

  it('accepts a direct call, a renamed import, a namespace and a re-export', () => {
    const sources = {
      'modules/index.js': "export { guardSession as guard } from './sessionExpiry';\n",
      'modules/api.js': `${head}import { guardSession as g } from './sessionExpiry';\nimport * as session from './sessionExpiry';\nimport { guard } from './index';\nexport const a = (t) => guardSession(t, ${call()});\nexport const b = (t) => g(t, ${call()});\nexport const c = (t) => session.guardSession(t, ${call()}, { abandon: false });\nexport const d = (t) => guard(t, ${call()});\nexport const e = async (user) => (await guardSession(user.token, ${call('user.token')})).json();\n`,
    };
    expect(guardsIn(sources)).toEqual(['6: null', '7: null', '8: null', '9: null', '10: null']);
    expect(run(sources).guardProblems).toEqual([]);
  });

  it('reports a fetch outside guardSession, held in a variable, awaited, chained or under a conditional', () => {
    const sources = {
      'modules/api.js': `${head}export const a = (t) => ${call()};\nexport const b = async (t) => {\n  const p = ${call()};\n  return guardSession(t, p);\n};\nexport const c = async (t) => guardSession(t, await ${call()});\nexport const d = (t) => guardSession(t, ${call()}.then((r) => r));\nexport const e = (t, x) => guardSession(t, x ? ${call()} : null);\nexport const f = (t, x) => guardSession(t, x && ${call()});\n`,
    };
    expect(guardsIn(sources)).toEqual([
      '3: fetch outside guardSession',
      '5: fetch held in a variable',
      '8: fetch awaited outside guardSession',
      '9: fetch chained outside guardSession',
      '10: fetch under a conditional',
      '11: fetch under a conditional',
    ]);
  });

  it('reports another token, spread arguments and the fetch in another place', () => {
    const sources = {
      'modules/api.js': `${head}export const a = (t, u) => guardSession(u, ${call()});\nexport const b = (t, args) => guardSession(...args, ${call()});\nexport const c = (t) => guardSession(${call()}, t);\nexport const d = (t) => guardSession(t, fetch('/inventory', { headers: { a: 1 } }));\n`,
    };
    expect(guardsIn(sources)).toEqual([
      '3: guardSession checks u, the headers send t',
      '4: spread arguments to guardSession',
      '5: fetch is not the second argument of guardSession',
      '6: guardSession checks t, the headers send no helper token',
    ]);
  });

  it('reports a local guardSession, call, apply and a computed namespace access', () => {
    const sources = {
      'modules/api.js': `${head}import * as session from './sessionExpiry';\nexport const a = (t) => {\n  const guardSession = (x, p) => p;\n  return guardSession(t, ${call()});\n};\nexport const b = (t) => guardSession.call(null, t, ${call()});\nexport const c = (t) => guardSession.apply(null, [t, ${call()}]);\nconst name = 'guardSession';\nexport const d = (t) => session[name](t, ${call()});\nexport const e = guardSession;\n`,
      'modules/other.js':
        "import { jsonAuthHeaders } from './authHeaders';\nfunction guardSession(t, p) {\n  return p;\n}\nexport const f = (t) => guardSession(t, fetch('/inventory', { headers: jsonAuthHeaders(t) }));\n",
    };
    expect(guardsIn(sources)).toEqual([
      '6: guardSession is not the one of modules/sessionExpiry.js',
      '8: fetch passed through call or apply',
      '9: fetch outside guardSession',
      '11: fetch outside guardSession',
      '5: guardSession is not the one of modules/sessionExpiry.js',
    ]);
    expect(run(sources).guardProblems.sort()).toEqual([
      'modules/api.js:11: computed access to a namespace import',
      'modules/api.js:12: guardSession used other than by a direct call',
      'modules/api.js:8: guardSession used other than by a direct call',
      'modules/api.js:9: guardSession used other than by a direct call',
    ]);
  });

  // Security review of the same change: two names spelled alike, or a call
  // that may answer another token, passed on their text.
  it('compares the tokens by binding, not by name', () => {
    const sources = {
      'modules/api.js': `${head}export const a = (token) => {\n  const h = jsonAuthHeaders(token);\n  return (token) => guardSession(token, fetch('/inventory', { headers: h }));\n};\nexport const b = () => guardSession(getToken(), fetch('/inventory', { headers: jsonAuthHeaders(getToken()) }));\nexport const c = (user) => guardSession(user.token, fetch('/inventory', { headers: jsonAuthHeaders(user.token) }));\n`,
    };
    expect(guardsIn(sources)).toEqual([
      '5: guardSession checks token, the headers send token',
      '7: guardSession checks getToken(), not a name or a member of one',
      '8: null',
    ]);
  });

  it('reports a fetch bound in the file and a computed global, and finds self.fetch', () => {
    const result = run({
      'modules/a.js':
        "import { fetch } from 'expo/fetch';\nexport const a = (t) => fetch('/inventory', { headers: t });\n",
      'modules/b.js':
        "export const b = (name) => globalThis[name]('/inventory');\nexport const c = () => self.fetch('/inventory');\n",
    });
    expect(result.fetchAliases).toEqual([
      'modules/a.js:1: fetch bound in the file',
      'modules/b.js:1: computed access to globalThis',
    ]);
    expect(result.fetches.map((f) => f.at)).toEqual(['modules/b.js:2']);
  });

  it('names the function that holds a fetch', () => {
    const sources = {
      'modules/api.js': `${head}export async function fetchSessionUser(t) {\n  return ${call()};\n}\nexport const other = (t) => ${call()};\n`,
    };
    expect(run(sources).fetches.map((f) => f.inFunction)).toEqual(['fetchSessionUser', 'other']);
  });
});

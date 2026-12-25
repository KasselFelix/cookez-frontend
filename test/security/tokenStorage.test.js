// The session token stays in the encrypted store of the phone: one module
// reads and writes it (modules/sessionToken.js), and AsyncStorage, which is not
// encrypted, never receives it. The sources are parsed; a use of AsyncStorage
// that is not a direct call fails with its line, since it cannot be followed.
const fs = require('fs');
const path = require('path');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = path.join(__dirname, '..', '..');
const TOKEN_FILE = 'modules/sessionToken.js';
const ASYNC_STORAGE = '@react-native-async-storage/async-storage';
const SECURE_STORE = 'expo-secure-store';

// What each file keeps in clear: nothing about the session.
const ASYNC_STORAGE_FILES = [
  'contexts/ThemeProvider.js', // theme
  'i18n/index.js', // language
  'modules/recipeCache.js', // recipes seen
  TOKEN_FILE, // reads, then removes, the clear copy of older versions
];

const NOT_APP = new Set([
  'node_modules',
  'test',
  'android',
  'ios',
  'scripts',
  'assets',
  'coverage',
  'dist',
]);

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const skipped = entry.name.startsWith('.') || (dir === ROOT && NOT_APP.has(entry.name));
      return skipped ? [] : sourceFiles(file);
    }
    // Config files of the root (babel, metro…) are not app code.
    return entry.name.endsWith('.js') && (dir !== ROOT || entry.name === 'App.js') ? [file] : [];
  });
}

/**
 * @param {string} file Path from the root, with slashes.
 * @param {string} source
 * @returns {{ modules: Set<string>, problems: string[] }} the storage modules
 *   named by the file, and each use that could put the token in clear
 */
function analyse(file, source) {
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  const modules = new Set();
  const problems = [];
  const report = (node, message) => problems.push(`${file}:${node.loc.start.line} ${message}`);

  function checkString(node, value) {
    if (value === ASYNC_STORAGE || value === SECURE_STORE) modules.add(value);
    if (value === 'userToken' && file !== TOKEN_FILE) report(node, 'names the stored token');
  }

  function checkUse(reference) {
    const member = reference.parentPath;
    const call = member.parentPath;
    const direct =
      member.isMemberExpression({ computed: false }) &&
      member.node.object === reference.node &&
      call.isCallExpression() &&
      call.node.callee === member.node;
    if (!direct) {
      report(reference.node, 'AsyncStorage used other than by a direct call');
      return;
    }
    const method = member.node.property.name;
    if (file === TOKEN_FILE) {
      if (!['getItem', 'removeItem'].includes(method)) report(call.node, `calls ${method}`);
      return;
    }
    const args = source.slice(call.node.callee.end, call.node.end);
    if (/token/i.test(args)) report(call.node, `passes a token to ${method}`);
  }

  traverse(ast, {
    StringLiteral: ({ node }) => checkString(node, node.value),
    TemplateElement: ({ node }) => checkString(node, node.value.cooked),
    ImportDeclaration({ node, scope }) {
      if (node.source.value !== ASYNC_STORAGE) return;
      for (const { local } of node.specifiers) {
        scope.getBinding(local.name).referencePaths.forEach(checkUse);
      }
    },
    // require(), import() and re-exports hand the module over unseen.
    CallExpression({ node }) {
      if (node.arguments[0]?.value === ASYNC_STORAGE) report(node, 'loads AsyncStorage by a call');
    },
    ExportNamedDeclaration({ node }) {
      if (node.source?.value === ASYNC_STORAGE) report(node, 're-exports AsyncStorage');
    },
    ExportAllDeclaration({ node }) {
      if (node.source.value === ASYNC_STORAGE) report(node, 're-exports AsyncStorage');
    },
  });
  return { modules, problems };
}

describe('the session token is stored encrypted only', () => {
  const files = sourceFiles(ROOT).map((file) => {
    const name = path.relative(ROOT, file).split(path.sep).join('/');
    return { name, ...analyse(name, fs.readFileSync(file, 'utf8')) };
  });
  const naming = (module) =>
    files
      .filter(({ modules }) => modules.has(module))
      .map(({ name }) => name)
      .sort();

  it('opens the encrypted store in one module', () => {
    expect(naming(SECURE_STORE)).toEqual([TOKEN_FILE]);
  });

  it('keeps AsyncStorage to the listed files', () => {
    expect(naming(ASYNC_STORAGE)).toEqual([...ASYNC_STORAGE_FILES].sort());
  });

  it('never gives the token to AsyncStorage', () => {
    expect(files.flatMap(({ problems }) => problems)).toEqual([]);
  });

  const IMPORT = `import AsyncStorage from '${ASYNC_STORAGE}';\n`;
  it.each([
    ['the old key', 'x.js', "const KEY = 'userToken';"],
    ['the old key in a template', 'x.js', 'const KEY = `userToken`;'],
    ['a token under another key', 'x.js', "AsyncStorage.setItem('k', user.token);"],
    ['an alias', 'x.js', 'const storage = AsyncStorage;'],
    ['a computed method', 'x.js', "AsyncStorage['setItem']('k', value);"],
    ['a method taken apart', 'x.js', 'const { setItem } = AsyncStorage;'],
    ['a write in the token module', TOKEN_FILE, 'AsyncStorage.setItem(LEGACY_KEY, value);'],
    ['a require', 'x.js', `const s = require('${ASYNC_STORAGE}');`],
    ['a re-export', 'x.js', `export { default } from '${ASYNC_STORAGE}';`],
  ])('would catch %s', (label, file, code) => {
    expect(analyse(file, IMPORT + code).problems).toHaveLength(1);
  });

  it('spares the other settings', () => {
    const code = "AsyncStorage.setItem('userLocale', mode);";
    expect(analyse('x.js', IMPORT + code).problems).toEqual([]);
  });
});

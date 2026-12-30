// Loads an app module compiled by the React Compiler, as Metro builds it for
// the app. Jest does not apply the compiler (babel-preset-expo enables it only
// when the caller says `supportsReactCompiler`, which Metro does and babel-jest
// does not), so a bug that only the compiled code has (a callback hoisted to a
// module constant, a value memoised on too few dependencies) passes the usual
// tests. Render the returned exports to test the code the app actually runs.
import path from 'node:path';
import { transformFileSync, transformSync } from '@babel/core';

const METRO_CALLER = {
  name: 'metro',
  bundler: 'metro',
  platform: 'android',
  supportsReactCompiler: true,
};

// Loads the compiler along with this module: on a busy machine that takes
// longer than the time given to a test, and the first one to compile would pay.
transformSync('', { filename: path.join(__dirname, 'empty.js'), caller: METRO_CALLER });

// Compiled once for a test file, however many of its tests load it.
const codes = new Map();

/**
 * @param {string} file absolute path of the module to compile
 * @returns {object} its exports, a new copy of the module each time
 */
export function requireCompiled(file) {
  if (!codes.has(file)) {
    codes.set(file, transformFileSync(file, { caller: METRO_CALLER }).code);
  }
  const code = codes.get(file);
  if (!code.includes('react/compiler-runtime')) {
    throw new Error(`React Compiler did not compile ${file}`);
  }
  // The module's own imports go through Jest's registry, so it shares the
  // store's react-redux, the i18n singleton and the mocks with the test.
  const load = (request) =>
    request.startsWith('.') ? require(path.resolve(path.dirname(file), request)) : require(request);
  const mod = { exports: {} };
  // A function of the test, so that it has its globals: what `Module` compiles
  // runs outside of Jest, where requestAnimationFrame does not exist.
  const run = new Function('module', 'exports', 'require', `${code}\n//# sourceURL=${file}`);
  run(mod, mod.exports, load);
  return mod.exports;
}

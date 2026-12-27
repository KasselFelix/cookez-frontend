// Loads an app module compiled by the React Compiler, as Metro builds it for
// the app. Jest does not apply the compiler (babel-preset-expo enables it only
// when the caller says `supportsReactCompiler`, which Metro does and babel-jest
// does not), so a bug that only the compiled code has (a callback hoisted to a
// module constant, a value memoised on too few dependencies) passes the usual
// tests. Render the returned exports to test the code the app actually runs.
import path from 'node:path';
import Module from 'node:module';
import { transformFileSync } from '@babel/core';

const METRO_CALLER = {
  name: 'metro',
  bundler: 'metro',
  platform: 'android',
  supportsReactCompiler: true,
};

/**
 * @param {string} file absolute path of the module to compile
 * @returns {object} its exports
 */
export function requireCompiled(file) {
  const { code } = transformFileSync(file, { caller: METRO_CALLER });
  if (!code.includes('react/compiler-runtime')) {
    throw new Error(`React Compiler did not compile ${file}`);
  }
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  // The module's own imports go through Jest's registry, so it shares the
  // store's react-redux, the i18n singleton and the mocks with the test.
  mod.require = (request) =>
    request.startsWith('.') ? require(path.resolve(path.dirname(file), request)) : require(request);
  mod._compile(code, file);
  return mod.exports;
}

// https://docs.expo.dev/guides/using-eslint/
//
// Cookez rules start as warnings (phase 3 of the workflow plan) and move to errors once the
// phase 6 codemods have cleaned the existing code. The react-native and i18next plugins are
// required, not optional: while they were loaded only when installed, they were missing and
// their two rules never ran, without any sign.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');
const reactNative = require('eslint-plugin-react-native');
const i18next = require('eslint-plugin-i18next');

// On a phone, a request the app cancels rejects with an error of its own ("Fetch request has
// been canceled"), not always an AbortError. Code that reads the name takes it for a failure.
const abortBySignal = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      name: 'A cancelled request is not always an AbortError on a phone: read signal.aborted.',
    },
  },
  create: (context) => ({
    "BinaryExpression[operator=/^[!=]==?$/] > Literal[value='AbortError']": (node) =>
      context.report({ node, messageId: 'name' }),
    "SwitchCase > Literal.test[value='AbortError']": (node) =>
      context.report({ node, messageId: 'name' }),
  }),
};

const cookezRules = {
  files: ['**/*.{js,jsx}'],
  ignores: ['test/**', '**/*.test.js', 'scripts/**', 'styles/**'],
  plugins: {
    'react-native': reactNative,
    i18next,
  },
  rules: {
    'no-restricted-imports': [
      'warn',
      {
        paths: [
          {
            name: 'lucide-react-native',
            message:
              "Importe chaque icône à part : import Check from 'lucide-react-native/icons/check'.",
          },
          {
            name: 'lucide-react-native/icons',
            message:
              "Importe chaque icône à part : import Check from 'lucide-react-native/icons/check'.",
          },
          { name: '@expo/vector-icons', message: 'Icônes : Lucide seul.' },
          { name: 'react-native-animatable', message: 'Animations : Reanimated 4.' },
        ],
        patterns: [
          {
            group: ['**/styles/Global', '**/styles/Global.js'],
            message: 'Tokens via useTheme() de contexts/ThemeProvider, jamais Global.js en direct.',
          },
          { group: ['@fortawesome/*'], message: 'Icônes : Lucide seul.' },
        ],
      },
    ],
    'no-restricted-syntax': [
      'warn',
      {
        selector: "Property[key.name='fontSize'][value.type='Literal']",
        message: 'fontSize en dur : utilise css.typography.*Size.',
      },
    ],
    'react-native/no-color-literals': 'warn',
    'i18next/no-literal-string': ['warn', { mode: 'jsx-text-only' }],
  },
};

module.exports = defineConfig([
  expoConfig,
  {
    // React Native dropped it in 0.85, and reading it gives undefined without an error: a modal
    // backdrop then loses its size, so it neither darkens the screen nor closes on a tap.
    files: ['**/*.{js,jsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'StyleSheet',
          property: 'absoluteFillObject',
          message: 'Removed from React Native: use StyleSheet.absoluteFill.',
        },
      ],
    },
  },
  {
    files: ['**/*.{js,jsx}'],
    ignores: ['test/**', '**/*.test.js'],
    plugins: { cookez: { rules: { 'abort-by-signal': abortBySignal } } },
    rules: { 'cookez/abort-by-signal': 'error' },
  },
  {
    // Generated or native output: `yarn lint` reads the whole repository
    // (`expo lint .`), and coverage/ holds JavaScript of its own.
    ignores: ['android/', 'ios/', 'coverage/', 'dist*/', '.expo/'],
  },
  {
    // Jest globals (describe, it, expect, jest…) for the test files and their
    // helpers, so the lint hook and `yarn lint` see the same errors. Node ones
    // too (__dirname…): Jest runs the tests in Node. No `/* global */` comment
    // is needed in a test file.
    files: ['test/**/*.js', '**/__tests__/**/*.js', '**/*.test.js'],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
  },
  cookezRules,
  {
    // eslint-config-expo 57 brings eslint-plugin-react-hooks 7, whose React Compiler rules are
    // errors. These five fire on code written before them (126 reports, mostly
    // `useRef(new Animated.Value()).current`, which goes with the move to Reanimated): warnings
    // until that code is fixed, each fix lowering the CI --max-warnings threshold. The other
    // compiler rules do not fire and stay errors.
    files: ['**/*.{js,jsx}'],
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/purity': 'warn',
    },
  },
]);

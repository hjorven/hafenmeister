// Linter für den Spielcode (ESLint, flat config). Prüft auf echte Fehler, nicht auf Stil.
//
//   bash tools/lint.sh            # ganzes Repo
//   bash tools/lint.sh web/js/sim.js
//
// ESLint liegt mit den Test-Abhängigkeiten in tests/node_modules (tests/package.json),
// darum werden die Pakete hier über tests/package.json aufgelöst. Doku: docs/lint.md
import { createRequire } from 'node:module';

const require = createRequire(new URL('./tests/package.json', import.meta.url));
const js = require('@eslint/js');
const globals = require('globals');

// Regeln, die echte Fehler finden. Bewusst ohne Stilregeln (Einrückung, Anführungszeichen):
// der Code ist von vielen Threads geschrieben und soll nicht umformatiert werden.
const regeln = {
  ...js.configs.recommended.rules,
  // Unbenutzte Variablen: Fehler. Unbenutzte Parameter und catch-Variablen sind erlaubt
  // (Schnittstellen wie init(game) oder Ereignis-Rückrufe tragen oft Parameter, die nicht jeder braucht).
  // Wer etwas absichtlich nicht benutzt, beginnt den Namen mit _.
  'no-unused-vars': ['error', {
    args: 'none',
    caughtErrors: 'none',
    varsIgnorePattern: '^_',
    destructuredArrayIgnorePattern: '^_',
    ignoreRestSiblings: true,
  }],
  // Leere catch-Blöcke sind im Spiel bewusst (z. B. localStorage im privaten Modus).
  'no-empty': ['error', { allowEmptyCatch: true }],
  // Schmale Leerzeichen (U+202F vor €) stehen bewusst in Texten; Prüfmuster suchen gezielt danach.
  'no-irregular-whitespace': ['error', { skipStrings: true, skipTemplates: true, skipRegExps: true, skipComments: true }],
  // Aus: Steuerzeichen in Mustern sind gewollt (Texte säubern, Farbcodes der Konsole entfernen).
  'no-control-regex': 'off',
  // Aus: Das Spiel nutzt durchgehend `let x = null; try { x = ... } catch { x = null; }` als
  // Schutz gegen fehlende Module. Die Regel meldet dabei den Startwert (41 Stellen, kein Fehler).
  'no-useless-assignment': 'off',
};

export default [
  {
    ignores: [
      'web/vendor/**',
      '**/node_modules/**',
      'tests/bericht/**',
      'tests/test-results/**',
      'tests/bildschirmfotos/**',
      'test-results/**',
      '_site/**',
      'skripte/konzeptbilder/out/**',
    ],
  },
  {
    // Spiel im Browser: ES-Module
    files: ['web/**/*.js', 'web/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: regeln,
  },
  {
    // Service Worker
    files: ['web/sw.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { ...globals.serviceworker },
    },
  },
  {
    // Werkzeuge und Tests laufen in Node. Viele schicken Funktionen per page.evaluate in den
    // Browser, darum kennen sie auch die Browser-Namen (window, document, ...).
    files: ['tools/**/*.{js,mjs}', 'tests/**/*.{js,mjs}', 'skripte/**/*.{js,mjs}', 'eslint.config.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: regeln,
  },
  {
    files: ['**/*.cjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: regeln,
  },
];

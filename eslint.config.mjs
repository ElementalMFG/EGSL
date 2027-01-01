import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

// Colours typed by hand (specs/002-design-system-and-shell/research.md R3). Page text is not checked.
const COLOUR_CLASS =
  '(?:bg|text|border(?:-[xytrblse]|-b[se])?|divide|outline|(?:inset-)?ring|ring-offset|(?:inset-|text-|drop-)?shadow|from|via|to|fill|stroke|accent|caret|decoration|placeholder)'
const PALETTE =
  '(?:black|white|(?:slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3})'
// An underscore is a boundary: Tailwind writes the spaces of shadow-[0_0_8px_#fff_inset] that way.
const RAW_COLOURS = [
  // #fff, #ffff, #ffffff, #ffffffff
  '#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(?![a-z0-9-])',
  '(?<![a-z0-9-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(',
  // bg-zinc-50, hover:text-white, var(--color-zinc-50)
  `(?<![\\w-])(?:${COLOUR_CLASS}|--color)-${PALETTE}(?![\\w-])`,
  // bg-[red]: an arbitrary value of letters only is a named colour
  `(?<![\\w-])${COLOUR_CLASS}-\\[(?:color:)?[a-z]+\\]`,
].join('|')

// Who may use the secret key (constitution VII). tests/auth/guards.test.ts holds the same list for CI.
const SECRET_KEY_USERS = [
  'lib/auth/service-client.ts',
  'lib/auth/service.ts',
  'lib/auth/session.ts',
  'lib/jobs/database.ts',
  'lib/storage/private-files.ts',
]

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Type holes hide exactly the bugs the gates exist to catch.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': 'allow-with-description' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // Money is integer cents (docs/PLAN.md section 5.3): no float parsing where prices are handled.
    files: ['lib/domain/**', 'lib/payments/**', 'app/api/**', 'scripts/inventory/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'parseFloat', message: 'Money is integer cents; parse with Number.parseInt or Zod.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Number', property: 'parseFloat', message: 'Money is integer cents.' },
      ],
    },
  },
  {
    files: [
      '*.ts',
      'app/**/*.{ts,tsx}',
      'components/**/*.{ts,tsx}',
      'emails/**/*.{ts,tsx}',
      'lib/**/*.{ts,tsx}',
    ],
    ignores: SECRET_KEY_USERS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)(supabase/admin|auth/service-client|service-client)(\\.ts)?$',
              message: 'This uses the secret key, which passes all access rules: see constitution VII.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[`Literal[value=/${RAW_COLOURS}/i]`, `TemplateElement[value.raw=/${RAW_COLOURS}/i]`].map(
          (selector) => ({
            selector,
            message: 'Use a colour token from app/globals.css (bg-card, text-brand), not a raw colour.',
          }),
        ),
      ],
    },
  },
  globalIgnores([
    '.next/**',
    '.next-accounts/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'playwright-report/**',
    'test-results/**',
    'test-results-accounts/**',
    'coverage/**',
    'reports/**',
    '.stryker-tmp/**',
    'types/database.ts',
  ]),
])

export default eslintConfig

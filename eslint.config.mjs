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

// Modules that use the secret key, and the only files that may import each (constitution VII).
// tests/auth/guards.test.ts holds the same lists for CI, with the reasons.
const SECRET_KEY = {
  'lib/supabase/admin': [
    'lib/auth/service-client.ts',
    'lib/jobs/database.ts',
    'lib/storage/private-files.ts',
  ],
  'lib/auth/service-client': [
    'lib/auth/robots.ts',
    'lib/auth/service.ts',
    'lib/auth/session.ts',
    'lib/auth/visit.ts',
  ],
  'lib/auth/visit': ['lib/auth/admin-apps.ts', 'lib/auth/providers.ts', 'lib/auth/service.ts'],
  'lib/auth/admin-apps': ['lib/auth/actions.ts', 'lib/auth/service.ts'],
  'lib/auth/providers': ['app/auth/callback/route.ts', 'lib/auth/actions.ts'],
  'lib/jobs/database': ['lib/email/send.ts', 'lib/jobs/kinds.ts', 'lib/jobs/run.ts'],
}
/** `folder`: where the importing file lies, which can name its neighbours as `./x`. */
const refuseImportsOf = (modules, folder) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: modules.map((module) => {
        const [parent, name] = module.split('/').slice(-2)
        const neighbour = module === `${folder}/${name}` ? `|^\\./${name}(\\.ts)?$` : ''
        return {
          regex: `(^|/)${parent}/${name}(\\.ts)?$${neighbour}`,
          message: 'This uses the secret key, which passes all access rules: see constitution VII.',
        }
      }),
    },
  ],
})
const folderOf = (path) => path.slice(0, path.lastIndexOf('/'))
const unique = (values) => Array.from(new Set(values))
const SITE = [
  '*.ts',
  'app/**/*.{ts,tsx}',
  'components/**/*.{ts,tsx}',
  'emails/**/*.{ts,tsx}',
  'lib/**/*.{ts,tsx}',
]

const NO_GET_SESSION = {
  property: 'getSession',
  message:
    'It believes the cookie. Ask who is calling with requireUser(), requireAdmin() or getClaims(). Two places only fetch the token and say why (tests/auth/guards.test.ts).',
}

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
    files: SITE,
    rules: { 'no-restricted-properties': ['error', NO_GET_SESSION] },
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
        // This list replaces the one above.
        NO_GET_SESSION,
      ],
    },
  },
  { files: SITE, rules: refuseImportsOf(Object.keys(SECRET_KEY)) },
  ...unique(Object.keys(SECRET_KEY).map(folderOf)).map((folder) => ({
    files: [`${folder}/*.ts`],
    rules: refuseImportsOf(Object.keys(SECRET_KEY), folder),
  })),
  // For a file that may import some of them, the rest stays refused.
  ...unique(Object.values(SECRET_KEY).flat()).map((file) => ({
    files: [file],
    rules: refuseImportsOf(
      Object.keys(SECRET_KEY).filter((module) => !SECRET_KEY[module].includes(file)),
      folderOf(file),
    ),
  })),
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

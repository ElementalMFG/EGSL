import { readdirSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import ts from 'typescript'

// Finds everything a browser can call, and whether it begins by asking who is calling (FR-001).

export type Entry = {
  name: string
  /** The part of the site that its address belongs to. Null for everything else, also for actions in lib/. */
  area: 'admin' | 'customer' | null
  guard: 'requireUser' | 'requireAdmin' | null
}

const GUARDS = ['requireUser', 'requireAdmin'] as const
const ACCESS = '@/lib/auth/access'
const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])

type Callable = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration
const isCallable = (node: ts.Node | undefined): node is Callable =>
  !!node &&
  (ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node))

const begins = (statements: readonly ts.Statement[], directive: string) => {
  for (const statement of statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) return false
    if (statement.expression.text === directive) return true
  }
  return false
}

// Next.js runs these for a request, or for a build that then serves everybody.
const SPECIAL =
  /^(page|layout|template|default|loading|error|global-error|not-found|global-not-found|forbidden|unauthorized|(opengraph-image|twitter-image|icon|apple-icon)\d?|sitemap|robots|manifest)\.[jt]sx?$/
const BESIDE_A_PAGE = new Set([
  'generateMetadata',
  'generateViewport',
  'generateImageMetadata',
  'generateSitemaps',
])

/** The path inside app/, as Next.js takes it from the folders: without groups and slots. */
function routeOf(path: string): string[] | null {
  const inside = /^(?:src\/)?app\/(.*)$/.exec(path)?.[1]
  if (inside === undefined) return null
  return inside
    .split('/')
    .slice(0, -1)
    .reduce<string[]>((route, folder) => {
      // (.)x, (..)x and (...)x show another page in this place; (...) counts from the top.
      const other = /^((?:\(\.{1,3}\))+)(.+)$/.exec(folder)
      if (other) return other[1]!.includes('(...)') ? [other[2]!] : [...route, other[2]!]
      return /^\(.*\)$|^@/.test(folder) ? route : [...route, decodeURIComponent(folder)]
    }, [])
}

function areaOf(path: string): Entry['area'] {
  const route = routeOf(path) ?? []
  // Any intercepted page with that name, wherever it is counted from.
  if (route[0] === 'admin' || /\(\.+\)admin(\/|$)/.test(path)) return 'admin'
  return route[0] === 'customer' ? 'customer' : null
}

/** The entries of one file. `path` decides whether Next.js calls it. */
export function scan(path: string, text: string): Entry[] {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const area = areaOf(path)

  // Only the real guards count, not a function that has their name.
  const imported = new Set<string>()
  const declared = new Map<string, ts.Node>()
  for (const statement of file.statements) {
    if (
      ts.isImportDeclaration(statement) &&
      (statement.moduleSpecifier as ts.StringLiteral).text === ACCESS
    ) {
      const names = statement.importClause?.namedBindings
      if (names && ts.isNamedImports(names)) {
        for (const { name, propertyName } of names.elements) if (!propertyName) imported.add(name.text)
      }
    } else if (ts.isFunctionDeclaration(statement) && statement.name) {
      declared.set(statement.name.text, statement)
    } else if (ts.isVariableStatement(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        if (ts.isIdentifier(name) && initializer) declared.set(name.text, initializer)
      }
    }
  }

  // Any other thing of that name in the file, such as an argument, could stand before the real one.
  const shadow = (node: ts.Node) => {
    const names =
      ts.isParameter(node) ||
      ts.isVariableDeclaration(node) ||
      ts.isBindingElement(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isClassDeclaration(node) ||
      ts.isClassExpression(node)
    if (names && node.name && ts.isIdentifier(node.name)) imported.delete(node.name.text)
    ts.forEachChild(node, shadow)
  }
  shadow(file)

  const calls = (node: ts.Node): boolean =>
    ts.isCallExpression(node) ||
    ts.isNewExpression(node) ||
    ts.isAwaitExpression(node) ||
    ts.isTaggedTemplateExpression(node) ||
    !!ts.forEachChild(node, calls)

  /** `params` or `props.searchParams`, which a page may need first. They hold what the visitor typed. */
  const isInput = (node: ts.Expression) =>
    /^(params|searchParams)$/.test(
      ts.isIdentifier(node) ? node.text : ts.isPropertyAccessExpression(node) ? node.name.text : '',
    )

  /** The guard that is awaited before anything else happens in the function. */
  function guardOf(node: ts.Node | undefined): Entry['guard'] {
    if (!isCallable(node) || !node.body || !ts.isBlock(node.body)) return null
    // The body of a generator waits until somebody asks for a value; arguments run before the body.
    if (node.asteriskToken || node.parameters.some(calls)) return null
    for (const statement of node.body.statements) {
      if (ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression)) continue
      const first = ts.isExpressionStatement(statement)
        ? statement.expression
        : ts.isVariableStatement(statement)
          ? statement.declarationList.declarations[0]?.initializer
          : undefined
      if (!first || !ts.isAwaitExpression(first)) return null
      const waited = first.expression
      if (ts.isCallExpression(waited) && ts.isIdentifier(waited.expression)) {
        const name = waited.expression.text
        const guard = GUARDS.find((known) => known === name)
        return guard && imported.has(guard) ? guard : null
      }
      const alone = !ts.isVariableStatement(statement) || statement.declarationList.declarations.length === 1
      if (!isInput(waited) || !alone) return null
      // `const { id = wipe() } = await params`
      if (ts.isVariableStatement(statement) && calls(statement.declarationList.declarations[0]!.name))
        return null
    }
    return null
  }

  const exported = new Map<string, ts.Node | undefined>()
  for (const statement of file.statements) {
    const modifiers = ts.canHaveModifiers(statement) ? (ts.getModifiers(statement) ?? []) : []
    const has = (kind: ts.SyntaxKind) => modifiers.some((modifier) => modifier.kind === kind)
    if (ts.isExportAssignment(statement)) {
      const { expression } = statement
      exported.set('default', ts.isIdentifier(expression) ? declared.get(expression.text) : expression)
    } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly) {
      if (!statement.exportClause) exported.set('*', undefined)
      else if (ts.isNamedExports(statement.exportClause)) {
        for (const { name, propertyName, isTypeOnly } of statement.exportClause.elements) {
          const inner = statement.moduleSpecifier ? undefined : declared.get((propertyName ?? name).text)
          if (!isTypeOnly) exported.set(name.text, inner)
        }
      }
    } else if (has(ts.SyntaxKind.ExportKeyword)) {
      if (ts.isFunctionDeclaration(statement)) {
        exported.set(has(ts.SyntaxKind.DefaultKeyword) ? 'default' : statement.name!.text, statement)
      } else if (ts.isVariableStatement(statement)) {
        for (const { name, initializer } of statement.declarationList.declarations) {
          exported.set(name.getText(), initializer)
        }
      }
    }
  }

  const entries: Entry[] = []
  const add = (name: string, node: ts.Node | undefined) => entries.push({ name, area, guard: guardOf(node) })

  const base = path.split('/').at(-1)!
  const inApp = routeOf(path) !== null
  if ((inApp && SPECIAL.test(base)) || /^(src\/)?pages\//.test(path)) add(path, exported.get('default'))
  if (inApp) {
    const isRoute = /^route\.[jt]sx?$/.test(base)
    for (const [name, node] of exported) {
      const called = isRoute
        ? METHODS.has(name) || name === '*'
        : SPECIAL.test(base) && (BESIDE_A_PAGE.has(name) || name === '*')
      if (called) add(`${path} ${name}`, node)
    }
  }
  if (begins(file.statements, 'use server')) {
    for (const [name, node] of exported) add(`${path} ${name}`, node)
  } else {
    const visit = (node: ts.Node) => {
      if (
        isCallable(node) &&
        node.body &&
        ts.isBlock(node.body) &&
        begins(node.body.statements, 'use server')
      ) {
        const parent = node.parent
        const name =
          node.name?.getText() ??
          (ts.isVariableDeclaration(parent) ? parent.name.getText() : `line ${lineOf(node)}`)
        add(`${path} ${name}`, node)
      }
      ts.forEachChild(node, visit)
    }
    const lineOf = (node: ts.Node) => file.getLineAndCharacterOfPosition(node.getStart()).line + 1
    visit(file)
  }
  return entries
}

/** What a module takes from others, also by `import()` and `require()`. */
export function importsOf(path: string, text: string): string[] {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const found: string[] = []
  const visit = (node: ts.Node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      found.push((node.moduleSpecifier as ts.StringLiteral).text)
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText() === 'require') &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      found.push(node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

// What never becomes part of the site. Every other folder is read, also one that is new.
const NOT_THE_SITE = new Set([
  ...['.claude', '.git', '.github', '.history', '.specify', '.superpowers', '.vscode'],
  ...['.next', '.next-accounts', '.stryker-tmp', '.vercel', 'build', 'coverage', 'out', 'playwright-report'],
  ...['reports', 'test-results', 'test-results-accounts'],
  ...['assets', 'data', 'docs', 'e2e', 'public', 'scripts', 'specs', 'supabase', 'tests', 'tools'],
])
const TEST_SETTINGS = /^(playwright|vitest|stryker)\./

/** The source files of the site, with their text. */
export function sources(root: string): { path: string; text: string }[] {
  const walk = (folder: string): string[] =>
    readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
      const path = posix.join(folder, entry.name)
      if (entry.isDirectory()) {
        const skipped = entry.name === 'node_modules' || NOT_THE_SITE.has(path)
        return skipped ? [] : walk(path)
      }
      const isSource =
        /\.[cm]?[jt]sx?$/.test(entry.name) && !(folder === '' && TEST_SETTINGS.test(entry.name))
      return isSource ? [path] : []
    })
  return walk('').map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }))
}

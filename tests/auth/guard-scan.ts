import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'

// Finds everything a browser can call, and whether it begins by asking who is calling (FR-001).

export type Entry = { name: string; guard: 'requireUser' | 'requireAdmin' | null }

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

/** The entries of one file. `path` decides whether it is a page or a route. */
export function scan(path: string, text: string): Entry[] {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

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

  /** The guard that is awaited as a step of its own in the body: not inside an `if`, a `try` or a callback. */
  function guardOf(node: ts.Node | undefined): Entry['guard'] {
    if (!isCallable(node) || !node.body || !ts.isBlock(node.body)) return null
    for (const statement of node.body.statements) {
      // What is returned before the guard is reached was not guarded.
      if (ts.isReturnStatement(statement) || ts.isIfStatement(statement)) return null
      const awaited = ts.isExpressionStatement(statement)
        ? [statement.expression]
        : ts.isVariableStatement(statement)
          ? statement.declarationList.declarations.map(({ initializer }) => initializer)
          : []
      for (const expression of awaited) {
        if (!expression || !ts.isAwaitExpression(expression)) continue
        const call = expression.expression
        if (!ts.isCallExpression(call) || !ts.isIdentifier(call.expression)) continue
        const name = call.expression.text
        const guard = GUARDS.find((known) => known === name)
        if (guard && imported.has(guard)) return guard
      }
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
  const add = (name: string, node: ts.Node | undefined) => entries.push({ name, guard: guardOf(node) })

  if (/(^|\/)page\.[jt]sx?$/.test(path)) add(path, exported.get('default'))
  if (/(^|\/)route\.[jt]sx?$/.test(path)) {
    for (const [name, node] of exported) if (METHODS.has(name) || name === '*') add(`${path} ${name}`, node)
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

/** The source files of the app, with their text. Tests, scripts and generated files are not part of it. */
export function sources(root: string): { path: string; text: string }[] {
  const folders = ['app', 'components', 'lib', 'emails']
  const files = readdirSync(root)
    .filter((name) => /\.[cm]?[jt]sx?$/.test(name) && !/^(playwright|vitest)\./.test(name))
    .map((name) => join(root, name))
  for (const folder of folders) {
    try {
      const inside = readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
      files.push(
        ...inside.filter((name) => /\.[cm]?[jt]sx?$/.test(name)).map((name) => join(root, folder, name)),
      )
    } catch {
      // A folder that a later task makes.
    }
  }
  return files.map((file) => ({ path: relative(root, file), text: readFileSync(file, 'utf8') }))
}

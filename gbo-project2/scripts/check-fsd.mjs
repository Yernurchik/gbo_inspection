import ts from 'typescript';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const layers = ['shared', 'entities', 'features', 'widgets', '_pages', '_app'];
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.(tsx?|mjs)$/.test(name) ? [path] : [];
  });
}
const files = [...walk(join(root, 'src')), ...walk(join(root, 'app'))],
  errors = [];
for (const file of files) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const current = relative(join(root, 'src'), file).split('/');
  const imports = [];
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      imports.push(node.moduleSpecifier.text);
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      imports.push(node.arguments[0].text);
    ts.forEachChild(node, visit);
  }
  visit(source);
  for (const spec of imports) {
    if (!spec.startsWith('@/') && !spec.startsWith('.')) continue;
    const target = spec.startsWith('@/')
      ? spec.slice(2).split('/')
      : relative(join(root, 'src'), resolve(dirname(file), spec)).split('/');
    if (!layers.includes(target[0])) continue;
    const [from, slice] = current,
      [to, targetSlice] = target;
    const sameSlice = from === to && slice === targetSlice;
    if (layers.includes(from)) {
      if (layers.indexOf(to) > layers.indexOf(from))
        errors.push(`${relative(root, file)}: upward import ${spec}`);
      if (from === to && !sameSlice && !['_app', 'shared'].includes(from))
        errors.push(`${relative(root, file)}: cross-slice import ${spec}`);
    }
    if (
      !sameSlice &&
      !['_app', 'shared'].includes(to) &&
      target.length > 2 &&
      !/^index(?:\.server)?(?:\.tsx?)?$/.test(target[2])
    )
      errors.push(`${relative(root, file)}: bypasses public API ${spec}`);
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(
  `FSD: ${files.length} source files checked; downward dependencies and public APIs respected.`,
);

#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * The responses of the API docs, read from the code: every route handler's TypeScript return type (what the
 * web app reads, from @servix/types or the query that builds it) as OpenAPI 3.0 schemas, the shared types as
 * named components. Written to apps/api/openapi/responses.json, which core/http/openapi-document.ts adds to the
 * document. The input (bodies, queries, path parameters) comes from the Zod schemas instead.
 *
 *   node scripts/openapi-responses.mjs           write the file (after changing a handler or a response type)
 *   node scripts/openapi-responses.mjs --check   fail when the file is not up to date (part of `typecheck`)
 *
 * Needs the workspace packages built (their .d.ts), as the typecheck does.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const API = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(API, 'openapi', 'responses.json');
const HTTP = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'All', 'Options', 'Head']);

const config = ts.getParsedCommandLineOfConfigFile(join(API, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => fail(ts.flattenDiagnosticMessageText(d.messageText, '\n')) });
// The host agent's sources too: most server routes answer what the agent answered.
const agentConfig = ts.getParsedCommandLineOfConfigFile(join(API, '../host-agent/tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
const program = ts.createProgram({ rootNames: [...config.fileNames, ...(agentConfig?.fileNames ?? [])], options: { ...config.options, noEmit: true } });
const checker = program.getTypeChecker();
const agentRoutes = collectAgentRoutes();

/** @type {Record<string, unknown>} */
const schemas = {};
/** component name → the symbol it was made for, so two types of one name get two components */
const owners = new Map();
/** symbol → component name */
const names = new Map();
/** routes whose response could not be described: the docs test lists them */
const untyped = [];
/** `@Body()`, `@Query()` or `@Param()` without a Zod schema: input the docs cannot show */
const unchecked = [];

const operations = {};
for (const file of program.getSourceFiles()) {
  if (!file.fileName.endsWith('.controller.ts') || file.isDeclarationFile) continue;
  for (const cls of file.statements.filter(ts.isClassDeclaration)) {
    if (!cls.name || !decorator(cls, 'Controller')) continue;
    for (const m of cls.members.filter(ts.isMethodDeclaration)) {
      if (!ts.getDecorators(m)?.some((d) => HTTP.has(callee(d)))) continue;
      const key = `${cls.name.text}_${m.name.getText(file)}`;
      const at = `${relative(API, file.fileName)}:${file.getLineAndCharacterOfPosition(m.getStart()).line + 1} ${key}`;
      if (m.parameters.some((p) => ts.getDecorators(p)?.some((d) => ['Body', 'Query', 'Param'].includes(callee(d)) && ts.isCallExpression(d.expression) && !d.expression.arguments.some((a) => !ts.isStringLiteral(a))))) unchecked.push(at);
      // The handler writes the response itself (a file, a picture, a redirect): its controller says what with @ApiResponse.
      if (m.parameters.some((p) => rawResponse(p))) continue;
      let type = returned(checker.getSignatureFromDeclaration(m));
      // `host.run(…, '/v1/dns/config', …)`, `agent.post('/v1/…')` without a type: what that route of the agent returns.
      if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) type = agentRoutes.get(agentCall(m) ?? '') ?? type;
      operations[key] = body(type, at);
    }
  }
}

// Where a gap is, not on which line: the file does not change when code above a handler moves.
const where = (list) => [...new Set(list.map((w) => w.replace(/:\d+ /, ' ')))].sort();
const out = `${JSON.stringify({ operations: sorted(operations), schemas: sorted(schemas), untyped: where(untyped), unchecked: where(unchecked) }, null, 1)}\n`;
if (process.argv.includes('--check')) {
  let now = '';
  try {
    now = readFileSync(OUT, 'utf8');
  } catch {}
  if (now !== out) fail(`${relative(process.cwd(), OUT)} is out of date: run pnpm --filter @servix/api docs:responses and commit it`);
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, out);
  console.log(`${Object.keys(operations).length} routes, ${Object.keys(schemas).length} shared types → ${relative(process.cwd(), OUT)}`);
  if (untyped.length) console.log(`Not typed (${untyped.length}):\n  ${untyped.join('\n  ')}`);
  if (unchecked.length) console.log(`Input without a Zod schema (${unchecked.length}):\n  ${unchecked.join('\n  ')}`);
}

function returned(sig) {
  const t = checker.getReturnTypeOfSignature(sig);
  return checker.getAwaitedType(t) ?? t;
}

/** The agent's route table entries ('POST /v1/dns/config': ({ body }) => setDns(body)), with what each returns. */
function collectAgentRoutes() {
  const routes = new Map();
  const agentSrc = join(API, '../host-agent/src/');
  for (const file of program.getSourceFiles()) {
    if (!file.fileName.startsWith(agentSrc)) continue;
    const visit = (node) => {
      if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name) && /^(GET|POST|PUT|PATCH|DELETE) \/v1\//.test(node.name.text)) {
        const init = node.initializer;
        const sig = ts.isFunctionLike(init) ? checker.getSignatureFromDeclaration(init) : checker.getTypeAtLocation(init).getCallSignatures()[0];
        if (sig) routes.set(node.name.text, returned(sig));
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return routes;
}

/** The agent route a handler calls itself ("POST /v1/dns/config"), when it calls exactly one. */
function agentCall(method) {
  const found = new Set();
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      const first = node.arguments[0];
      // agent.json('DELETE', '/v1/…'): the method is the first argument.
      const verb = name === 'json' && first && ts.isStringLiteral(first) ? first.text : { get: 'GET', post: 'POST', run: 'POST', upload: 'PUT', delete: 'DELETE' }[name];
      for (const arg of node.arguments) {
        const path = literalPath(arg);
        if (path && verb) found.add(`${verb} ${path}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  if (method.body) visit(method.body);
  return found.size === 1 ? [...found][0] : undefined;
}

/** '/v1/dns/config', `/v1/packages/search?q=${q}` → the path; undefined when a part of the path is computed. */
function literalPath(node) {
  let text;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) text = node.text;
  else if (ts.isTemplateExpression(node)) text = node.head.text + node.templateSpans.map((s) => `\0${s.literal.text}`).join('');
  if (!text?.startsWith('/v1/')) return undefined;
  const path = text.split('?')[0];
  return path.includes('\0') ? undefined : path;
}

/** What a handler's return value becomes on the wire: JSON, or no body at all. */
function body(type, where) {
  if (type.flags & (ts.TypeFlags.Void | ts.TypeFlags.Undefined | ts.TypeFlags.Never)) return { body: false };
  // Express sends a string as it is.
  if (type.flags & ts.TypeFlags.StringLike) return { body: true, contentType: 'text/html', schema: { type: 'string' } };
  const schema = convert(type, { where, stack: [] });
  return { body: true, contentType: 'application/json', schema };
}

/** @returns {Record<string, unknown>} an OpenAPI 3.0 schema */
function convert(type, ctx) {
  const f = type.flags;
  if (f & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
    // Record<string, unknown> is any JSON object on purpose (Docker's inspect, audit metadata); anything else is a gap.
    if (!ctx.where.endsWith('[key]')) untyped.push(ctx.where);
    return {};
  }
  if (f & ts.TypeFlags.Null) return { nullable: true };
  if (f & ts.TypeFlags.BooleanLiteral) return { type: 'boolean', enum: [type.intrinsicName === 'true'] };
  if (f & ts.TypeFlags.StringLiteral) return { type: 'string', enum: [type.value] };
  if (f & ts.TypeFlags.NumberLiteral) return { type: 'number', enum: [type.value] };
  if (f & ts.TypeFlags.TemplateLiteral) return { type: 'string' };
  if (f & ts.TypeFlags.String) return { type: 'string' };
  if (f & ts.TypeFlags.Number) return { type: 'number' };
  if (f & ts.TypeFlags.Boolean) return { type: 'boolean' };
  if (f & ts.TypeFlags.BigInt) return { type: 'integer' };
  if (f & ts.TypeFlags.Enum && type.isUnion()) return union(type, ctx);
  if (type.isUnion()) return named(type, ctx) ?? union(type, ctx);
  if (type.isIntersection()) {
    // A branded primitive (string & { __brand }) is the primitive.
    const primitive = type.types.find((t) => t.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike));
    if (primitive) return convert(primitive, ctx);
    return named(type, ctx) ?? object(type, ctx);
  }
  if (f & ts.TypeFlags.Object) {
    const sym = type.getSymbol();
    if (sym?.name === 'Date' && fromLib(sym)) return { type: 'string', format: 'date-time' };
    if (checker.isArrayType(type)) return { type: 'array', items: convert(checker.getTypeArguments(type)[0], ctx) };
    if (checker.isTupleType(type)) {
      const items = checker.getTypeArguments(type).map((t) => convert(t, ctx));
      return { type: 'array', items: items.length === 1 ? items[0] : { anyOf: unique(items) }, minItems: items.length, maxItems: items.length };
    }
    if (sym && fromLib(sym) && ['Map', 'Set', 'WeakMap', 'WeakSet'].includes(sym.name)) return { type: 'object' };
    if (sym?.name === 'Buffer' || sym?.name === 'Uint8Array') return { type: 'object', description: 'A Buffer as JSON: { type: "Buffer", data: number[] }' };
    // Prisma's JSON columns: any JSON value. JsonArray is an interface (it extends Array), the others type aliases.
    const jsonName = type.aliasSymbol?.name ?? sym?.name;
    if (jsonName && /^(Input)?Json(Value|Object|Array)$/.test(jsonName)) return { description: 'Any JSON value' };
    return named(type, ctx) ?? object(type, ctx);
  }
  untyped.push(ctx.where);
  return {};
}

function union(type, ctx) {
  let nullable = false;
  const parts = [];
  for (const t of type.types) {
    if (t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)) continue;
    if (t.flags & ts.TypeFlags.Null) nullable = true;
    else parts.push(t);
  }
  /** @type {Record<string, unknown>} */
  let s;
  const literals = (flag) => parts.length > 0 && parts.every((t) => t.flags & flag);
  if (literals(ts.TypeFlags.StringLiteral)) s = { type: 'string', enum: parts.map((t) => t.value) };
  else if (literals(ts.TypeFlags.NumberLiteral)) s = { type: 'number', enum: parts.map((t) => t.value) };
  else if (literals(ts.TypeFlags.BooleanLiteral)) s = { type: 'boolean' };
  else {
    // `boolean` is true | false: one boolean among the others.
    const bools = parts.filter((t) => t.flags & ts.TypeFlags.BooleanLiteral);
    const rest = parts.filter((t) => !(t.flags & ts.TypeFlags.BooleanLiteral)).map((t) => convert(t, ctx));
    const all = unique(bools.length === 2 ? [{ type: 'boolean' }, ...rest] : [...bools.map((t) => convert(t, ctx)), ...rest]);
    s = all.length === 1 ? all[0] : all.length === 0 ? {} : { anyOf: all };
  }
  if (!nullable) return s;
  return s.$ref ? { allOf: [s], nullable: true } : { ...s, nullable: true };
}

/** A shared type of the workspace (an interface or a named type, not a generic one) becomes a component. */
function named(type, ctx) {
  const sym = type.aliasSymbol && !type.aliasTypeArguments?.length ? type.aliasSymbol : objectSymbol(type);
  if (!sym || !ours(sym)) return undefined;
  let name = names.get(sym);
  if (!name) {
    name = sym.name;
    for (let i = 2; owners.has(name) && owners.get(name) !== sym; i++) name = `${sym.name}${i}`;
    owners.set(name, sym);
    names.set(sym, name);
    schemas[name] = {};
    const s = type.aliasSymbol === sym && type.isUnion() ? union(type, ctx) : object(type, ctx);
    const doc = docs(sym);
    schemas[name] = doc && !s.$ref ? { description: doc, ...s } : s;
  }
  return { $ref: `#/components/schemas/${name}` };
}

function objectSymbol(type) {
  if (!(type.flags & ts.TypeFlags.Object)) return undefined;
  // An instantiated generic (Page<Notification>) is drawn in place.
  if (type.objectFlags & ts.ObjectFlags.Reference && checker.getTypeArguments(type).length) return undefined;
  const sym = type.getSymbol();
  if (!sym || sym.name.startsWith('__')) return undefined;
  return sym.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.Class) ? sym : undefined;
}

function object(type, ctx) {
  // A type that holds itself, not under a name: drawn once.
  if (ctx.stack.includes(type)) return { type: 'object' };
  const inner = { ...ctx, stack: [...ctx.stack, type] };
  const properties = {};
  const required = [];
  for (const prop of checker.getPropertiesOfType(type)) {
    const decl = prop.valueDeclaration ?? prop.declarations?.[0];
    const t = decl ? checker.getTypeOfSymbolAtLocation(prop, decl) : checker.getTypeOfSymbol(prop);
    // JSON drops functions and undefined.
    if (t.getCallSignatures().length || t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void | ts.TypeFlags.Never)) continue;
    const optional = prop.flags & ts.SymbolFlags.Optional || (t.isUnion() && t.types.some((u) => u.flags & ts.TypeFlags.Undefined));
    let s = convert(t, { ...inner, where: `${ctx.where} .${prop.name}` });
    const doc = docs(prop);
    if (doc) s = s.$ref ? { allOf: [s], description: doc } : { ...s, description: doc };
    properties[prop.name] = s;
    if (!optional) required.push(prop.name);
  }
  /** @type {Record<string, unknown>} */
  const s = { type: 'object' };
  if (Object.keys(properties).length) s.properties = properties;
  if (required.length) s.required = required;
  const index = checker.getIndexInfosOfType(type).find((i) => i.keyType.flags & (ts.TypeFlags.String | ts.TypeFlags.Number));
  if (index) s.additionalProperties = convert(index.type, { ...inner, where: `${ctx.where} [key]` });
  return s;
}

function docs(sym) {
  const text = ts.displayPartsToString(sym.getDocumentationComment(checker)).trim();
  return text || undefined;
}

/** Declared in the workspace's own code, not in a dependency or the standard library. */
function ours(sym) {
  const decl = sym.declarations?.[0];
  if (!decl) return false;
  const file = decl.getSourceFile().fileName;
  return !file.includes('/node_modules/') && !file.includes('/generated/');
}

function fromLib(sym) {
  return !!sym.declarations?.some((d) => program.isSourceFileDefaultLibrary(d.getSourceFile()) || d.getSourceFile().fileName.includes('/typescript/lib/'));
}

function decorator(node, name) {
  return ts.getDecorators(node)?.some((d) => callee(d) === name);
}

function callee(d) {
  const e = d.expression;
  return ts.isCallExpression(e) ? e.expression.getText() : e.getText();
}

/** `@Res() res` without `{ passthrough: true }`: the handler sends the response itself. */
function rawResponse(p) {
  return ts.getDecorators(p)?.some((d) => {
    if (callee(d) !== 'Res' && callee(d) !== 'Response') return false;
    const arg = ts.isCallExpression(d.expression) ? d.expression.arguments[0] : undefined;
    return !(arg && /passthrough\s*:\s*true/.test(arg.getText()));
  });
}

function unique(list) {
  const seen = new Set();
  return list.filter((s) => {
    const k = JSON.stringify(s);
    return !seen.has(k) && seen.add(k);
  });
}

function sorted(o) {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

/**
 * Lädt die modulare App-Logik aus js/app.js (und ihren ./js/*.js ES-Modulen) ohne Browser:
 * die ES-Module werden synchron aufgelöst und in einer Node-VM mit schlanker DOM-Attrappe ausgeführt.
 * Über window.__IRONLOG_TEST__ gibt die App ihre reinen Funktionen heraus und startet dabei NICHT
 * (kein boot(), kein Service Worker, kein Speicherzugriff).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Attrappe, die jeden Zugriff verkraftet: Funktionen geben wieder Attrappen zurück. */
function permissive(name = 'stub') {
  const fn = function () { return permissive(`${name}()`); };
  return new Proxy(fn, {
    get(target, prop) {
      if (prop === Symbol.toPrimitive) return () => '';
      if (prop === Symbol.iterator) return function* () {};
      if (prop === 'then') return undefined;
      if (prop === 'length') return 0;
      if (prop in target && prop !== 'name') return target[prop];
      return permissive(`${name}.${String(prop)}`);
    },
    set() { return true; },
    apply() { return permissive(`${name}()`); },
    construct() { return permissive(`new ${name}`); }
  });
}

/**
 * Wandelt ein ES-Modul in ein Skript um: Importe werden zu einer Liste, Exporte zu Gettern.
 * So bleiben die Bindungen „lebendig“ wie in echten ES-Modulen – auch bei gegenseitigen Importen.
 */
function transformEsm(source) {
  const imports = [];   // { spec, names: [[hier, dort]] }
  const exported = [];  // [außen, innen]

  // Top-level multiline/singleline imports: import { ... } from './x.js';  bzw.  import './x.js';
  let out = source.replace(/^import\s*(?:\{([\s\S]*?)\}\s*from\s*)?['"]([^'"]+)['"];?/gm, (_, names, spec) => {
    const pairs = (names || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const m = part.match(/^([$\w]+)\s+as\s+([$\w]+)$/);
        return m ? [m[2], m[1]] : [part, part];
      });
    imports.push({ spec, names: pairs });
    return '';
  });

  // Top-level export const/let/var, function, async function, class
  out = out.replace(/^export\s+(const|let|var|async\s+function|function|class)\s+([$\w]+)/gm, (_, decl, name) => {
    exported.push([name, name]);
    return `${decl} ${name}`;
  });
  // Top-level export { a, b }
  out = out.replace(/^export\s*\{([^}]+)\};?/gm, (_, list) => {
    for (const part of list.split(',').map((s) => s.trim()).filter(Boolean)) {
      const m = part.match(/^([$\w]+)\s+as\s+([$\w]+)$/);
      if (m) exported.push([m[2], m[1]]);
      else exported.push([part, part]);
    }
    return '';
  });

  // Die Getter werden VOR dem Rumpf angemeldet (Funktionen sind dann schon da; const/let erst nach ihrer Zeile).
  const getters = exported.map(([ext, local]) => `${JSON.stringify(ext)}: { enumerable: true, get() { return ${local}; } }`);
  const code = `(function(__imports, __exp){ with (__imports) { (function () { 'use strict'; Object.defineProperties(__exp, { ${getters.join(', ')} });\n${out}\n}).call(undefined); } })`;
  return { imports, exported, code };
}

export function loadApp({ now = null } = {}) {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    key: (i) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
    clear: () => store.clear()
  };
  const document = permissive('document');
  const RealDate = Date;
  const FakeDate = now === null ? Date : class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [now])); }
    static now() { return new RealDate(now).getTime(); }
  };
  const test = {};
  const window = {
    __IRONLOG_TEST__: test,
    document,
    localStorage,
    navigator: { userAgent: 'node', onLine: false, vibrate: () => false },
    location: { protocol: 'file:', href: 'file:///index.html', search: '', hash: '' },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame: (f) => setTimeout(f, 0), cancelAnimationFrame: (t) => clearTimeout(t),
    getComputedStyle: () => permissive('style'),
    scrollTo() {}, history: permissive('history'), screen: {},
    setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask,
    Intl, Date: FakeDate, Math, JSON, Promise, Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Boolean,
    Symbol, Error, TypeError, RangeError, RegExp, Proxy, Reflect, URL, URLSearchParams, TextEncoder, TextDecoder,
    AbortController, structuredClone, console, isFinite, isNaN, parseFloat, parseInt, encodeURIComponent, decodeURIComponent
  };
  window.window = window;
  window.self = window;
  window.globalThis = window;

  const moduleCache = new Map();
  const links = [];
  function requireModule(fromFile, spec) {
    const absPath = resolve(dirname(fromFile), spec);
    if (moduleCache.has(absPath)) return moduleCache.get(absPath);
    const exp = {};
    moduleCache.set(absPath, exp);
    const { imports, code } = transformEsm(readFileSync(absPath, 'utf8'));
    const bindings = Object.create(null);
    for (const { spec: childSpec, names } of imports) {
      const dep = requireModule(absPath, childSpec);
      for (const [local, orig] of names) {
        // nur Getter: Zuweisen an einen Import wirft wie in echten Modulen
        Object.defineProperty(bindings, local, { enumerable: true, get: () => dep[orig] });
        links.push({ from: absPath, childSpec, dep, orig });
      }
    }
    vm.runInContext(code, ctx, { filename: absPath })(bindings, exp);
    return exp;
  }

  const ctx = vm.createContext(window);
  requireModule(join(root, 'index.html'), './js/app.js');
  for (const { from, childSpec, dep, orig } of links) {
    if (!Object.getOwnPropertyDescriptor(dep, orig)) throw new SyntaxError(`${from}: ${childSpec} exportiert „${orig}“ nicht`);
  }
  if (!test.S) throw new Error('Test-Zugang wurde nicht befüllt (window.__IRONLOG_TEST__)');
  return test;
}

#!/bin/zsh
# Tests im node:test-Stil mit der macOS-Engine (jsc) ausführen, weil auf dem Mac kein Node installiert ist.
# Aufruf: dev/jsc-test.sh (alle Tests, aus jedem Ordner) oder dev/jsc-test.sh test/garmin-workout.test.js …
# Ersetzt node:test und node:assert durch einen kleinen Shim, schreibt relative Importe auf absolute Pfade um.
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
ROOT=${0:A:h:h}
TMP=$(mktemp -d)
cat > $TMP/shim.mjs <<'EOF'
// Vergleich wie node:assert/strict: Schlüssel-Reihenfolge egal, Arrays geordnet, NaN gleich NaN.
const same = (a, b) => {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b) || Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof RegExp) return String(a) === String(b);
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]));
};
const show = (v) => { try { return JSON.stringify(v); } catch (_) { return String(v); } };
const fail = (m) => { throw new Error(m); };
// Erwarteter Fehler: RegExp prüft die Meldung, Funktion/Klasse den Typ, Objekt die Felder.
const checkErr = (e, want) => {
  if (!want) return;
  if (want instanceof RegExp) { if (!want.test(String(e && e.message !== undefined ? e.message : e))) fail(`Fehler «${e && e.message}» passt nicht zu ${want}`); return; }
  if (typeof want === "function") { if (want.prototype && e instanceof want) return; if (want(e) === true) return; fail(`falscher Fehler: ${e}`); }
  if (typeof want === "object") for (const k of Object.keys(want)) {
    const w = want[k], v = e[k];
    if (w instanceof RegExp ? !w.test(v) : !same(v, w)) fail(`${k}: ${v} statt ${w}`);
  }
};
export const assert = {
  equal: (a, b, m) => Object.is(a, b) || fail(m || `${show(a)} !== ${show(b)}`),
  strictEqual: (a, b, m) => Object.is(a, b) || fail(m || `${show(a)} !== ${show(b)}`),
  notEqual: (a, b, m) => !Object.is(a, b) || fail(m || `${show(a)} === ${show(b)}`),
  deepEqual: (a, b, m) => same(a, b) || fail(m || `\n  ist:  ${show(a)}\n  soll: ${show(b)}`),
  deepStrictEqual: (a, b, m) => same(a, b) || fail(m || `\n  ist:  ${show(a)}\n  soll: ${show(b)}`),
  notDeepEqual: (a, b, m) => !same(a, b) || fail(m || "gleich"),
  ok: (v, m) => !!v || fail(m || "nicht wahr"),
  fail: (m) => fail(m || "fehlgeschlagen"),
  match: (s, re, m) => re.test(s) || fail(m || `${s} passt nicht zu ${re}`),
  doesNotMatch: (s, re, m) => !re.test(s) || fail(m || `${s} passt zu ${re}`),
  throws: (fn, want, m) => { try { fn(); } catch (e) { checkErr(e, want); return; } fail(typeof want === "string" ? want : m || "keine Ausnahme"); },
  doesNotThrow: (fn, m) => { try { fn(); } catch (e) { fail(`${typeof m === "string" ? m + ": " : ""}Ausnahme ${e}`); } },
  rejects: async (p, want) => {
    try { await (typeof p === "function" ? p() : p); } catch (e) { checkErr(e, want); return; }
    fail("keine Ablehnung");
  },
};
// process, URLSearchParams und Response fehlen in jsc: kleine Ersatzteile für die Tests.
if (typeof globalThis.process === "undefined") globalThis.process = { execPath: "node", env: {} };
if (typeof globalThis.URLSearchParams === "undefined") {
  const enc = (v) => encodeURIComponent(v).replace(/%20/g, "+");
  const dec = (v) => decodeURIComponent(v.replace(/\+/g, " "));
  globalThis.URLSearchParams = class URLSearchParams {
    constructor(init = "") {
      this.list = [];
      if (typeof init === "string") { for (const part of init.replace(/^\?/, "").split("&")) if (part) { const i = part.indexOf("="); this.list.push(i < 0 ? [dec(part), ""] : [dec(part.slice(0, i)), dec(part.slice(i + 1))]); } }
      else if (Array.isArray(init)) for (const [k, v] of init) this.append(k, v);
      else if (init) for (const k of Object.keys(init)) this.append(k, init[k]);
    }
    append(k, v) { this.list.push([String(k), String(v)]); }
    set(k, v) { this.delete(k); this.append(k, v); }
    get(k) { const e = this.list.find(([n]) => n === k); return e ? e[1] : null; }
    getAll(k) { return this.list.filter(([n]) => n === k).map(([, v]) => v); }
    has(k) { return this.list.some(([n]) => n === k); }
    delete(k) { this.list = this.list.filter(([n]) => n !== k); }
    forEach(fn) { for (const [k, v] of this.list) fn(v, k, this); }
    entries() { return this.list.map((e) => e.slice())[Symbol.iterator](); }
    [Symbol.iterator]() { return this.entries(); }
    toString() { return this.list.map(([k, v]) => enc(k) + "=" + enc(v)).join("&"); }
  };
}
if (typeof globalThis.Response === "undefined") {
  globalThis.Response = class Response {
    constructor(body = "", init = {}) {
      this.body = body == null ? "" : String(body); this.status = init.status ?? 200; this.ok = this.status >= 200 && this.status < 300;
      const h = new Map(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
      this.headers = { get: (k) => h.get(String(k).toLowerCase()) ?? null, has: (k) => h.has(String(k).toLowerCase()) };
    }
    async text() { return this.body; }
    async json() { return JSON.parse(this.body); }
    clone() { return new Response(this.body, { status: this.status }); }
  };
}
if (typeof globalThis.TextEncoder === "undefined") {
  globalThis.TextEncoder = class TextEncoder {
    encode(str = "") { const bin = unescape(encodeURIComponent(str)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); }
  };
  globalThis.TextDecoder = class TextDecoder {
    decode(bytes = new Uint8Array()) { let bin = ""; for (const b of bytes) bin += String.fromCharCode(b); return decodeURIComponent(escape(bin)); }
  };
}
if (typeof globalThis.btoa === "undefined") {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  globalThis.btoa = (bin) => { let out = ""; for (let i = 0; i < bin.length; i += 3) { const [a, b, c] = [bin.charCodeAt(i), bin.charCodeAt(i + 1), bin.charCodeAt(i + 2)]; const n = (a << 16) | ((b || 0) << 8) | (c || 0); out += A[n >> 18 & 63] + A[n >> 12 & 63] + (i + 1 < bin.length ? A[n >> 6 & 63] : "=") + (i + 2 < bin.length ? A[n & 63] : "="); } return out; };
  globalThis.atob = (s) => { s = s.replace(/=+$/, ""); let out = "", buf = 0, bits = 0; for (const ch of s) { buf = (buf << 6) | A.indexOf(ch); bits += 6; if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 255); } } return out; };
}
// URL fehlt in jsc: kleiner Ersatz für absolute Adressen und relative Pfade (file:, http:, https:).
if (typeof globalThis.URL === "undefined") {
  const norm = (path) => { const out = []; for (const seg of path.split("/")) { if (seg === "..") out.pop(); else if (seg !== ".") out.push(seg); } return out.join("/"); };
  globalThis.URL = class URL {
    constructor(u, base) {
      u = String(u);
      let m = /^([a-z][a-z0-9+.-]*:)(?:\/\/([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(u);
      if (!m) {
        if (base === undefined) throw new TypeError("Invalid URL: " + u);
        const b = new URL(base);
        const [, rest = "", q = "", h = ""] = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(u) || [];
        const path = rest.startsWith("/") ? rest : b.pathname.replace(/[^/]*$/, "") + rest;
        m = [null, b.protocol, b.host, norm(path), q || (rest ? "" : b.search), h];
      } else m[3] = norm(m[3] || "/");
      this.protocol = m[1].toLowerCase(); this.host = m[2] || ""; this.hostname = this.host.replace(/:\d+$/, "");
      this.port = (/:(\d+)$/.exec(this.host) || [, ""])[1];
      this.pathname = m[3] || "/"; this.search = m[4] && m[4] !== "?" ? m[4] : ""; this.hash = m[5] || "";
      this.searchParams = new URLSearchParams(this.search);
    }
    get origin() { return this.protocol + "//" + this.host; }
    get href() { const q = String(this.searchParams); return this.protocol + "//" + this.host + this.pathname + (q ? "?" + q : "") + this.hash; }
    toString() { return this.href; }
  };
}
let failed = 0, passed = 0;
const queue = [];
export const test = (name, fn) => queue.push([name, fn]);
export async function done() {
  for (const [name, fn] of queue) {
    try { await fn(); passed++; print("ok   " + name); }
    catch (e) { failed++; print("FEHLER " + name + ": " + e.message); }
  }
  print(`${passed} ok, ${failed} Fehler`);
  if (failed) throw new Error("Tests gescheitert");
}
EOF
# Ersatz für node:fs, node:path, node:os, node:child_process (nur was die Tests brauchen).
# readdirSync kennt nur die Ordner, die hier vorab aufgelistet werden.
dirs="{"; for d in src test plans; do
  names=(${ROOT}/$d/*(N:t)); list=""; for n in $names; do list="$list\"$n\","; done
  dirs="$dirs\"$ROOT/$d\":[${list%,}],"
done; dirs="${dirs%,}}"
cat > $TMP/node.mjs <<EOF
const DIRS = $dirs;
const TMPDIR = "$TMP";
EOF
cat >> $TMP/node.mjs <<'EOF'
const toPath = (p) => (typeof p === "string" ? p : p.pathname).replace(/^file:\/\//, "");
export const readFileSync = (p) => readFile(toPath(p));
export const writeFileSync = (p, data) => { writeFile(toPath(p), String(data)); };
export const readdirSync = (p) => {
  const key = toPath(p).replace(/\/+$/, "");
  if (!DIRS[key]) throw new Error("readdirSync im Test-Werkzeug unbekannt: " + key);
  return DIRS[key].slice();
};
// Liefert den vorhandenen Werkzeug-Ordner, weil jsc keine Ordner anlegen kann.
export const mkdtempSync = () => TMPDIR;
export const tmpdir = () => TMPDIR;
export const join = (...parts) => parts.join("/").replace(/\/+/g, "/");
// node --check → Syntaxprüfung von jsc; Fehlertext in stderr wie bei Node.
export const execFileSync = (cmd, args) => {
  const file = args[args.length - 1];
  try { checkModuleSyntax(readFile(file)); } catch (e) { const err = new Error(String(e)); err.stderr = String(e); throw err; }
  return "";
};
EOF
rc=0
(( $# )) || set -- $ROOT/test/*.test.js
for f in "$@"; do
  src=${f:A}; dir=${src:h}; out=$TMP/${src:t:r}.mjs
  sed -e "s#^import { test } from \"node:test\";#import { test, done } from \"$TMP/shim.mjs\";#" \
      -e "s#^import test from \"node:test\";#import { test, done } from \"$TMP/shim.mjs\";#" \
      -e "s#from \"node:fs\";#from \"$TMP/node.mjs\";#" \
      -e "s#from \"node:path\";#from \"$TMP/node.mjs\";#" \
      -e "s#from \"node:os\";#from \"$TMP/node.mjs\";#" \
      -e "s#from \"node:child_process\";#from \"$TMP/node.mjs\";#" \
      -e "s#import\.meta\.url#\"file://$src\"#g" \
      -e "s#^import assert from \"node:assert/strict\";#import { assert } from \"$TMP/shim.mjs\";#" \
      -e "s#from \"\\./#from \"$dir/#g" -e "s#from \"\\.\\./#from \"$dir/../#g" -e "s#import(\"\\./#import(\"$dir/#g" -e "s#import(\"\\.\\./#import(\"$dir/../#g" "$src" > $out
  echo "await done();" >> $out
  print "== $f"
  $JSC -m $out || rc=1
done
rm -rf $TMP
exit $rc

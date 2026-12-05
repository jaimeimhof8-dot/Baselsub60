#!/bin/zsh
# Tests im node:test-Stil mit der macOS-Engine (jsc) ausführen, weil auf dem Mac kein Node installiert ist.
# Aufruf: dev/jsc-test.sh test/garmin-workout.test.js test/garmin-tokens.test.js
# Ersetzt node:test und node:assert durch einen kleinen Shim, schreibt relative Importe auf absolute Pfade um.
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
ROOT=${0:A:h:h}
TMP=$(mktemp -d)
cat > $TMP/shim.mjs <<'EOF'
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fail = (m) => { throw new Error(m); };
export const assert = {
  equal: (a, b, m) => a === b || fail(m || `${JSON.stringify(a)} !== ${JSON.stringify(b)}`),
  strictEqual: (a, b, m) => a === b || fail(m || `${JSON.stringify(a)} !== ${JSON.stringify(b)}`),
  notEqual: (a, b, m) => a !== b || fail(m || `${JSON.stringify(a)} === ${JSON.stringify(b)}`),
  deepEqual: (a, b, m) => same(a, b) || fail(m || `\n  ist:  ${JSON.stringify(a)}\n  soll: ${JSON.stringify(b)}`),
  deepStrictEqual: (a, b, m) => same(a, b) || fail(m || `\n  ist:  ${JSON.stringify(a)}\n  soll: ${JSON.stringify(b)}`),
  notDeepEqual: (a, b, m) => !same(a, b) || fail(m || "gleich"),
  ok: (v, m) => !!v || fail(m || "nicht wahr"),
  match: (s, re, m) => re.test(s) || fail(m || `${s} passt nicht zu ${re}`),
  throws: (fn, m) => { try { fn(); } catch (_) { return; } fail(m || "keine Ausnahme"); },
  rejects: async (p, want) => {
    try { await (typeof p === "function" ? p() : p); } catch (e) {
      if (want && typeof want === "object") for (const k of Object.keys(want)) if (e[k] !== want[k]) fail(`${k}: ${e[k]} statt ${want[k]}`);
      return;
    }
    fail("keine Ablehnung");
  },
};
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
rc=0
for f in "$@"; do
  src=${f:A}; dir=${src:h}; out=$TMP/${src:t:r}.mjs
  sed -e "s#^import { test } from \"node:test\";#import { test, done } from \"$TMP/shim.mjs\";#" \
      -e "s#^import assert from \"node:assert/strict\";#import { assert } from \"$TMP/shim.mjs\";#" \
      -e "s#from \"\\./#from \"$dir/#g" -e "s#from \"\\.\\./#from \"$dir/../#g" -e "s#import(\"\\./#import(\"$dir/#g" -e "s#import(\"\\.\\./#import(\"$dir/../#g" "$src" > $out
  echo "await done();" >> $out
  print "== $f"
  $JSC -m $out || rc=1
done
rm -rf $TMP
exit $rc

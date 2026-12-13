// Supabase Edge Function "garmin": Garmin-Connect-Anbindung pro Nutzer.
// Zwei Wege:
//  1. Offiziell (Standard, seit v153): Garmin Connect Personal API. Jeder erstellt in Garmin Connect einen eigenen Schlüssel
//     (connect.garmin.com/app/settings/personalApiToken, 30–365 Tage gültig) und trägt ihn in der App ein. Die Function tauscht ihn
//     gegen einen 24-Std.-Zugang (personal.connectapi.garmin.com) – kein Passwort, kein Refresh-Token, keine Rotation.
//  2. Inoffiziell (Notlösung): Token-Datei aus python-garminconnect, siehe unten.
// Der Login (mit Garmin-Passwort und ggf. MFA) passiert einmalig auf dem eigenen PC (python-garminconnect, siehe SETUP.md),
// weil Garmin ihn aus Rechenzentren blockiert. Hochgeladen wird nur die Token-Datei garmin_tokens.json – nie das Passwort.
// Die Tokens liegen AES-GCM-verschlüsselt in public.garmin_tokens (kein Zugriff aus der App, nur über diese Function).
// Refresh-Tokens gelten 30 Tage und rotieren; ein Cron ruft alle 6 Std. "refresh-all" auf, damit die Kette nie abreisst.
//
// Deploy: supabase secrets set GARMIN_TOKEN_KEY=<zufällig, ≥32 Zeichen> GARMIN_CRON_SECRET=<zufällig>
//         supabase functions deploy garmin --no-verify-jwt
//
// Body: {action: "connect", apiKey, keyDays?}       → {connected, name, pak: true, keyExp}  (offizieller Schlüssel)
//       {action: "connect", tokens: {di_token, di_refresh_token, di_client_id}} → {connected, name}
//       {action: "status"}                       → {connected, name, refreshExp, lastError, pak, keyExp}
//       {action: "sync", from, to}               → {acts: [...], well: {datum: {...}}, name}
//       {action: "steps", from?, to?}            → {steps: {datum: Anzahl}}  (nur Tagesschritte)
//       {action: "push-workout", name, steps, date?} → {workoutId, scheduled}  (Lauf-Workout in Garmin Connect anlegen, optional auf den Tag legen)
//       Die Personal API kann nur lesen (Workout anlegen = 404, 05.12.2026). Darum: Schlüssel für Daten, alter Login (tok.send) nur fürs Senden.
//       Schlüssel ohne alten Login → {error: "send_login"}.
//       {action: "delete-workout", workoutId}     → {ok}  (Workout in Garmin Connect löschen; schon weg = ok)
//       {action: "disconnect"}                   → {ok}
//       {action: "refresh-all"} + x-cron-secret  → {refreshed, failed}
import { createClient } from "npm:@supabase/supabase-js@2";
import { normalizeAct, normalizeLaps, reduceSeries, typedLaps, reduceWell, reduceZones, relevant } from "./reduce.js";
import { buildWorkout } from "./workout.js";
import { canSend, putSend, sendTok, withKey, withLogin } from "./tokens.js";

const KEY = Deno.env.get("GARMIN_TOKEN_KEY") ?? "";
const CRON = Deno.env.get("GARMIN_CRON_SECRET") ?? "";
// Schlüssel-Tausch über Vercel (gleiches Secret wie GARMIN_RELAY_SECRET bei Vercel). Leer = direkt bei Garmin.
const RELAY_SECRET = Deno.env.get("GARMIN_RELAY_SECRET") ?? "";
const RELAY_URL = Deno.env.get("GARMIN_RELAY_URL") ?? "https://baselsub60.vercel.app/api/garmin-exchange";
const DI_URL = "https://diauth.garmin.com/di-oauth2-service/oauth/token";
const API = "https://connectapi.garmin.com";
const PAPI = "https://personal.connectapi.garmin.com"; // offizielle Personal API: gleiche Pfade, eigener Host
const PAK_TOKEN = "/personalapitoken-service/personal-api/personal-api-key/token";
const DAY = 86400000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (code: string, status = 0, detail = "") => Object.assign(new Error(code), { code, status, detail });

// Header wie die Garmin-Connect-App für Android (wie python-garminconnect 0.3.x)
const NATIVE = {
  "User-Agent": "GCM-Android-5.23",
  "X-Garmin-User-Agent": "com.garmin.android.apps.connectmobile/5.23; ; Google/sdk_gphone64_arm64/google; Android/33; Dalvik/2.1.0",
  "X-Garmin-Paired-App-Version": "10861", "X-Garmin-Client-Platform": "Android", "X-App-Ver": "10861",
  "X-Lang": "en", "X-GCExperience": "GC5", "Accept-Language": "en-US,en;q=0.9",
};

// pak = offizieller Personal-API-Schlüssel (apiKey); rexp = Ablauf des Schlüssels (laut Auswahl beim Eintragen, sonst unbekannt = 0)
type Tok = { access: string; refresh: string; clientId: string; exp: number; rexp: number; name?: string; full?: string; pak?: boolean; apiKey?: string; send?: Tok };
const host = (t: Tok) => (t.pak ? PAPI : API);
// Personal API: wie die offizielle Python-Vorlage (requests) anfragen. Vermutung 05.12.: Garmin antwortet dem Server sonst mit 500 (vom Mac aus klappt derselbe Schlüssel)
const PAK_UA = { "User-Agent": "python-requests/2.32.3" };
const hdrs = (t: Tok) => (t.pak ? PAK_UA : NATIVE);

/* ---------- Verschlüsselung ---------- */
let aesKey: CryptoKey | null = null;
async function key() {
  if (!aesKey) {
    const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(KEY));
    aesKey = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  }
  return aesKey;
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function seal(tok: Tok) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(JSON.stringify(tok))));
  return b64(iv) + "." + b64(ct);
}
async function open(s: string): Promise<Tok> {
  const [iv, ct] = s.split(".");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(), unb64(ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

/* ---------- Garmin ---------- */
function jwtClaims(t: string): Record<string, unknown> {
  try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (_) { return {}; }
}
/** Personal-API-Schlüssel gegen einen 24-Std.-Zugang tauschen. Abgelehnt (abgelaufen/gelöscht) → "relogin". */
// Tausch-Anfrage an Garmin → {status, ct, body}. Mit GARMIN_RELAY_SECRET läuft sie über Vercel (api/garmin-exchange),
// weil Garmin dem Supabase-Server mit 500 antwortet (05.12.2026), Vercel aber mit 200. Ohne Secret: direkt (alter Weg).
async function pakToken(apiKey: string): Promise<{ status: number; ct: string; body: string }> {
  if (RELAY_SECRET) {
    let r: Response;
    try { r = await fetch(RELAY_URL, { method: "POST", headers: { "Content-Type": "application/json", "x-relay-secret": RELAY_SECRET }, body: JSON.stringify({ apiKey }) }); }
    catch (e) { throw fail("garmin_down", 0, "relay-fetch: " + String(e).slice(0, 200)); }
    if (r.status === 400) throw fail("relogin", 400, "relay bad_key");
    if (!r.ok) throw fail("garmin_down", r.status, "relay " + r.status + " " + (await r.text().catch(() => "")).slice(0, 100));
    const j = await r.json().catch(() => ({}));
    if (!j.status) throw fail("garmin_down", 0, "relay: " + String(j.body ?? "").slice(0, 200));
    return { status: +j.status, ct: String(j.ct ?? ""), body: String(j.body ?? "") };
  }
  let r: Response;
  try { r = await fetch(PAPI + PAK_TOKEN, { method: "POST", headers: { ...PAK_UA, Accept: "*/*", Authorization: "ApiKey " + apiKey } }); }
  catch (e) { throw fail("garmin_down", 0, "pak-fetch: " + String(e).slice(0, 200)); }
  return { status: r.status, ct: r.headers.get("content-type") || "", body: (await r.text().catch(() => "")).trim() };
}
async function exchange(tok: Tok): Promise<Tok> {
  const r = await pakToken(tok.apiKey ?? "");
  const ct = r.ct;
  if (r.status === 400 || r.status === 401 || r.status === 403) throw fail("relogin", r.status, "pak " + r.status + " " + ct);
  if (r.status === 429) throw fail("rate", 429);
  if (r.status < 200 || r.status > 299) throw fail("garmin_down", r.status, "pak " + r.status + " " + ct + " " + r.body.slice(0, 200));
  const access = r.body.trim();
  const exp = +(jwtClaims(access).exp ?? 0) * 1000;
  // Nur Form, nie den Inhalt protokollieren (der Zugang ist geheim)
  if (!access || !exp) throw fail("garmin_down", r.status, `pak-body ${ct} len=${access.length} jwt=${access.split(".").length === 3} start=${access.slice(0, 1)}`);
  return { ...tok, access, exp };
}
async function refresh(tok: Tok): Promise<Tok> {
  if (tok.pak) return exchange(tok);
  let r: Response;
  try {
    r = await fetch(DI_URL, {
      method: "POST",
      headers: { ...NATIVE, Authorization: "Basic " + btoa(tok.clientId + ":"), Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
      body: new URLSearchParams({ grant_type: "refresh_token", client_id: tok.clientId, refresh_token: tok.refresh }),
    });
  } catch (_) { throw fail("garmin_down"); }
  if (r.status === 400 || r.status === 401 || r.status === 403) throw fail("relogin", r.status);
  if (r.status === 429) throw fail("rate", 429);
  if (!r.ok) throw fail("garmin_down", r.status);
  const j = await r.json();
  const c = jwtClaims(j.access_token);
  return { ...tok, access: j.access_token, refresh: j.refresh_token || tok.refresh,
    clientId: typeof c.client_id === "string" ? c.client_id : tok.clientId,
    exp: Date.now() + (+j.expires_in || 3600) * 1000,
    rexp: j.refresh_token_expires_in ? Date.now() + +j.refresh_token_expires_in * 1000 : tok.rexp || Date.now() + 30 * DAY };
}

/** GET auf connectapi; bei 401 einmal erneuern. ctx.tok wird dabei aktualisiert. */
async function api(ctx: { tok: Tok; dirty: boolean }, path: string, params?: Record<string, string>) {
  const q = params ? "?" + new URLSearchParams(params) : "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let r: Response;
    try { r = await fetch(host(ctx.tok) + path + q, { headers: { ...hdrs(ctx.tok), Authorization: "Bearer " + ctx.tok.access, Accept: "application/json" } }); }
    catch (_) { throw fail("garmin_down"); }
    if (r.status === 401 && attempt === 0) { ctx.tok = await refresh(ctx.tok); ctx.dirty = true; continue; }
    // Personal API: 403 bei einem Datenpfad heisst «dieser Pfad ist für Privatpersonen nicht freigegeben», nicht «Zugang weg»
    if (r.status === 403 && ctx.tok.pak) throw fail("not_allowed", 403);
    if (r.status === 401 || r.status === 403) throw fail("relogin", r.status);
    if (r.status === 429) throw fail("rate", 429);
    if (r.status === 204 || r.status === 404) return null;
    if (!r.ok) throw fail("garmin_down", r.status);
    return await r.json();
  }
}
/** POST auf connectapi (JSON); bei 401 einmal erneuern. */
async function apiPost(ctx: { tok: Tok; dirty: boolean }, path: string, payload: unknown) {
  for (let attempt = 0; attempt < 2; attempt++) {
    let r: Response;
    try {
      r = await fetch(host(ctx.tok) + path, { method: "POST", body: JSON.stringify(payload),
        headers: { ...hdrs(ctx.tok), Authorization: "Bearer " + ctx.tok.access, Accept: "application/json", "Content-Type": "application/json" } });
    } catch (_) { throw fail("garmin_down"); }
    if (r.status === 401 && attempt === 0) { ctx.tok = await refresh(ctx.tok); ctx.dirty = true; continue; }
    if ((r.status === 403 || r.status === 405) && ctx.tok.pak) throw fail("not_allowed", r.status);
    if (r.status === 401 || r.status === 403) throw fail("relogin", r.status);
    if (r.status === 429) throw fail("rate", 429);
    if (!r.ok) throw fail("garmin_down", r.status);
    return r.status === 204 ? null : await r.json().catch(() => null);
  }
}
/** DELETE auf connectapi; bei 401 einmal erneuern. 404/204 = schon weg, gilt als gelöscht. */
async function apiDelete(ctx: { tok: Tok; dirty: boolean }, path: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    let r: Response;
    try { r = await fetch(host(ctx.tok) + path, { method: "DELETE", headers: { ...hdrs(ctx.tok), Authorization: "Bearer " + ctx.tok.access, Accept: "application/json" } }); }
    catch (_) { throw fail("garmin_down"); }
    if (r.status === 401 && attempt === 0) { ctx.tok = await refresh(ctx.tok); ctx.dirty = true; continue; }
    if (r.status === 401 || r.status === 403) throw fail("relogin", r.status);
    if (r.status === 429) throw fail("rate", 429);
    if (r.status === 404 || r.status === 204 || r.ok) return null;
    throw fail("garmin_down", r.status);
  }
}
/** Einzelne Erholungs-Abfrage: Fehler nicht abbrechen lassen, aber in diag festhalten (Status bzw. leer). */
const soft = (diag: Record<string, string>, key: string, p: Promise<unknown>) => p.then((v) => {
  if (v == null || (Array.isArray(v) && !v.length)) diag[key] ??= "leer"; else diag[key] = "ok";
  return v;
}).catch((e) => { if (e.code === "relogin") throw e; diag[key] ??= e.code === "not_allowed" ? "nicht freigegeben" : String(e.status || e.code || "fehler"); return null; });
/** Anzeigename holen; fehlt er (Personal API gibt socialProfile evtl. nicht frei), bleibt die Verbindung trotzdem bestehen. */
async function profile(ctx: { tok: Tok; dirty: boolean }) {
  try {
    const p = await api(ctx, "/userprofile-service/socialProfile") as Record<string, string> | null;
    ctx.tok.name = p?.displayName; ctx.tok.full = p?.fullName;
  } catch (e) { if (!ctx.tok.pak || (e as { code?: string }).code === "relogin") throw e; }
  if (ctx.tok.pak && !ctx.tok.name) ctx.tok.name = "Personal API";
  ctx.dirty = true;
}
/** Feldnamen (ohne Werte) eines Objekts – zur Fehlersuche, falls Garmin das Format ändert. */
const keysOf = (v: unknown) => { const o = Array.isArray(v) ? v.find((x) => x && typeof x === "object") : v; return o && typeof o === "object" ? Object.keys(o).slice(0, 25).join(",") : ""; };

/* ---------- Datenbank ---------- */
const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
type Admin = ReturnType<typeof admin>;
async function load(db: Admin, uid: string) {
  const { data } = await db.from("garmin_tokens").select("data, last_error").eq("user_id", uid).maybeSingle();
  return data ? { tok: await open(data.data), lastError: data.last_error as string | null } : null;
}
async function store(db: Admin, uid: string, tok: Tok, lastError: string | null = null) {
  const { error } = await db.from("garmin_tokens").upsert({
    user_id: uid, data: await seal(tok), display_name: tok.full || tok.name || null,
    access_exp: new Date(tok.exp).toISOString(), refresh_exp: tok.rexp ? new Date(tok.rexp).toISOString() : null,
    last_error: lastError, updated_at: new Date().toISOString(),
  });
  if (error) throw fail("db", 0, String(error.message || error.code).slice(0, 200));
}

const isDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Runden einer Aktivität: /splits, sonst die Abschnitte des Workouts (/typedsplits). -> Antwort im /splits-Format oder null (keine Runden). */
async function lapsOf(c: { tok: Tok; dirty: boolean }, aid: string, id: string) {
  const r = await api(c, `/activity-service/activity/${id}/splits`);
  if (r != null && normalizeLaps(r).length) return r;
  console.error("garmin splits leer", aid, c.tok.pak ? "key" : "login", r == null ? "404/204" : "Felder: " + keysOf(r));
  try {
    const ts = await api(c, `/activity-service/activity/${id}/typedsplits`);
    const laps = typedLaps(ts);
    console.error("garmin typedsplits", aid, c.tok.pak ? "key" : "login", ts == null ? "404/204" : laps.length + " Runden, Felder: " + keysOf(ts));
    if (laps.length) return { lapDTOs: laps };
  } catch (e2) { if ((e2 as { code?: string }).code === "relogin") throw e2; console.error("garmin typedsplits fehler", aid, (e2 as { code?: string; status?: number }).code, (e2 as { status?: number }).status); }
  return null;
}

async function sync(ctx: { tok: Tok; dirty: boolean }, from: string, to: string, have: Set<string> = new Set(), haveSeries: Set<string> = new Set()) {
  if (ctx.tok.exp - Date.now() < 3600000) { ctx.tok = await refresh(ctx.tok); ctx.dirty = true; }
  if (!ctx.tok.name) await profile(ctx);
  const name = encodeURIComponent(ctx.tok.name || "");

  const acts: Record<string, unknown>[] = [];
  for (let start = 0; start < 500; start += 100) {
    const page = await api(ctx, "/activitylist-service/activities/search/activities",
      { startDate: from, endDate: to, start: String(start), limit: "100" }) as Record<string, unknown>[] | null;
    if (!Array.isArray(page) || !page.length) break;
    acts.push(...page.map(normalizeAct).filter((a) => a.date && relevant(a)));
    if (page.length < 100) break;
  }

  // Runden (Laps) und Zeitreihe für Ausdauer-Einheiten. Max. 15 neueste Einheiten pro Abruf (Ratenbegrenzung, je 5 parallel).
  // have = Einheiten, deren Runden die App schon kennt; haveSeries = Einheiten, für die die App die Zeitreihe hat oder Garmin schon «leer» geantwortet hat.
  // Zeitreihen gibt es nur für die 30 neuesten Einheiten (Speicher in plan_state). Fehlt sie bei gespeicherten Einheiten, wird sie hier nachgeholt (Backfill).
  const byNew = [...acts].sort((x, y) => String(y.start).localeCompare(String(x.start)));
  const top30 = new Set(byNew.slice(0, 30).map((a) => a.id as string));
  // Die 6 neuesten Einheiten in voller Auflösung (1 Punkt je Sekunde), die übrigen reduziert (≤ 600 Punkte). Der Client meldet in haveSeries nur Einheiten,
  // die schon die passende Auflösung und die Garmin-Pulszonen haben (siehe index.html haveSeries), alles andere wird hier nachgeholt.
  const top6 = new Set(byNew.slice(0, 6).map((a) => a.id as string));
  const needS = (a: Record<string, unknown>) => top30.has(a.id as string) && !haveSeries.has(a.id as string);
  const todo = byNew.filter((a) => !have.has(a.id as string) || needS(a)).slice(0, 15);
  const series = { ok: 0, empty: 0, err: 0, left: byNew.filter(needS).length - todo.filter(needS).length, last: "" };
  let rate = false;
  let sctx: { tok: Tok; dirty: boolean } | null = null; // alter Login für die Runden, nur bei Bedarf
  for (let i = 0; i < todo.length; i += 5) {
    await Promise.all(todo.slice(i, i + 5).map(async (a) => {
      const id = String(a.id).slice(1);
      if (!have.has(a.id as string)) {
        try {
          let r = await lapsOf(ctx, a.id as string, id);
          // Personal API liefert seit dem Umstieg (05.12.2026) keine Runden (404 auf /splits und /typedsplits).
          // Dann dieselben Pfade über den alten Login (tok.send) auf dem bisherigen Host: der kennt die Runden wie vorher.
          let via = "key";
          if (r == null && ctx.tok.pak && ctx.tok.send) {
            try {
              sctx = sctx || { tok: ctx.tok.send as Tok, dirty: false };
              r = await lapsOf(sctx, a.id as string, id);
              via = "login";
              if (sctx.dirty) { ctx.tok = putSend(ctx.tok, sctx.tok) as Tok; ctx.dirty = true; sctx.dirty = false; }
            } catch (e3) { console.error("garmin runden login fehler", a.id, (e3 as { code?: string }).code, (e3 as { status?: number }).status); }
          }
          if (r != null) console.error("garmin runden", a.id, "über " + via, normalizeLaps(r).length);
          // Leere Antwort (404/204) kurz nach dem Hochladen heisst oft «noch nicht bereit»: dann nicht als «geholt» markieren,
          // damit der nächste Abruf es nochmals versucht. Nach 2 Tagen gilt leer als «Uhr hat keine Runden».
          // lapsV 4 = mit Schlüssel und altem Login versucht (die App fragt Einheiten mit lapsV 3 ohne Runden noch einmal nach).
          const young = Date.now() - Date.parse(String(a.start || a.date)) < 2 * DAY;
          if (r != null || !young) { a.laps = normalizeLaps(r); a.lapsV = 4; }
        }
        catch (e) { if ((e as { code?: string }).code === "relogin") throw e; console.error("garmin splits fehler", a.id, (e as { code?: string }).code, (e as { status?: number }).status); }
      }
      if (!needS(a)) return;
      if (rate) { series.left++; return; }
      try {
        const hi = top6.has(a.id as string);
        const r = await api(ctx, `/activity-service/activity/${id}/details?maxChartSize=${hi ? 4000 : 1000}&maxPolylineSize=0`);
        const s = r ? reduceSeries(r, hi ? 3700 : 600) : null;
        // Pulszonen dieser Aktivität (Grenzen wie in Garmin Connect); fehlen sie, rechnet die App mit dem höchsten Puls und sagt es
        try { const z = reduceZones(await api(ctx, `/activity-service/activity/${id}/hrTimeInZones`)); if (z) a.zones = z; else a.zonesTried = 1; } catch (e) { if ((e as { code?: string }).code === "relogin") throw e; }
        if (s) { if (hi) (s as Record<string, unknown>).hi = 1; a.series = s; series.ok++; }
        else { a.seriesTried = 1; series.empty++; series.last = r ? "keine verwertbare Reihe (Felder: " + keysOf(r) + ")" : "leere Antwort"; console.error("garmin details leer", a.id, series.last); }
      } catch (e) {
        const c = e as { code?: string; status?: number };
        if (c.code === "relogin") throw e;
        if (c.code === "rate") { rate = true; series.left++; }
        series.err++; series.last = String(c.status || c.code || "fehler");
        console.error("garmin details Fehler", a.id, series.last);
      }
    }));
  }

  // Erholungswerte: die letzten 14 Tage (Bereichsabfragen + Schlaf/Readiness pro Tag)
  const wTo = Date.parse(to), wFrom = Math.max(Date.parse(from), wTo - 13 * DAY);
  const days: string[] = [];
  for (let t = wFrom; t <= wTo; t += DAY) days.push(iso(t));
  const a = days[0], b = days[days.length - 1];
  const diag: Record<string, string> = {};
  const [hrv, rhr, bb, steps] = await Promise.all([
    soft(diag, "hrv", api(ctx, `/hrv-service/hrv/daily/${a}/${b}`)),
    // Ruhepuls: Personal API über die Tageszusammenfassungen (restingHeartRate), sonst wie die Garmin-Connect-App
    ctx.tok.pak ? soft(diag, "rhr", api(ctx, "/usersummary-service/v2/dailysummaries", { startDate: a, endDate: b }))
      : soft(diag, "rhr", api(ctx, `/userstats-service/wellness/daily/${name}`, { fromDate: a, untilDate: b, metricId: "60" })),
    soft(diag, "bb", api(ctx, "/wellness-service/wellness/bodyBattery/reports/daily", { startDate: a, endDate: b })),
    soft(diag, "steps", api(ctx, `/usersummary-service/stats/steps/daily/${a}/${b}`)),
  ]);
  const sleep: unknown[] = [], tr: unknown[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const chunk = days.slice(i, i + 7);
    const res = await Promise.all(chunk.flatMap((d) => [
      soft(diag, "sleep", ctx.tok.pak ? api(ctx, "/sleep-service/sleep/dailySleep", { date: d })
        : api(ctx, `/wellness-service/wellness/dailySleepData/${name}`, { date: d, nonSleepBufferMinutes: "60" })),
      soft(diag, "tr", api(ctx, `/metrics-service/metrics/trainingreadiness/${d}`)),
    ]));
    res.forEach((r, j) => (j % 2 ? tr : sleep).push(r));
  }
  const well = reduceWell({ hrv, rhr, bb: Array.isArray(bb) ? bb : [], sleep, tr, steps });
  const shape = { hrv: keysOf(hrv), rhr: keysOf(rhr), bb: keysOf(bb), sleep: keysOf(sleep.find(Boolean)), tr: keysOf(tr.find(Boolean)) };
  return { acts, series, well, diag, shape, days: Object.keys(well).length, name: ctx.tok.full || ctx.tok.name || null };
}

/* ---------- Cron: alle Tokens rechtzeitig erneuern ---------- */
async function refreshAll(db: Admin) {
  const soon = new Date(Date.now() + 12 * 3600000).toISOString();
  const { data } = await db.from("garmin_tokens").select("user_id, data").lt("access_exp", soon);
  let refreshed = 0, failed = 0;
  for (const row of data || []) {
    let tok: Tok, err: string | null = null;
    try { tok = await open(row.data); } catch (_) { failed++; continue; }
    try { tok = { ...(await refresh(tok)), send: tok.send }; }
    catch (e) { err = (e as { code?: string }).code || "error"; }
    // Alten Login (nur fürs Senden) mit erneuern, sonst reisst seine Refresh-Kette nach 30 Tagen ab
    if (tok.pak && tok.send) {
      try { tok = { ...tok, send: await refresh(tok.send) }; }
      catch (e) { console.error("garmin fehler", JSON.stringify({ action: "refresh-send", code: (e as { code?: string }).code || "error" })); }
    }
    try { await store(db, row.user_id, tok, err); if (err) failed++; else refreshed++; }
    catch (_) { failed++; }
  }
  return { refreshed, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (KEY.length < 32) return json({ error: "no_secret" }, 500);

  let body: Record<string, unknown> | null;
  try { body = await req.json(); } catch (_) { body = null; }
  if (!body || typeof body !== "object") return json({ error: "bad_request" }, 400);
  const db = admin();

  if (body.action === "refresh-all") {
    if (!CRON || req.headers.get("x-cron-secret") !== CRON) return json({ error: "forbidden" }, 403);
    return json(await refreshAll(db));
  }

  // Nur angemeldete Mitglieder (wie "strava"/"coach"); die user_id kommt aus dem Login-Token, nie aus dem Body.
  const auth = req.headers.get("Authorization") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || "";
  if (!/^Bearer\s+\S+/.test(auth) || !anonKey) return json({ error: "forbidden" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, anonKey, { global: { headers: { Authorization: auth } } });
  const { data: member, error: authErr } = await sb.rpc("is_member");
  if (authErr || member !== true) return json({ error: "forbidden" }, 403);
  const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/, ""));
  const uid = u?.user?.id;
  if (!uid) return json({ error: "forbidden" }, 403);

  try {
    if (body.action === "connect" && body.apiKey != null) {
      const k = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
      if (!/^[\x21-\x7e]{16,1000}$/.test(k)) return json({ error: "bad_key" }, 400);
      const daysOk = [30, 90, 180, 365].includes(+(body.keyDays as number));
      const base: Tok = { pak: true, apiKey: k, access: "", refresh: "", clientId: "", exp: 0, rexp: daysOk ? Date.now() + +(body.keyDays as number) * DAY : 0 };
      let ctx;
      try { ctx = { tok: await exchange(base), dirty: true }; }
      catch (e) { if ((e as { code?: string }).code === "relogin") return json({ error: "bad_key" }, 400); throw e; }
      await profile(ctx);
      const prev = await load(db, uid).catch(() => null);
      ctx.tok = withKey(ctx.tok, prev?.tok) as Tok;
      await store(db, uid, ctx.tok);
      return json({ connected: true, name: ctx.tok.full || ctx.tok.name || null, pak: true, keyExp: ctx.tok.rexp || null, send: canSend(ctx.tok) });
    }
    if (body.action === "connect") {
      const t = body.tokens as Record<string, unknown> | undefined;
      const ok = (v: unknown) => typeof v === "string" && v.length > 10 && v.length < 8000;
      if (!t || !ok(t.di_token) || !ok(t.di_refresh_token) || typeof t.di_client_id !== "string" || !/^[\w.-]{3,100}$/.test(t.di_client_id))
        return json({ error: "bad_tokens" }, 400);
      // Sofort erneuern: die Kopie auf dem PC wird damit ungültig, es gibt nur noch eine aktive Token-Kette (hier).
      const ctx = { tok: await refresh({ access: t.di_token as string, refresh: t.di_refresh_token as string, clientId: t.di_client_id, exp: 0, rexp: 0 }), dirty: true };
      const p = await api(ctx, "/userprofile-service/socialProfile") as Record<string, string> | null;
      ctx.tok.name = p?.displayName; ctx.tok.full = p?.fullName;
      // Schon mit Schlüssel verbunden: der Login wird nur der Sende-Zugang, Daten bleiben beim Schlüssel
      const prev = await load(db, uid).catch(() => null);
      const tok = withLogin(ctx.tok, prev?.tok) as Tok;
      await store(db, uid, tok);
      return json(tok.pak
        ? { connected: true, name: tok.full || tok.name || null, pak: true, keyExp: tok.rexp || null, send: true }
        : { connected: true, name: tok.full || tok.name || null, send: true });
    }
    if (body.action === "disconnect") {
      await db.from("garmin_tokens").delete().eq("user_id", uid);
      return json({ ok: true });
    }
    const row = await load(db, uid);
    if (body.action === "status") {
      return json(row ? { connected: true, name: row.tok.full || row.tok.name || null, refreshExp: row.tok.rexp, lastError: row.lastError,
        pak: !!row.tok.pak, keyExp: row.tok.pak ? row.tok.rexp || null : null, send: canSend(row.tok) }
        : { connected: false });
    }
    if (body.action === "sync") {
      if (!row) return json({ error: "not_connected" }, 400);
      const to = isDate(body.to) ? body.to as string : iso(Date.now());
      const from = isDate(body.from) ? body.from as string : iso(Date.parse(to) - 30 * DAY);
      if (Date.parse(from) > Date.parse(to) || Date.parse(to) - Date.parse(from) > 400 * DAY) return json({ error: "bad_request" }, 400);
      const ctx = { tok: row.tok, dirty: false };
      try {
        const have = new Set(Array.isArray(body.have) ? (body.have as unknown[]).filter((x) => typeof x === "string").slice(0, 2000) as string[] : []);
        const haveSeries = new Set(Array.isArray(body.haveSeries) ? (body.haveSeries as unknown[]).filter((x) => typeof x === "string").slice(0, 2000) as string[] : []);
        const res = await sync(ctx, from, to, have, haveSeries);
        if (ctx.dirty || row.lastError) await store(db, uid, ctx.tok);
        return json(res);
      } catch (e) {
        // Neue Tokens auch bei Fehlern sichern, sonst ist das rotierte Refresh-Token verloren
        if (ctx.dirty) await store(db, uid, ctx.tok, (e as { code?: string }).code || "error").catch(() => {});
        else await db.from("garmin_tokens").update({ last_error: (e as { code?: string }).code || "error" }).eq("user_id", uid);
        throw e;
      }
    }
    // Nur Tagesschritte (leicht, für die Ernährungs-App): {from?, to?} → {steps: {"JJJJ-MM-TT": Anzahl}}
    if (body.action === "steps") {
      if (!row) return json({ error: "not_connected" }, 400);
      const to = isDate(body.to) ? body.to as string : iso(Date.now());
      const from = isDate(body.from) ? body.from as string : iso(Date.parse(to) - 6 * DAY);
      if (Date.parse(from) > Date.parse(to) || Date.parse(to) - Date.parse(from) > 27 * DAY) return json({ error: "bad_request" }, 400);
      const ctx = { tok: row.tok, dirty: false };
      try {
        const r = await api(ctx, `/usersummary-service/stats/steps/daily/${from}/${to}`);
        if (ctx.dirty || row.lastError) await store(db, uid, ctx.tok);
        const steps: Record<string, number> = {};
        for (const x of Array.isArray(r) ? r : []) {
          const d = String(x?.calendarDate ?? "").slice(0, 10);
          if (/^\d{4}-\d{2}-\d{2}$/.test(d) && typeof x.totalSteps === "number") steps[d] = Math.round(x.totalSteps);
        }
        return json({ steps });
      } catch (e) {
        if (ctx.dirty) await store(db, uid, ctx.tok, (e as { code?: string }).code || "error").catch(() => {});
        throw e;
      }
    }
    if (body.action === "push-workout") {
      if (!row) return json({ error: "not_connected" }, 400);
      let workout;
      try { workout = buildWorkout(body.name as string, body.steps as unknown[]); }
      catch (_) { return json({ error: "bad_workout" }, 400); }
      const st = sendTok(row.tok) as Tok | null;
      if (!st) return json({ error: "send_login" }, 400);
      const ctx = { tok: st, dirty: false };
      try {
        if (ctx.tok.exp - Date.now() < 300000) { ctx.tok = await refresh(ctx.tok); ctx.dirty = true; }
        const made = await apiPost(ctx, "/workout-service/workout", workout) as { workoutId?: number } | null;
        if (!made?.workoutId) throw fail("garmin_down");
        let scheduled = false, scheduleError: string | null = null;
        if (isDate(body.date)) {
          try { await apiPost(ctx, `/workout-service/schedule/${made.workoutId}`, { date: body.date }); scheduled = true; }
          catch (e) {
            if ((e as { code?: string }).code === "relogin") throw e;
            scheduleError = String((e as { status?: number }).status || (e as { code?: string }).code || "fehler");
          }
        }
        if (ctx.dirty) await store(db, uid, putSend(row.tok, ctx.tok) as Tok);
        return json({ workoutId: made.workoutId, scheduled, scheduleError, date: isDate(body.date) ? body.date : null });
      } catch (e) {
        if (ctx.dirty) await store(db, uid, putSend(row.tok, ctx.tok) as Tok, row.lastError).catch(() => {});
        // Alter Login abgelaufen, Schlüssel aber gültig: nur das Senden neu einrichten
        if (row.tok.pak && (e as { code?: string }).code === "relogin") throw fail("send_login", 401, "send relogin");
        throw e;
      }
    }
    if (body.action === "delete-workout") {
      if (!row) return json({ error: "not_connected" }, 400);
      const id = body.workoutId;
      if (!Number.isInteger(id) || (id as number) <= 0) return json({ error: "bad_request" }, 400);
      const st = sendTok(row.tok) as Tok | null;
      if (!st) return json({ error: "send_login" }, 400);
      const ctx = { tok: st, dirty: false };
      try {
        if (ctx.tok.exp - Date.now() < 300000) { ctx.tok = await refresh(ctx.tok); ctx.dirty = true; }
        await apiDelete(ctx, `/workout-service/workout/${id}`);
        if (ctx.dirty) await store(db, uid, putSend(row.tok, ctx.tok) as Tok);
        return json({ ok: true });
      } catch (e) {
        if (ctx.dirty) await store(db, uid, putSend(row.tok, ctx.tok) as Tok, row.lastError).catch(() => {});
        if (row.tok.pak && (e as { code?: string }).code === "relogin") throw fail("send_login", 401, "send relogin");
        throw e;
      }
    }
    return json({ error: "bad_request" }, 400);
  } catch (e) {
    const code = (e as { code?: string }).code || "garmin_down";
    const x = e as { status?: number; detail?: string };
    console.error("garmin fehler", JSON.stringify({ action: body?.action, code, status: x.status || 0, detail: x.detail || String(e).slice(0, 200) }));
    return json({ error: code }, code === "relogin" || code === "send_login" ? 401 : code === "rate" ? 429 : code === "not_allowed" ? 403 : 502);
  }
});

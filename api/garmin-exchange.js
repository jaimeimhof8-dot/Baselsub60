// Garmin Personal API: Schlüssel gegen 24-Std.-Zugang tauschen – im Auftrag der Supabase-Function "garmin".
// Grund: Garmin antwortet dem Supabase-Server beim Tausch immer mit 500, Vercel dagegen mit 200 (Test 05.12.2026).
// Nur die Function darf das: Header x-relay-secret muss GARMIN_RELAY_SECRET (Vercel-Umgebungsvariable) entsprechen.
// Antwort immer 200 mit {status, ct, body} = Garmins Antwort; eigene Fehler: 401 (Geheimwort), 400 (Schlüssel), 503 (nicht eingerichtet).
// Nichts wird gespeichert oder protokolliert.
const URL = "https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token";

// Vergleich in gleicher Zeit, egal wo der erste Unterschied liegt
export function same(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0);
  return d === 0;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  // trim: beim Einfügen kommt oft ein Zeilenumbruch mit (openssl … | pbcopy); Supabase schickt den Header ohne
  const secret = (process.env.GARMIN_RELAY_SECRET || "").trim();
  if (secret.length < 32) return res.status(503).json({ error: "not_configured" });
  if (!same(String(req.headers["x-relay-secret"] || "").trim(), secret)) return res.status(401).json({ error: "secret" });
  const k = String((req.body && req.body.apiKey) || "").replace(/\s+/g, "");
  if (!/^[\x21-\x7e]{16,1000}$/.test(k)) return res.status(400).json({ error: "bad_key" });
  let r;
  try {
    r = await fetch(URL, { method: "POST", headers: { "User-Agent": "python-requests/2.32.3", Accept: "*/*", Authorization: "ApiKey " + k } });
  } catch (e) {
    return res.status(200).json({ status: 0, ct: "", body: "fetch: " + String(e).slice(0, 200) });
  }
  const body = (await r.text().catch(() => "")).trim();
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ status: r.status, ct: r.headers.get("content-type") || "", body: r.ok ? body : body.slice(0, 200) });
}

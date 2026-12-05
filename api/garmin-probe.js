// VORÜBERGEHENDER TEST (05.12.2026): Lässt Garmin den Tausch Personal-API-Schlüssel → 24-Std.-Zugang von Vercel aus zu?
// Von Supabase aus antwortet Garmin immer mit 500, vom Mac aus mit 200. Gibt nur den Status zurück, nie den Zugang.
// Nach dem Test wieder entfernen (oder zur echten Lösung ausbauen).
const URL = "https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const k = String((req.body && req.body.apiKey) || "").replace(/\s+/g, "");
  if (!/^[\x21-\x7e]{16,1000}$/.test(k)) return res.status(400).json({ error: "bad_key" });
  try {
    const r = await fetch(URL, { method: "POST", headers: { Accept: "*/*", Authorization: "ApiKey " + k } });
    const body = (await r.text()).trim();
    return res.status(200).json({ garmin: r.status, jwt: body.split(".").length === 3, region: process.env.VERCEL_REGION || null });
  } catch (e) {
    return res.status(200).json({ garmin: 0, error: String(e).slice(0, 200) });
  }
}

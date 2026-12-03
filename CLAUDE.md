# baselsub60

- Code-Repo: `jaimeimhof8-dot/Baselsub60`, live auf Vercel (`baselsub60.vercel.app`), Push auf `main` = Production-Deploy. Status im `README.md`.
- Eigene Ordnerstruktur des Repos beibehalten (kein `src/docs/assets/output`-Umbau): Pfade wie `index.html`, `sw.js`, `icon-*` sind für die PWA fix.
- Tests: `npm test` (Node nötig, auf diesem Mac aktuell nicht installiert).
- Bei App-Änderungen die Version in `sw.js` erhöhen (Release-Checkliste: `docs/RELEASE_CHECKLIST.md`).
- `SETUP.md` bleibt im Hauptordner: App-Texte und Code verweisen darauf.
- Secrets nur in Supabase Secrets, nie ins Repo (`garmin_tokens.json`, `.env`, `supabase/*.local.sql`).

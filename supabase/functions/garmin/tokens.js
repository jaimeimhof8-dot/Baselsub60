// Welcher Garmin-Zugang wofür? Rein funktional, damit ohne Server testbar (test/garmin-tokens.test.js).
// Haupt-Zugang (tok): Personal-API-Schlüssel (pak) oder alter Login. Die Personal API kann nur lesen,
// darum hängt bei pak der alte Login als tok.send daran – nur fürs Senden von Workouts auf die Uhr.

/** Neuer Schlüssel: einen vorhandenen alten Login als Sende-Zugang behalten. */
export function withKey(keyTok, existing) {
  if (!existing) return keyTok;
  const send = existing.pak ? existing.send : stripSend(existing);
  return send ? { ...keyTok, send } : keyTok;
}

/** Neuer alter Login: Hat die Person schon einen Schlüssel, wird der Login nur der Sende-Zugang. */
export function withLogin(loginTok, existing) {
  if (existing && existing.pak) return { ...existing, send: stripSend(loginTok) };
  return stripSend(loginTok);
}

/** Zugang fürs Senden auf die Uhr, oder null (Schlüssel ohne alten Login). */
export function sendTok(tok) {
  if (!tok) return null;
  return tok.pak ? tok.send || null : tok;
}

/** Erneuerten Sende-Zugang zurück in den gespeicherten Zugang schreiben. */
export function putSend(tok, send) {
  return tok.pak ? { ...tok, send: stripSend(send) } : stripSend(send);
}

/** Kann dieser Zugang auf die Uhr senden? */
export const canSend = (tok) => !!sendTok(tok);

function stripSend(t) {
  if (!t) return t;
  const { send: _s, ...rest } = t;
  return rest;
}

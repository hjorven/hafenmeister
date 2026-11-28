// Werte aus Tabellen je Ausbaustufe lesen (Paket P67, docs/ausbau-stufe-7-20.md Abschnitt 6.1).
// Viele Zahlen in economy.js stehen je Stufe ({ 1: .., 6: .. }). Kommt eine neue Stufe dazu und eine
// Tabelle hat noch keinen Eintrag dafür, gilt der Wert der höchsten Stufe darunter, nie undefined.

/** Höchste Stufe, die eine nach Stufe geordnete Tabelle kennt ({ 1: .., 6: .. } oder [_, s1, .., s6]). */
export function hoechsteStufe(tabelle) {
  const k = Object.keys(tabelle || {}).map(Number).filter((n) => Number.isFinite(n) && n >= 1);
  return k.length ? Math.max(...k) : 1;
}

/**
 * Wert einer Tabelle je Stufe: der Eintrag der Stufe, sonst der der höchsten Stufe darunter,
 * sonst sonst (zum Beispiel 0, wenn die Tabelle erst ab einer späteren Stufe beginnt).
 */
export function stufenWert(tabelle, stufe, sonst = 0) {
  if (!tabelle) return sonst;
  const s = Number(stufe) || 1;
  if (tabelle[s] != null) return tabelle[s];
  let best = -Infinity;
  for (const k of Object.keys(tabelle)) {
    const n = Number(k);
    if (Number.isFinite(n) && n <= s && n > best && tabelle[k] != null) best = n;
  }
  return best === -Infinity ? sonst : tabelle[best];
}

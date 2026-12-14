// Küsten, die neue Spiele vorübergehend nicht bekommen (P90 Verkehrsabnahme, docs/spielidee.md 7.2).
// Regel: Fahren Boote auf einer Küste in der Zeitraffer-Serie dauerhaft über Land oder durch Stege
// (tools/zeitraffer/grenzen.cjs) und bleibt das nach zwei Reparaturversuchen so, wird sie hier eingetragen.
// Bestehende Spielstände, Hafen-Codes, Wochenhäfen anderer Wochen und ?gelaende= laufen weiter wie bisher;
// gesperrt ist nur die Auswahl für ein neues Spiel (Zufall und Knopf im Fenster "Neuer Hafen").
// Eintrag: Küstennummer -> Grund mit Serie, damit die nächste Serie weiß, was sie nachmessen muss.
// Ist eine Küste repariert und die Serie sauber, den Eintrag wieder löschen (docs/zeitraffer.md).

export const KUESTEN_SPERRE = {
  ostsee: {},
  nordsee: {},
};

/** Darf ein neues Spiel im Revier auf dieser Küste beginnen? */
export function kuesteAngeboten(revier, nr) {
  return !Object.hasOwn(KUESTEN_SPERRE[revier] ?? KUESTEN_SPERRE.ostsee, String(nr));
}

/** Liste der Formen (je { nr, ... }) ohne gesperrte Küsten; nie leer (dann die ganze Liste). */
export function ohneGesperrte(revier, formen) {
  const frei = formen.filter((f) => kuesteAngeboten(revier, f.nr ?? f));
  return frei.length ? frei : formen;
}

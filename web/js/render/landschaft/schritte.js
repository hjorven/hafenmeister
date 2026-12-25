// Arbeit in Schritten (W2-36, Welle 1 leistung B5): Gelände und Tiefenkarte des Wassers entstehen als
// Generatoren, die nach jedem Stück Arbeit (eine Rasterzeile, ein Bauteil) mit yield anhalten. So kann der
// Neubau über mehrere Bilder verteilt laufen, statt das Spiel 1 bis 2,6 s einzufrieren.
// Reines JavaScript ohne Three.js, auch in Node nutzbar.

/** Läuft einen Generator bis zum Ende und gibt seinen Rückgabewert (alles auf einmal, wie früher). */
export function lauf(gen) {
  for (;;) {
    const r = gen.next();
    if (r.done) return r.value;
  }
}

/**
 * Arbeitet höchstens budgetMs Millisekunden an einem Generator weiter.
 * Rückgabe { fertig: true, wert } oder { fertig: false }.
 */
export function arbeite(gen, budgetMs, jetzt = () => performance.now()) {
  const ende = jetzt() + budgetMs;
  for (;;) {
    const r = gen.next();
    if (r.done) return { fertig: true, wert: r.value };
    if (jetzt() >= ende) return { fertig: false };
  }
}

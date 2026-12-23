// Ereignisse des Spielobjekts (game.on / game.emit). Jeder Zuhörer läuft für sich: wirft einer
// einen Fehler, bekommen die übrigen das Ereignis trotzdem. Sonst hält ein Fehler in irgendeinem
// Modul die ganze Kette an, zum Beispiel 'sim:change' nach dem Kassieren, und die Geldanzeige
// oben bleibt stehen (CI tablet-quer, 13.11.). Der Fehler erscheint weiter in der Konsole, damit
// Tests ihn melden (tests/helpers.mjs sammelt console.error).
//
// Rang (W2-03, Welle 1 code B4): game.on(name, fn, { rang }) — höherer Rang hört zuerst, gleicher Rang in der
// Reihenfolge des Anmeldens (ohne Rang: 0, also wie bisher). Für 'tap' heißt das: wer einen Tipp für sich
// nimmt (ein Ding im Bild, das auf Antippen etwas tut), meldet sich mit Rang an und setzt e.erledigt = true;
// Zuhörer, die sonst zusätzlich etwas auslösen würden, fragen if (e.erledigt) return. Zuhörer, die bei jedem
// Tipp etwas schließen (Tafeln, Menüs), dürfen erledigt übergehen. Ränge und Regeln: docs/ui-takt.md.

export function createEmitter({ melde = (name, err) => console.error(`Fehler im Zuhörer für '${name}':`, err) } = {}) {
  // je Name eine nach Rang sortierte Liste { fn, rang }
  const listeners = new Map();
  return {
    on(name, fn, { rang = 0 } = {}) {
      if (!listeners.has(name)) listeners.set(name, []);
      const liste = listeners.get(name);
      // Dieselbe Funktion zweimal für dasselbe Ereignis zählt einmal (wie früher mit einem Set)
      const schon = liste.find((x) => x.fn === fn);
      if (schon) return () => weg(liste, schon);
      const eintrag = { fn, rang: Number(rang) || 0, weg: false };
      // hinter alle mit gleichem oder höherem Rang
      let i = liste.length;
      while (i > 0 && liste[i - 1].rang < eintrag.rang) i--;
      liste.splice(i, 0, eintrag);
      return () => weg(liste, eintrag);
    },
    emit(name, data) {
      const liste = listeners.get(name);
      if (!liste || !liste.length) return;
      // Kopie: wer im Zuhören anmeldet, hört erst beim nächsten Mal; wer abgemeldet wird, nicht mehr
      for (const x of [...liste]) {
        if (x.weg) continue;
        try { x.fn(data); } catch (err) { melde(name, err); }
      }
    },
  };
}

function weg(liste, eintrag) {
  const j = liste.indexOf(eintrag);
  if (j < 0) return;
  liste.splice(j, 1);
  eintrag.weg = true;
}

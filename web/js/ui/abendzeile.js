// Abendzeile im Tagesabschluss (P94, docs/meldungen.md "Meldungsbudget und Abendzeile").
//
// Dauerlieger-, Stammgast- und Gästepost-Hinweise standen früher als eigene Meldungen im Meldeplatz, jede auf
// einem eigenen Weg (Spielidee Abschnitt 6: "gleiche Art Nachricht, drei Wege"). Sie brauchen keine Entscheidung
// sofort und sammeln sich jetzt über den Tag; abends stehen sie als eine Zeile auf dem Zettel und auf der Karte
// des Tagesabschlusses (ui/tagesabschluss.js). Was eine Frist hat (Dauerlieger früher zurück, umlegen bis zum
// Abend) bleibt eine Meldung.
//
// Hilfsdatei ohne eigenes init: tagesabschluss.js sammelt (merke), hängt die Einträge an den Tagesbericht
// (bericht.abend, wird mit state.stats.verlauf gespeichert) und zeichnet sie (kurz, saetze).

/** Arten in der Reihenfolge, in der sie in der Zeile stehen */
export const ARTEN = ['kuendigung', 'umbau', 'abschied', 'anfrage', 'stammgast', 'post'];

/** Höchstens so viele Einträge je Art (Namen); gezählt wird weiter */
const NAMEN_MAX = 3;

// Namen mit PERSON vorn sind Menschen oder Orte (Briefe von drüben, P148) und stehen ohne Anführungszeichen
export const PERSON = '@';
const zitat = (n) => (n ? (n.startsWith(PERSON) ? n.slice(PERSON.length) : `„${n}“`) : null);
const plural = (n, eins, viele) => (n === 1 ? eins : viele);

/**
 * Einen Eintrag merken. liste: [{ art, n, namen: [], plaetze: [] }]. Gleiche Art wird zusammengezählt.
 * e: { art, name?, platz? }. Gibt die Liste zurück.
 */
export function merke(liste, e) {
  if (!e || !ARTEN.includes(e.art)) return liste;
  let x = liste.find((y) => y.art === e.art);
  if (!x) { x = { art: e.art, n: 0, namen: [], plaetze: [] }; liste.push(x); }
  // Gleicher Platz oder gleicher Name derselben Art zählt nur einmal (z. B. Kündigung und Abschied am selben Abend)
  if (e.platz && x.plaetze.includes(e.platz)) return liste;
  if (!e.platz && e.name && x.namen.includes(e.name) && e.art !== 'post') return liste;
  x.n += 1;
  if (e.name && x.namen.length < NAMEN_MAX) x.namen.push(e.name);
  if (e.platz && x.plaetze.length < NAMEN_MAX) x.plaetze.push(e.platz);
  liste.sort((a, b) => ARTEN.indexOf(a.art) - ARTEN.indexOf(b.art));
  return liste;
}

/** Kurzfassung für den Abend-Zettel im Meldeplatz: "2 Briefe, neuer Stammgast, Anfrage Dauerplatz" */
export function kurz(liste = []) {
  const teile = [];
  for (const x of liste) {
    if (!x?.n) continue;
    if (x.art === 'post') teile.push(`${x.n} ${plural(x.n, 'Brief', 'Briefe')}`);
    else if (x.art === 'stammgast') teile.push(x.n === 1 ? 'neuer Stammgast' : `${x.n} neue Stammgäste`);
    else if (x.art === 'anfrage') teile.push(x.n === 1 ? 'Anfrage Dauerplatz' : `${x.n} Anfragen Dauerplatz`);
    else if (x.art === 'kuendigung') teile.push(x.n === 1 ? 'Kündigung' : `${x.n} Kündigungen`);
    else teile.push(x.n === 1 ? 'Dauerlieger weg' : `${x.n} Dauerlieger weg`);
  }
  return teile.join(', ');
}

const plaetze = (x) => {
  const p = x.plaetze.join(', ');
  return x.n > x.plaetze.length ? `${p} und ${x.n - x.plaetze.length} weiteren` : p;
};
const namen = (x) => {
  const p = x.namen.map(zitat).join(', ');
  return x.n > x.namen.length ? `${p} und ${x.n - x.namen.length} weitere` : p;
};

/**
 * Kurze Sätze für die Karte, je Art eine Zeile. antippen: 'antippen' oder 'anklicken'.
 * Gibt [{ art, text, pinnwand }] zurück; pinnwand: true, wenn Antippen die Pinnwand im Gästebuch öffnen soll.
 */
export function saetze(liste = [], antippen = 'antippen') {
  const aus = [];
  for (const x of liste) {
    if (!x?.n) continue;
    const mehr = x.n > 1;
    const der = 'Dauerlieger';
    let text = '';
    if (x.art === 'post') {
      text = mehr ? `${x.n} Briefe an der Pinnwand: ${namen(x)}` : `Post von ${zitat(x.namen[0]) ?? 'einem Stammgast'} an der Pinnwand`;
    } else if (x.art === 'stammgast') {
      text = mehr ? `${namen(x)} werden Stammgäste` : `${zitat(x.namen[0]) ?? 'Ein Gast'} wird Stammgast und kommt wieder`;
    } else if (x.art === 'anfrage') {
      text = `${mehr ? `${x.n} Anfragen für Dauerplätze` : `${zitat(x.namen[0]) ?? 'Jemand'} fragt nach einem Dauerplatz`} (freie Box ${antippen})`;
    } else if (x.art === 'kuendigung') {
      text = `Nicht umgelegt: ${der} von ${plaetze(x)} ${mehr ? 'kündigen' : 'kündigt'} zum Saisonende`;
    } else if (x.art === 'umbau') {
      text = `Kein Platz nach dem Umbau: ${der} von ${plaetze(x)} ${mehr ? 'gehen' : 'geht'}`;
    } else if (x.art === 'abschied') {
      text = `Saisonende: ${der} von ${plaetze(x)} ${mehr ? 'sind' : 'ist'} weg, wieder frei für Gäste`;
    }
    if (text) aus.push({ art: x.art, text, pinnwand: x.art === 'post' || x.art === 'stammgast' });
  }
  return aus;
}

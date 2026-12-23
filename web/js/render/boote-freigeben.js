// Speicher weggefahrener Boote freigeben (Welle 2, W2-06; Welle 1 leistung A1).
//
// Ein Boot, das den Hafen verlässt, wird aus der Szene genommen (BoatAnim.remove), seine Netze
// (Rumpf, Aufbau, Segel, Bändchen, Kielwasser) blieben aber im Grafikspeicher. Über eine lange Sitzung
// wuchs so die Zahl der Geometrien ohne Ende (Nordsee Stufe 9: rund +100 je Spieltag), bis Safari am
// iPhone den Tab schließt.
//
// Dieses Modul merkt sich die Boote von game.boatAnim. Ist eines fort und sein Modell seit mindestens
// einer Prüfung ohne Platz in der Szene, gibt es dessen Geometrien frei. Was noch irgendwo in der Szene
// oder an einem anderen Boot hängt (gemeinsam genutzte Netze), bleibt. Materialien und Texturen bleiben
// ebenfalls: sie sind meist geteilt, ihr Freigeben kostete beim nächsten Boot ein neues Übersetzen.
//
// Taucht ein Modell nach dem Freigeben doch wieder auf, lädt Three.js die Netze neu hoch; es geht
// nichts kaputt. Zahlen für Tests: game.booteFreigeben.stand() -> { boote, freigegeben, wartet }.

const PRUEF_MS = 1000;   // echte Zeit zwischen zwei Prüfungen

// Alle Geometrien unter einem Objekt (auch versteckte Teile)
function geometrienVon(o, menge) {
  if (!o) return menge;
  o.traverse((k) => { if (k.geometry) menge.add(k.geometry); });
  return menge;
}

// Teile eines Boots, die nicht am Modell hängen (boat-anim.js: Kielwasser, Schaum, Wurfknoten)
function anhaengsel(a) {
  const liste = [a.wake, a.knoten];
  if (Array.isArray(a.foam)) liste.push(...a.foam);
  return liste.filter(Boolean);
}

export function init(game) {
  let bekannt = new Set();
  const wartet = new Map();          // BoatAnim -> Zahl der Prüfungen, seit es fort ist
  let freigegeben = 0;
  let zuletzt = 0;

  function aufraeumen(fort) {
    // Was noch gebraucht wird: alles in der Szene und alle Boote, die es noch gibt
    const inGebrauch = new Set();
    geometrienVon(game.scene, inGebrauch);
    for (const a of game.boatAnim?.boats ?? []) {
      geometrienVon(a.model, inGebrauch);
      for (const t of anhaengsel(a)) geometrienVon(t, inGebrauch);
    }
    for (const a of fort) {
      const weg = new Set();
      geometrienVon(a.model, weg);
      for (const t of anhaengsel(a)) geometrienVon(t, weg);
      for (const g of weg) {
        if (inGebrauch.has(g)) continue;
        g.dispose();
        freigegeben++;
      }
    }
  }

  game.onTick(() => {
    const jetzt = performance.now();
    if (jetzt - zuletzt < PRUEF_MS) return;
    zuletzt = jetzt;
    const boote = game.boatAnim?.boats;
    if (!boote) return;
    const jetztDa = new Set(boote);
    for (const a of bekannt) if (!jetztDa.has(a) && !wartet.has(a)) wartet.set(a, 0);
    bekannt = jetztDa;
    if (!wartet.size) return;
    const fort = [];
    for (const [a, n] of wartet) {
      // wieder da (oder Modell wieder in der Szene): nichts tun
      if (jetztDa.has(a) || a.model?.parent) { wartet.delete(a); continue; }
      // erst bei der zweiten Prüfung freigeben: ein kurzes Umhängen eines Modells kostet nichts
      if (n < 1) { wartet.set(a, n + 1); continue; }
      wartet.delete(a);
      fort.push(a);
    }
    if (fort.length) aufraeumen(fort);
  });

  game.booteFreigeben = {
    stand: () => ({ boote: bekannt.size, freigegeben, wartet: wartet.size }),
  };
}

export default init;

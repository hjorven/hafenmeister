// Immer nur ein großes Fenster: Gästebuch, Logbuch, Statistik, Bauen, Fotomodus und die
// Tastenhilfe schließen sich gegenseitig. Am PC öffnen Tasten (N, J, T, B, P, F1) jedes
// davon auch, wenn schon ein anderes offen ist; ohne diese Absprache lagen sie übereinander.
//
// const auf = einFenster(game, 'logbuch', schliessen);   // einmal beim Start
// auf();                                                  // in oeffnen(), bevor es sichtbar wird
//
// Ereignis: 'fenster:auf' { name }
export function einFenster(game, name, schliessen) {
  game.on('fenster:auf', (d) => { if (d?.name !== name) schliessen(); });
  return () => game.emit('fenster:auf', { name });
}

// ------------------------------------------------------------------ Fokus und Tastatur (W2-23)
// Welle 1 barriere C4, quer C8: Tafeln setzten beim Öffnen per Skript den Fokus; am Tablet und iPhone erschien
// dann der gelbe Fokusrahmen auch nach einem Fingertipp und sah wie eine Auswahl aus. Regel: Der Rahmen zeigt
// sich nur, solange zuletzt die Tastatur benutzt wurde (Klasse hm-tastatur am body, Stil in ui/lesbarkeit-stil.js).

let modusAn = false;
export function tastaturModus() {
  if (modusAn || typeof document === 'undefined') return;
  modusAn = true;
  const setze = (an) => document.body?.classList.toggle('hm-tastatur', an);
  // Nur Tasten, die den Fokus bewegen oder Knöpfe auslösen; Spieltasten (F, N, P ...) zählen nicht
  const FOKUS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ', 'Escape']);
  document.addEventListener('keydown', (e) => { if (FOKUS.has(e.key) && !e.altKey && !e.metaKey && !e.ctrlKey) setze(true); }, true);
  document.addEventListener('pointerdown', () => setze(false), true);
}

// Merkt beim Öffnen, wo der Fokus war, und gibt ihn beim Schließen dorthin zurück (sonst landete er nach Esc auf
// <body>). ziel() liefert den Rückfall, z. B. den Menü-Knopf, wenn vorher nichts Sinnvolles fokussiert war.
//   const zurueck = fokusZurueck(tafel, () => menueKnopf);   // einmal
//   zurueck();                                               // nach dem Schließen
// Nur wenn der Fokus noch in der Tafel steckt (oder auf <body> gefallen ist): wer inzwischen woanders hingeklickt
// hat, behält seinen Fokus.
export function fokusZurueck(tafel, ziel) {
  return () => {
    const a = document.activeElement;
    if (a && a !== document.body && !tafel.contains(a)) return;
    const z = ziel?.();
    if (z && !z.hidden && z.isConnected) z.focus({ preventScroll: true });
  };
}

// Wahlgruppe (role="radiogroup") mit Pfeiltasten: links/oben eine Stufe zurück, rechts/unten weiter, Home/End.
// waehle(knopf) löst die Wahl aus (wie ein Klick); der Fokus wandert mit.
export function pfeilWahl(gruppe, waehle) {
  gruppe.addEventListener('keydown', (e) => {
    const knoepfe = [...gruppe.querySelectorAll('[role="radio"]')];
    const i = knoepfe.indexOf(document.activeElement);
    if (i < 0) return;
    const n = knoepfe.length;
    const ziel = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
    if (ziel === undefined) return;
    e.preventDefault();
    e.stopPropagation();   // Pfeiltasten bewegen sonst die Kamera (ui/input-pc.js)
    const k = knoepfe[(ziel + n) % n];
    waehle(k);
    k.focus();
  });
}

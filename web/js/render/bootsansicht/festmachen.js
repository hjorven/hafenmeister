// Bootsansicht: Boot ist fest oder aus der Box heraus (Box blitzt auf, Antippen frei, an der Boje melden).
// Teil von render/boat-view.js (docs/bootsansicht.md).

export function festmachen(v) {
  const { game, boats } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const platzBerth = (...a) => v.platzBerth(...a);
  const fahreZu = (...a) => v.fahreZu(...a);

  // Boot ist am Platz fest: die Box blitzt einmal hell auf (Form und Drehung der Box aus render/stege.js)
  // Der Blitz laeuft in echter Zeit (0,9 s), auch bei 3x/8x und in der Pause, sonst ist er bei Zeitraffer weg.
  const blitze = new Map();     // platzId -> Startzeit (performance.now)
  game.on('boat:moored', (d) => {
    const id = d?.berth;
    if (!id || String(id).startsWith('boje-') || !game.stege?.platz?.(id)?.mesh) return;
    blitze.set(id, performance.now());
  });
  game.onTick(() => {
    const jetzt = performance.now();
    for (const [id, t0] of blitze) {
      const mat = game.stege?.platz?.(id)?.mesh?.material;
      const r = 1 - (jetzt - t0) / 900;
      if (!mat || r <= 0) {
        blitze.delete(id);
        if (mat) mat.opacity = 0;
        continue;
      }
      mat.color.set('#ffffff');
      mat.opacity = 0.55 * r * r;
    }
  });

  // Ablegendes Boot ist aus der Box heraus: die Spielregeln geben die Box frei (state.leaving, PR 93)
  game.on('boat:clear', (d) => {
    if (!d || !boats.has(d.id) || String(d.berth ?? '').startsWith('boje-') || String(d.berth ?? '').startsWith('anker-')) return;
    game.emit('boot:aus-box', { id: d.id });
  });

  // Ankommendes Boot ist von See her in der Karte: ab jetzt laesst es sich antippen und zuweisen
  // (bei Andrang faehrt es sonst nach kurzer Zeit selbst in eine Box, ohne je an der Boje zu liegen)
  game.on('boat:im-revier', (d) => {
    const e = boats.get(d?.id);
    if (e?.pick) { e.anim.model.userData.pick = e.pick; e.pick = null; }
  });

  // Boot ist sichtbar an der Boje fest: ab jetzt laeuft seine Geduld (Spielregeln)
  game.on('boat:moored', (d) => {
    const e = boats.get(d?.id);
    if (e) e.anim.reserviert = null;      // jetzt traegt berth den Platz
    if (e?.pick) { e.anim.model.userData.pick = e.pick; e.pick = null; }
    const art = String(d?.berth ?? '');
    if (!d || !e || !(art.startsWith('boje-') || art.startsWith('anker-'))) return;
    if (e.spaeter) {
      // unterwegs schon zugewiesen: jetzt von der Boje aus zum Platz
      const b = platzBerth(e.spaeter);
      if (b) fahreZu(e, e.spaeter, b);
      return;
    }
    // die Spielregeln kennen nur ihre eigene Bojennummer
    game.emit('boot:an-boje', { id: d.id, boje: e.info.boje ?? 0, platz: art });
  });

  Object.assign(v, {  });
}

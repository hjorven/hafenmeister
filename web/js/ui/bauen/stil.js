// Bauen-Menü (ui/bauen/): Stil der Baukarte, Schilder und des Hinweises "Als Nächstes".
// Gehört zum Layout der Liste (Welle 2: W2-15).
export function stil() {
  if (document.getElementById('bauen-stil')) return;
  const s = document.createElement('style');
  s.id = 'bauen-stil';
  s.textContent = `
    #card.bau-karte { display: flex; flex-direction: column; gap: 8px; }
    #card.bau-karte > * { flex-shrink: 0; }
    #card.bau-karte > .bau-liste { flex: 0 1 auto; min-height: 0; }
    .bau-kopf { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
    .bau-kopf h2 { margin: 0; min-width: 0; flex: 1 1 auto; overflow-wrap: anywhere; }
    .bau-kasse { flex: 0 0 auto; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; opacity: 0.8; }
    /* "Als Nächstes" in der Karte: eine Zeile, der ganze Satz steht im Titel (W2-15); hohe Bildschirme zwei Zeilen */
    .bau-rat { display: flex; align-items: baseline; gap: 8px; min-width: 0; text-align: left; border: 0; border-radius: 12px; padding: 7px 12px;
      background: #e8f4ee; color: #1d3245; font: inherit; font-size: 0.92rem; line-height: 1.3; cursor: pointer; }
    .bau-rat .bau-tipp-titel { flex: none; }
    .bau-rat-text { flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    @media (min-width: 900px) and (min-height: 821px) {
      .bau-rat { display: grid; gap: 2px; padding: 9px 12px; }
      .bau-rat-text { white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    }
    .bau-tipp-titel { font-size: 0.72rem; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: #2a7d63; }
    .bau-automatik { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
    .bau-automatik-titel { flex: 1 0 100%; font-weight: 600; }
    .bau-automatik .bau-schalter { flex: 1 1 0; min-width: 0; max-width: 120px; white-space: nowrap; min-height: 40px; padding: 6px 10px; border: 2px solid #1d3245;
      border-radius: 6px; background: #2a9d8f; color: #fff; font-weight: 600; }
    .bau-automatik .bau-schalter[aria-pressed="false"] { background: #eee6d2; color: #5b6670; }
    .bau-belegung .bau-schalter { flex: 1 1 30%; max-width: none; overflow: hidden; text-overflow: ellipsis; }
    .bau-belegung-text { flex: 1 0 100%; font-size: 0.8rem; opacity: 0.8; }
    .bau-auswahl { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 2px; }
    .bau-farbe { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 4px 10px 4px 6px; border: 2px solid rgba(29, 50, 69, 0.18); border-radius: 10px; background: #fff; font: inherit; font-size: 0.8rem; color: #1d3245; cursor: pointer; }
    .bau-farbe[aria-checked="true"] { border-color: #1d3245; box-shadow: 0 1px 4px rgba(20, 40, 60, 0.2); font-weight: 700; }
    .bau-farbe-punkt { width: 18px; height: 18px; border-radius: 4px; border: 1px solid rgba(0, 0, 0, 0.25); flex: 0 0 auto; }
    /* Reiter: eine Zeile, waagerecht wischbar (W2-15); Verlauf am Rand zeigt, dass es weitergeht */
    .bau-reiter { display: flex; flex-wrap: nowrap; gap: 2px; background: rgba(29, 50, 69, 0.07); border-radius: 12px; padding: 4px;
      overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
    .bau-reiter::-webkit-scrollbar { display: none; }
    .bau-reiter.mehr-rechts { -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); }
    .bau-reiter.mehr-links { -webkit-mask-image: linear-gradient(to left, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(to left, #000 calc(100% - 28px), transparent); }
    .bau-reiter.mehr-links.mehr-rechts { -webkit-mask-image: linear-gradient(to right, transparent, #000 28px, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(to right, transparent, #000 28px, #000 calc(100% - 28px), transparent); }
    .bau-tab { flex: 1 0 auto; min-width: max-content; white-space: nowrap; border: 0; border-radius: 9px; background: none; font: inherit; font-size: 0.8rem; font-weight: 600; color: #1d3245;
      min-height: 40px; padding: 4px 8px; display: flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; }
    .bau-tab-sym { flex: none; width: 16px; height: 16px; color: #1d3245; }
    .bau-tab[aria-selected="false"] .bau-tab-sym { opacity: 0.75; }
    .bau-tab[aria-selected="true"] { background: #fff; box-shadow: 0 1px 4px rgba(20, 40, 60, 0.15); }
    .bau-zahl { min-width: 16px; height: 16px; border-radius: 8px; background: #2a9d8f; color: #fff; font-size: 0.7rem; display: inline-grid; place-items: center; padding: 0 4px; }
    .bau-liste { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; overscroll-behavior: contain; max-height: min(46vh, 420px); padding: 8px 2px 2px 0; }
    /* Nachrüstungen eines Stegs gebündelt (W2-15): Kopfzeile klappt die Auswahl auf */
    /* Pfeil vor dem Namen: zu nach rechts, offen nach unten */
    .bau-gruppe .bau-zeile-name::before { content: ''; display: inline-block; width: 6px; height: 6px; margin: 0 8px 2px 1px;
      border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(-45deg); opacity: 0.7; }
    .bau-gruppe[aria-expanded="true"] .bau-zeile-name::before { transform: rotate(45deg); margin-bottom: 4px; }
    .bau-gruppe-zahl { font-weight: 600; opacity: 0.65; margin-left: 4px; }
    .bau-gruppe-box { display: flex; flex-direction: column; gap: 4px; flex: none; }
    .bau-gruppe-inhalt { display: flex; flex-direction: column; gap: 4px; padding-left: 14px; border-left: 3px solid rgba(42, 125, 99, 0.35); margin-left: 6px; }
    .bau-gruppe .bau-gruppe-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bau-leitstelle .bau-automatik { margin-top: 0; }
    .bau-leitstelle .bau-automatik + .bau-automatik { margin-top: 10px; }
    .bau-fertig { margin: 0; font-size: 0.95rem; line-height: 1.35; }
    .bau-zeile { position: relative; display: grid; gap: 2px; text-align: left; border: 1px solid rgba(29, 50, 69, 0.12); border-radius: 12px;
      background: #fff; padding: 10px 12px; font: inherit; color: #1d3245; cursor: pointer; }
    .bau-zeile:hover { border-color: #2a9d8f; }
    .bau-zeile-kopf { display: flex; justify-content: space-between; gap: 10px; font-weight: 700; }
    .bau-zeile-preis { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .bau-zeile.teuer .bau-zeile-preis { color: #9a4a3c; }
    .bau-zeile-text { font-size: 0.86rem; line-height: 1.3; opacity: 0.8; }
    .bau-zeile.gesperrt { background: transparent; border-style: dashed; cursor: default; }
    .bau-zeile.gesperrt .bau-zeile-kopf, .bau-zeile.gesperrt .bau-zeile-text { opacity: 0.55; }
    .bau-zeile[data-bau="hafen:stufe"].gesperrt { cursor: pointer; }
    .bau-marke { position: absolute; top: -8px; right: 10px; background: #f2c14e; color: #1d3245; font-size: 0.68rem; font-weight: 800;
      border-radius: 6px; padding: 1px 6px; }
    .bau-leer { margin: 6px 0; opacity: 0.7; font-size: 0.9rem; }
    .bau-nutzen { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 0.92rem; line-height: 1.35; }
    .bau-geschenk { margin: 0; padding: 8px 10px; background: #e3f3df; color: #24442a; border: 2px solid #5c9a52; font-size: 0.9rem; line-height: 1.35; }
    #card .bau-ja.bau-leuchtet { animation: bau-leuchten 1.4s ease-in-out infinite; }
    @keyframes bau-leuchten { 0%, 100% { box-shadow: 0 0 0 2px rgba(242,193,78,.9), 0 0 10px 2px rgba(242,193,78,.5); } 50% { box-shadow: 0 0 0 4px rgba(242,193,78,.6), 0 0 18px 6px rgba(242,193,78,.35); } }
    @media (prefers-reduced-motion: reduce) { #card .bau-ja.bau-leuchtet { animation: none; box-shadow: 0 0 0 3px rgba(242,193,78,.9); } }
    .bau-bedarf { margin: 0; padding: 8px 10px; border-radius: 10px; background: #fff4dc; font-size: 0.9rem; line-height: 1.35; }
    .bau-endgueltig { background: #fde3dc; color: #7a2414; font-weight: 600; }
    .bau-preis { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
    .bau-fortschritt { display: grid; gap: 6px; font-size: 0.86rem; }
    .bau-balken-zeile { display: grid; gap: 3px; }
    .bau-balken { height: 8px; border-radius: 4px; background: rgba(29, 50, 69, 0.12); overflow: hidden; }
    .bau-balken > span { display: block; height: 100%; background: #2a9d8f; border-radius: 4px; }
    #card.bau-karte .card-actions { display: flex; gap: 8px; flex-wrap: nowrap; }
    #card.bau-karte .bau-zeile { flex: none; }
    #card.bau-karte .card-actions .hud-btn { flex: 1 1 auto; }
    .bau-ja:not(:disabled) { background: #2a9d8f !important; color: #fff !important; flex: 2 1 auto !important; }
    .bau-schilder { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 4; }
    .bau-schilder[hidden] { display: none; }
    .bau-schild { position: absolute; left: 0; top: 0; pointer-events: auto; display: grid; gap: 0; text-align: center; border: 0;
      border-radius: 10px; padding: 4px 9px; background: rgba(255, 252, 246, 0.95); color: #1d3245; font: inherit; font-size: 12px;
      line-height: 1.2; box-shadow: 0 2px 8px rgba(20, 40, 60, 0.25); cursor: pointer; white-space: nowrap; }
    .bau-schild::after { content: ''; position: absolute; left: var(--zeiger-x, 50%); bottom: -5px; margin-left: -5px; border: 5px solid transparent;
      border-bottom: 0; border-top-color: rgba(255, 252, 246, 0.95); }
    .bau-schild-name { font-weight: 700; }
    .bau-schild-preis { font-variant-numeric: tabular-nums; color: #2a7d63; font-weight: 700; }
    .bau-schild.teuer .bau-schild-preis { color: #9a4a3c; }
    .bau-schild.empfohlen { outline: 3px solid #f2c14e; }
    .bau-schild.rand::after { display: none; }
    .bau-rueck { justify-self: center; margin-top: 6px; border: 0; background: none; color: #1d3245; font: inherit; font-size: 0.85rem;
      text-decoration: underline; cursor: pointer; min-height: 40px; padding: 0 12px; }   /* 10 s zum Treffen: Fingergröße (Zusammenspiel 2) */
    .bau-spar { border: 2px dashed #b8862a; background: #fff8e6; color: #6b4e12; border-radius: 10px; font: inherit; font-size: 0.85rem;
      font-weight: 700; min-height: 38px; padding: 6px 10px; cursor: pointer; }
    .bau-spar.an { border-style: solid; background: #f2c14e; color: #1d3245; }
    .bau-sparbalken { position: absolute; left: 8px; right: 8px; bottom: 3px; height: 4px; background: rgba(29, 50, 69, 0.15); pointer-events: none; }
    .bau-sparbalken[hidden] { display: none; }
    .bau-sparbalken > span { display: block; height: 100%; width: 0; background: #e8b02c; transition: width 0.4s; }
    .bau-sparbalken.voll > span { background: #2a9d8f; }
    .bau-sparschild { z-index: 3; }
    .hm-status { position: relative; }
    .bau-sparschild[hidden] { display: none; }
    /* Zu wenig Platz: schmal mit gekuerztem Namen (ein Preis allein sagt nicht, was es ist; Feature-Test 14.11.),
       zuletzt ein Punkt mit Plus (Antippen oeffnet die Vorschau) */
    .bau-schild.klein { padding: 3px 6px; }
    .bau-schild.klein .bau-schild-name { max-width: 84px; overflow: hidden; text-overflow: ellipsis; font-size: 11px; }
    .bau-schild.punkt { width: 22px; height: 22px; padding: 0 !important; border-radius: 50%; place-items: center; }
    .bau-schild.punkt > span { display: none; }
    .bau-schild.punkt::before { content: '+'; font-weight: 800; font-size: 15px; line-height: 1; color: #2a7d63; }
    /* Punkt sieht 22 px groß aus, nimmt den Finger aber auf 40 px an (Zusammenspiel 2) */
    .bau-schild.punkt::after { display: block; content: ''; left: -9px; top: -9px; right: -9px; bottom: -9px; margin: 0; border: 0; }
    .bau-schild.unten::after { bottom: auto; top: -5px; border-top: 0; border-bottom: 5px solid rgba(255, 252, 246, 0.95); }
    .bau-schild.rand::before { content: attr(data-pfeil); position: absolute; left: -6px; top: -8px; width: 20px; height: 20px;
      border-radius: 50%; background: #1d3245; color: #fff; font-size: 12px; line-height: 20px; text-align: center; }
    .bau-flieger { position: absolute; left: 0; top: 0; z-index: 6; pointer-events: none; font-weight: 800; font-size: 18px; color: #fff;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5), 0 0 10px rgba(42, 157, 143, 0.9); white-space: nowrap; }
    .bau-tipp { position: absolute; z-index: 5; max-width: min(320px, calc(100vw - 32px)); display: grid; gap: 1px; text-align: left;
      border: 0; border-radius: 14px; padding: 8px 12px; background: rgba(255, 252, 246, 0.96); color: #1d3245; font: inherit;
      font-size: 13px; line-height: 1.3; box-shadow: 0 3px 12px rgba(20, 40, 60, 0.22); cursor: pointer; }
    .bau-tipp[hidden] { display: none; }
    .bau-tipp::after { content: ''; position: absolute; right: 26px; bottom: -6px; border: 6px solid transparent; border-bottom: 0;
      border-top-color: rgba(255, 252, 246, 0.96); }
    .bau-tipp.links::after { right: auto; left: 26px; }
    #btn-build { position: relative; }
    #btn-build.bau-punkt::after { content: ''; position: absolute; top: -4px; right: -4px; width: 12px; height: 12px; border-radius: 50%;
      background: #f2c14e; border: 2px solid #fff; }
    body.building.paused #stage { filter: none !important; }
    /* Baumodus: Seitenleiste (Wetter, Tagesziele, Stufenziel) weg, die Karte zeigt den Rat selbst */
    body.building #hm-seite { display: none !important; }
    body.foto .bau-tipp, body.foto .bau-schilder { display: none; }
    @media (max-width: 599px), (max-height: 499px) {
      .bau-liste { max-height: 34dvh; gap: 4px; }
      .bau-zeile { padding: 8px 10px; }
      /* Name einzeilig, der Preis bleibt ganz (W2-15: lange Namen brachen am iPhone SE in zwei Zeilen) */
      .bau-zeile-name { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .bau-zeile-preis { flex: none; }
      .bau-zeile:not(.gesperrt) .bau-zeile-text { display: none; }
      .bau-zeile-text { font-size: 0.78rem; }
      /* Eine Zeile (W2-15, vorher zwei): der ganze Satz steht im Titel und in der Vorschau, die das Antippen öffnet */
      .bau-rat .bau-tipp-titel { display: none; }
      #card.bau-karte { gap: 6px; }
      .bau-nutzen, .bau-bedarf { font-size: 0.86rem; }
      .bau-rat { padding: 6px 10px; font-size: 0.86rem; }
    }
    /* Flache Tablets und kleine Fenster: Beschreibung der Zeile einzeilig, damit mehr Einträge ins Bild passen (W2-15) */
    @media (max-height: 760px) {
      .bau-zeile-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .bau-zeile { padding-top: 8px; padding-bottom: 8px; }
    }
    /* Handy quer: wenig Hoehe, der Hinweis steht schon ueber dem Knopf, die Liste bekommt den Platz */
    @media (max-height: 499px) {
      .bau-liste { max-height: calc(100dvh - 150px); }
      .bau-tab { min-height: 36px; }
      .bau-zeile { padding: 8px 10px; }
      #card.bau-karte .card-actions .hud-btn { min-height: 38px; }
    }
  `;
  document.head.append(s);
}

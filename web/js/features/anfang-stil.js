// Stil der Stufe-0-Schilder, Begrüßung, Fähnchen und Randzeiger (features/anfang.js, docs/stufe0.md).
// Eigene Datei, damit anfang.js unter der Größengrenze aus tests/code-gesundheit.test.mjs bleibt.
export const CSS = `
body.hm-af-laden-auf .hm-tipp { visibility: hidden; }
#hm-anfang-ebene { position: absolute; inset: 0; pointer-events: none; z-index: 7; overflow: hidden; }
body.foto #hm-anfang-ebene, body.building #hm-anfang-ebene, body.hm-ueberblick #hm-anfang-ebene { display: none !important; }
body.hm-stufe0 #btn-build, body.hm-stufe0 #bau-tipp { display: none !important; }
.hm-af { position: absolute; left: 0; top: 0; pointer-events: auto; cursor: pointer; touch-action: manipulation;
  -webkit-tap-highlight-color: transparent; display: flex; align-items: center; gap: 4px; min-height: 36px; min-width: 44px;
  padding: 2px 8px 3px 5px; border: 0; border-radius: 0; white-space: nowrap; transform: translate(-50%, -100%);
  font: 15px/18px var(--hm-pixel, 'Pixelify Sans', monospace); color: #24364a; background: #f4efe2;
  box-shadow: 0 0 0 2px #24364a, 2px 3px 0 2px rgba(20,32,48,.3); }
.hm-af[hidden] { display: none; }
.hm-af::after { content: ''; position: absolute; left: calc(50% + var(--hm-af-pfeil, 0px)); bottom: -8px; margin-left: -5px; border: 5px solid transparent; border-top-color: #24364a; border-bottom: 0; }
.hm-af small { font-size: 12px; color: #5a6a7c; }
.hm-af.knapp { color: #8a95a3; }
.hm-af.knapp .hm-pixelbild { opacity: .55; }
.hm-af.muenze { background: #fde49a; animation: hm-af-wippen 1s steps(4, jump-none) infinite; touch-action: none; }
.hm-af-fahne { position: absolute; left: 0; top: 0; pointer-events: none; white-space: nowrap; padding: 1px 6px 2px;
  font: 12px/15px var(--hm-pixel, 'Pixelify Sans', monospace); color: #fffaf0; background: rgba(36, 54, 74, .9); }
.hm-af-fahne[hidden] { display: none; }
.hm-af-fahne.frei::after { content: ''; position: absolute; left: 50%; bottom: -6px; margin-left: -4px; border: 4px solid transparent; border-top-color: rgba(36, 54, 74, .9); border-bottom: 0; }
.hm-af-zeiger { position: absolute; left: 0; top: 0; pointer-events: auto; cursor: pointer; display: flex; align-items: center; gap: 4px;
  min-height: 36px; min-width: 44px; padding: 2px 8px 3px 6px; border: 0; border-radius: 0; white-space: nowrap; touch-action: manipulation;
  font: 13px/16px var(--hm-pixel, 'Pixelify Sans', monospace); color: #24364a; background: #fffaf0;
  box-shadow: 0 0 0 2px #24364a, 0 0 0 4px #f2c14e, 2px 3px 0 4px rgba(20,32,48,.3); transform: translate(-50%, -50%); }
.hm-af-zeiger[hidden] { display: none; }
.hm-af-zeiger .spitze { display: block; flex: none; width: 12px; height: 12px; background: #24364a;
  clip-path: polygon(0 8%, 100% 50%, 0 92%, 22% 50%); transform: rotate(var(--hm-af-winkel, 0deg)); }
.hm-af-zeiger:focus-visible { outline: 3px dashed #f2c14e; outline-offset: 2px; }
.hm-af.gast { background: #fffaf0; animation: hm-af-wippen 1.2s steps(4, jump-none) infinite; }
.hm-af.steg { background: #fffaf0; box-shadow: 0 0 0 2px #24364a, 0 0 0 4px #f2c14e, 2px 3px 0 4px rgba(20,32,48,.3); }
.hm-af.steg.knapp { box-shadow: 0 0 0 2px #24364a, 2px 3px 0 2px rgba(20,32,48,.3); }
.hm-af.wagen { min-height: 32px; padding: 1px 6px 2px 4px; font-size: 13px; }
.hm-af.nein { animation: hm-af-nein .3s steps(6, jump-none); }
.hm-af:focus-visible { outline: 3px dashed #f2c14e; outline-offset: 2px; }
@keyframes hm-af-wippen { 0%, 100% { margin-top: 0; } 50% { margin-top: -3px; } }
@keyframes hm-af-nein { 0%, 100% { margin-left: 0; } 25% { margin-left: -5px; } 75% { margin-left: 5px; } }
.hm-af-laden { position: absolute; pointer-events: auto; z-index: 8; min-width: 220px; box-sizing: border-box; overflow-y: auto; overscroll-behavior: contain; padding: 8px 10px 10px; background: #fffaf0;
  color: #24364a; font: 14px/18px var(--hm-pixel, 'Pixelify Sans', monospace); box-shadow: 0 0 0 2px #24364a, 3px 4px 0 2px rgba(20,32,48,.3); }
.hm-af-laden[hidden] { display: none; }
.hm-af-laden h3 { margin: 0 0 6px; font-size: 15px; font-weight: 600; }
.hm-af-laden button { display: flex; width: 100%; justify-content: space-between; gap: 10px; align-items: center; min-height: 40px;
  margin-top: 6px; padding: 2px 8px; border: 0; border-radius: 0; cursor: pointer; text-align: left; font: inherit; color: #24364a;
  background: #f4efe2; box-shadow: inset 0 -3px 0 rgba(0,0,0,.12); }
.hm-af-laden button span small { display: block; font-size: 12px; color: #5a6a7c; }
.hm-af-laden button:disabled { cursor: default; color: #8a95a3; }
.hm-af-laden button.gekauft { background: #e6f1e4; }
/* Begrüßung: Lage rechnet grussLegen() (oben unter der Statuszeile, Handy quer rechts am Rand), nie über den Schildern;
   wird sie zu niedrig, rollt der Text und "Los geht's" bleibt immer sichtbar (W2-19) */
.hm-af-gruss { position: absolute; left: 50%; top: 64px; pointer-events: auto; z-index: 9; display: flex; flex-direction: column;
  width: min(360px, calc(100% - 24px)); box-sizing: border-box; padding: 10px 14px 10px; background: var(--hm-papier, #fffaf0);
  color: #24364a; font: var(--hm-s, 15px)/1.4 var(--hm-pixel, 'Pixelify Sans', monospace); box-shadow: 0 0 0 2px #24364a, 3px 4px 0 2px rgba(20,32,48,.3); }
.hm-af-gruss[hidden] { display: none; }
.hm-af-gruss .text { overflow-y: auto; overscroll-behavior: contain; min-height: 0; flex: 1 1 auto; }
.hm-af-gruss .knoepfe { flex: none; }
.hm-af-gruss .klein { font-size: 13px; color: #5a6a7c; }
.hm-af-gruss.eng { padding: 6px 12px 8px; line-height: 1.3; }
.hm-af-gruss.eng .titel { margin: 0 0 3px; }
.hm-af-gruss.eng .knoepfe { margin-top: 6px; }
.hm-af-gruss .ober { font-size: 13px; color: #5a6a7c; }
.hm-af-gruss .titel { font-size: calc(var(--hm-s, 15px) + 3px); font-weight: 600; margin: 2px 0 6px; }
.hm-af-gruss p { margin: 0; }
.hm-af-gruss .knoepfe { display: flex; justify-content: flex-end; align-items: center; gap: 10px; margin-top: 10px; }
.hm-af-gruss button { min-height: 40px; padding: 0 18px; border: 0; border-radius: 0; cursor: pointer; font: inherit;
  background: var(--hm-meer, #23897d); color: #fff; box-shadow: inset 0 -4px 0 rgba(0,0,0,.2); }
.hm-af-flug { position: absolute; pointer-events: none; transform: translate(-50%, -50%); padding: 1px 5px 2px;
  font: 14px/16px var(--hm-pixel, 'Pixelify Sans', monospace); color: #24364a; background: #fde49a;
  box-shadow: 0 0 0 2px #24364a; animation: hm-af-steigen 1.4s steps(14, jump-none) forwards; }
.hm-af-flug.seitlich { transform: translate(0, -50%); }
@keyframes hm-af-steigen { 0% { opacity: 0; margin-top: 4px; } 15% { opacity: 1; margin-top: 0; } 75% { opacity: 1; margin-top: -24px; } 100% { opacity: 0; margin-top: -32px; } }
@media (prefers-reduced-motion: reduce) { .hm-af.muenze, .hm-af.gast { animation: none; } }
body.hm-ruhig .hm-af.muenze, body.hm-ruhig .hm-af.gast { animation: none; }
`;

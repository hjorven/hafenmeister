// Karte einer echten Küste (11 bis 15) laden, bevor ein Modul startet (W2-36, Welle 1 code C10).
// Steht in MODULES (main.js): loadModules wartet, bis alle Module geladen sind, erst dann laufen die init.
// Das await auf oberster Ebene steht mit Absicht nur hier: diese Datei laden die Specs nie.
import { ladeVorbilder } from './natur.js';
import { brauchtVorbild, ohneVorbildWeiter } from './formen.js';

if (brauchtVorbild()) {
  try { await ladeVorbilder(); } catch (err) { ohneVorbildWeiter(err); }
}

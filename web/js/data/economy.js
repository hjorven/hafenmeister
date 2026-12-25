// Hafenmeister: alle Spielzahlen (Wirtschaft, Fortschritt, Bauwerke, Services, Ereignisse).
//
// Reines Datenmodul ohne Logik. web/js/sim.js und die Services lesen nur von hier (ECONOMY), damit
// das Balancing an einer Stelle passiert. Die Zahlen selbst stehen seit Welle 2 (W2-01) in
// Teildateien, je ECONOMY-Abschnitt eine: web/js/data/zahlen/<abschnitt>.js (Dateiname = Schlüssel,
// zum Beispiel zahlen/flottillen.js für ECONOMY.flottillen). Diese Datei setzt sie nur zusammen.
// Ein Paket ändert nur seine eigene Teildatei; ein neuer Abschnitt bekommt eine neue Teildatei und
// eine Import- und eine Schlüsselzeile hier. Danach `node tools/zahlen.mjs --schreiben` und
// docs/zahlen.md mit committen. Beschreibung docs/balancing.md. Prüfen und durchspielen:
//   node tools/balance.mjs --pruefen
//   node tools/balance.mjs
//
// Einheiten: Geld in Euro, Zeit in Spieltagen (1 Spieltag = 120 s bei 1x), Ruf in Ankern 1..5.
// Platz-ids stammen aus web/js/data/harbor.js (erzeugt, nicht von Hand ändern).

import zeit from './zahlen/zeit.js';
import warten from './zahlen/warten.js';
import passgenau from './zahlen/passgenau.js';
import umlegen from './zahlen/umlegen.js';
import paeckchen from './zahlen/paeckchen.js';
import wind from './zahlen/wind.js';
import tagestoern from './zahlen/tagestoern.js';
import fangfahrt from './zahlen/fangfahrt.js';
import kurzhalt from './zahlen/kurzhalt.js';
import hinUndHer from './zahlen/hinUndHer.js';
import hellingPass from './zahlen/hellingPass.js';
import geschichten from './zahlen/geschichten.js';
import klassen from './zahlen/klassen.js';
import platzMix from './zahlen/platzMix.js';
import wunschBonus from './zahlen/wunschBonus.js';
import kassieren from './zahlen/kassieren.js';
import passregel from './zahlen/passregel.js';
import wuensche from './zahlen/wuensche.js';
import wunschAnzahl from './zahlen/wunschAnzahl.js';
import angebotWunsch from './zahlen/angebotWunsch.js';
import platzarten from './zahlen/platzarten.js';
import stromAnSteg from './zahlen/stromAnSteg.js';
import ruf from './zahlen/ruf.js';
import fischer from './zahlen/fischer.js';
import dauerlieger from './zahlen/dauerlieger.js';
import stammgaeste from './zahlen/stammgaeste.js';
import tagesziele from './zahlen/tagesziele.js';
import erfolge from './zahlen/erfolge.js';
import besucher from './zahlen/besucher.js';
import stufen from './zahlen/stufen.js';
import verbund from './zahlen/verbund.js';
import belegungsplan from './zahlen/belegungsplan.js';
import hafensignal from './zahlen/hafensignal.js';
import start from './zahlen/start.js';
import anfang from './zahlen/anfang.js';
import stegprojekte from './zahlen/stegprojekte.js';
import bauwerke from './zahlen/bauwerke.js';
import doppelbox from './zahlen/doppelbox.js';
import bojenfeld from './zahlen/bojenfeld.js';
import leinen from './zahlen/leinen.js';
import nachruesten from './zahlen/nachruesten.js';
import verschoenern from './zahlen/verschoenern.js';
import kreativ from './zahlen/kreativ.js';
import baggern from './zahlen/baggern.js';
import hafenbuero from './zahlen/hafenbuero.js';
import funkAnmeldung from './zahlen/funkAnmeldung.js';
import preisstufe from './zahlen/preisstufe.js';
import flottillen from './zahlen/flottillen.js';
import havarie from './zahlen/havarie.js';
import spaetankoemmling from './zahlen/spaetankoemmling.js';
import services from './zahlen/services.js';
import ereignisse from './zahlen/ereignisse.js';
import winterarbeiten from './zahlen/winterarbeiten.js';
import seltenerBesuch from './zahlen/seltenerBesuch.js';
import jugendtraining from './zahlen/jugendtraining.js';
import fotoauftraege from './zahlen/fotoauftraege.js';
import naturecke from './zahlen/naturecke.js';
import nordsee from './zahlen/nordsee.js';
import endlos from './zahlen/endlos.js';
import hafenprojekte from './zahlen/hafenprojekte.js';

export const ECONOMY = {
  format: 1,

  // ---------------------------------------------------------------- Zeit
  zeit,
  warten,
  passgenau,
  umlegen,
  paeckchen,
  wind,
  tagestoern,
  fangfahrt,
  kurzhalt,
  geschichten,

  // ---------------------------------------------------------------- Gäste
  klassen,
  platzMix,
  wunschBonus,
  kassieren,
  passregel,
  wuensche,
  wunschAnzahl,
  angebotWunsch,
  platzarten,
  stromAnSteg,
  ruf,
  fischer,
  dauerlieger,
  stammgaeste,
  tagesziele,
  erfolge,
  besucher,
  hinUndHer,
  hellingPass,

  // ---------------------------------------------------------------- Ausbaustufen
  stufen,
  verbund,
  belegungsplan,
  hafensignal,

  // ---------------------------------------------------------------- Stegausbauten
  start,

  // ---------------------------------------------------------------- Stufe 0 "Ein Poller am Strand" (P98)
  anfang,
  stegprojekte,

  // ---------------------------------------------------------------- Versorgung
  bauwerke,

  // ---------------------------------------------------------------- Stege umbauen (P59)
  doppelbox,

  // ---------------------------------------------------------------- Bojenfeld (P36, F10)
  bojenfeld,

  // ---------------------------------------------------------------- Leinen annehmen (P48)
  leinen,

  // ---------------------------------------------------------------- Stege nachrüsten (P30)
  nachruesten,

  // ---------------------------------------------------------------- Hafen verschönern (P60, D8)
  verschoenern,

  // ---------------------------------------------------------------- Kreativmodus (P45, F24)
  kreativ,

  // ---------------------------------------------------------------- Baggern (P29)
  baggern,

  // ---------------------------------------------------------------- Hafenbüro und Kassieren
  hafenbuero,

  // ---------------------------------------------------------------- Anmeldung per Funk (P28)
  funkAnmeldung,

  // ---------------------------------------------------------------- Preisstufe (P35, docs/preisstufe.md)
  preisstufe,

  // ---------------------------------------------------------------- Flottillen (P32, docs/flottillen.md)
  flottillen,

  // ---------------------------------------------------------------- Havaristen (P37, docs/havarie.md)
  havarie,

  // ---------------------------------------------------------------- Spätankömmling (P53, docs/spaetankoemmling.md)
  spaetankoemmling,

  // ---------------------------------------------------------------- Services
  services,

  // ---------------------------------------------------------------- Ereignisse
  ereignisse,

  // ---------------------------------------------------------------- Winterarbeiten (P20)
  winterarbeiten,

  // ---------------------------------------------------------------- Seltene Besucher (P40, F16)
  seltenerBesuch,

  // ---------------------------------------------------------------- Jugendtraining (P39, F13)
  jugendtraining,

  // ---------------------------------------------------------------- Fotoaufträge und Postkarten (P43)
  fotoauftraege,

  // ---------------------------------------------------------------- Naturecke am Schilf (P52, F39)
  naturecke,

  // ---------------------------------------------------------------- Nordsee (P57)
  nordsee,

  // ---------------------------------------------------------------- Endlosspiel (P16, W2-25)
  endlos,

  // ---------------------------------------------------------------- Hafenprojekte nach dem Regionsabschluss (W2-25)
  hafenprojekte,
};

export default ECONOMY;

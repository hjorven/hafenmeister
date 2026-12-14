// Bruecke zwischen den Spielregeln (sim.js ueber bridge.js) und den 3D-Booten.
//
// Hoert auf die Ereignisse aus docs/spielregeln.md und laesst die Boote sichtbar fahren:
//   'boot-kommt'      { id, groesse, art, modell, palette, name, boje }  Boot kommt ueber den See und
//                     macht an der Warteboje fest (boje = Nummer ab 0)
//   'boot-zugewiesen' { id, platz }   Boot legt von der Boje ab und laeuft in die Box ein
//   'boot-faehrt'     { id, platz }   Boot legt ab (oder verlaesst die Boje) und faehrt weg
// Sendet 'boot:an-boje' { id, boje }, sobald ein Boot sichtbar an der Warteboje fest ist.
// Beim Start und nach dem Laden eines Spielstands baut es alle Boote aus game.sim.boote auf.
//
// Modelle kommen aus game.boatTypes.<s|m|l|xl|xxl>.buildBoat, die Bewegung aus render/boat-anim.js.
// Schnittstelle nach aussen: game.boatView = { boote, boot(id), bojen() } (unten) und game.fahrwasser
// (bootsansicht/fahrwasser-karte.js).
//
// Die Arbeit steckt in den Teilen unter render/bootsansicht/ (Uebersicht in docs/bootsansicht.md).
// Alle Teile teilen sich ein Objekt v (game, boats, stufe, windFrom und die Funktionen, die jeder Teil
// dort ablegt). Die Reihenfolge der Aufrufe unten ist die Reihenfolge, in der Ereignisse und Bild-Takte
// angemeldet werden: nicht umstellen, sonst laufen Handler fuer dasselbe Ereignis in anderer Folge.
import { befahrbar } from '../world/fahrwasser.js';
import { wartebojen } from './bootsansicht/wartebojen.js';
import { liegeplaetze } from './bootsansicht/liegeplaetze.js';
import { boote } from './bootsansicht/boote.js';
import { bootszeichen } from './bootsansicht/bootszeichen.js';
import { fahrwasserKarte } from './bootsansicht/fahrwasser-karte.js';
import { seewege } from './bootsansicht/seewege.js';
import { grosseSchiffe } from './bootsansicht/grosse-schiffe.js';
import { seezugaenge } from './bootsansicht/seezugaenge.js';
import { fahrten } from './bootsansicht/fahrten.js';
import { muenzenZeigen } from './bootsansicht/muenzen.js';
import { festmachen } from './bootsansicht/festmachen.js';
import { toerns } from './bootsansicht/toerns.js';
import { abgleichen } from './bootsansicht/abgleich.js';

export function init(game) {
  const boats = new Map();           // id -> { anim, info }
  const v = {
    game,
    boats,
    stufe: () => game.state?.stage ?? game.state?.stufe ?? 1,
    windFrom: () => ((game.boatAnim?.wind?.fromDeg ?? 250) * Math.PI) / 180,
  };

  wartebojen(v);         // Wartebojen zeichnen (Bild-Takt: Schaukeln)
  liegeplaetze(v);       // Boje, Anker, Box: Lage in Weltkoordinaten
  boote(v);              // Modelle bauen und entfernen (Bild-Takt: Abreisende aus dem Bild nehmen)
  bootszeichen(v);       // Ankerlicht, Bezahlt-Baendchen (Bild-Takte)
  fahrwasserKarte(v);    // Karte, Wegsuche fuer boat-anim, game.fahrwasser
  seewege(v);            // Wege hinaus auf See, Vorbeifahrer, Toernpunkte
  grosseSchiffe(v);      // Wege grosser Schiffe ueber das grobe Raster (P84)
  seezugaenge(v);        // Seezugaenge, Bahnen auf See, Ablegetakt
  fahrten(v);            // boot-kommt, boot-zugewiesen, boot-faehrt, boot:boje
  muenzenZeigen(v);      // Muenzen und Betraege beim Einstreichen
  festmachen(v);         // boat:moored, boat:clear, boat:im-revier
  toerns(v);             // Dauerlieger-Toerns und Regatta
  abgleichen(v);         // Spielstand abgleichen (ready, Laden, Stufe, Winter)

  game.boatView = {
    get boote() { return [...boats.values()].map((e) => ({ id: e.info.id, zustand: e.anim.state, anim: e.anim })); },
    boot: (id) => boats.get(id)?.anim ?? null,
    bojen: () => v.bojenPos(),
    // Liegeplatz in Weltkoordinaten wie beim Anlegen (Paeckchen, P27) und freies Wasser der Fahrwasser-Karte
    platzBerth: (id, info = null) => v.platzBerth(id, info),
    frei: (x, z, r, t = 0) => befahrbar(v.karteJetzt(), x, z, r, t),
    // Stege, Molen und Platzrechtecke der aktuellen Karte (Weltkoordinaten, world/fahrwasser.js)
    hindernisse: () => { v.karteJetzt(); return v.hindernisse(); },
    paeckchenFrei: v.paeckchenFrei,
  };
}

export default init;

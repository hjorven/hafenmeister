"""Macht 5, 2, Z und B in den Pixelify-Sans-Schnitten (web/fonts/) unterscheidbar (Welle 2, W2-23).

Pixelify zeichnet 5 wie S, 2 wie eine gerundete 8 und B wie 8 ("4.500 €" las sich "4.S00 €", "Steg B"
wie "Steg 8"; Welle-1-Bericht wirtschaft-balancing C1). Hier werden die vier Zeichen aus einem 5 x 7
Pixelraster neu gebaut, im Raster und in der Strichstärke des jeweiligen Schnitts (gemessen an der 8):

    5  oben flach und links eckig, offener Bauch (nicht mehr S-förmig)
    2  schräger Strich und gerade Grundlinie (nicht mehr 8-förmig)
    Z  oben flach statt S-Welle, damit es neben der neuen 2 ("Ziel", "Zeit") ein Z bleibt
    B  links eckig und durchgehender Stamm (die 8 bleibt rund)

Einmal ausführen, Ergebnis committen:

    python3 tools/schrift/ziffern.py

Braucht: pip install fonttools brotli skia-pathops. Ist schon ersetzt (Merkmal in der name-Tabelle,
Zeile 5), passiert nichts. Verträgt sich mit tools/schrift/euro.py (beide hängen ihr Merkmal an).
"""
import pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
import pathops

ORDNER = pathlib.Path(__file__).resolve().parents[2] / 'web' / 'fonts'
MERKMAL = 'Hafenmeister: Ziffern neu'

# Zeilen von oben nach unten, '#' = Pixel
ZEICHEN = {
    'five': [
        '#####',
        '#....',
        '####.',
        '....#',
        '....#',
        '#...#',
        '.###.',
    ],
    'two': [
        '.###.',
        '#...#',
        '....#',
        '...#.',
        '..#..',
        '.#...',
        '#####',
    ],
    'Z': [
        '#####',
        '....#',
        '...#.',
        '..#..',
        '.#...',
        '#....',
        '#####',
    ],
    'B': [
        '####.',
        '#...#',
        '#...#',
        '####.',
        '#...#',
        '#...#',
        '####.',
    ],
}


def raster(font):
    """Spalten- und Zeilenkanten plus Strichzugabe, gemessen an der 8 dieses Schnitts."""
    p = RecordingPen()
    font.getGlyphSet()['eight'].draw(p)
    konturen = []
    for op, a in p.value:
        if op == 'moveTo':
            konturen.append([a[0]])
        elif op == 'lineTo':
            konturen[-1].append(a[0])
    aussen, innen = konturen[0], konturen[1]
    xs = sorted({x for x, _ in aussen})
    ys = sorted({y for _, y in aussen})
    L, R, B, T = xs[0], xs[-1], ys[0], ys[-1]
    cx = xs[1] - L                         # ein Pixel breit (abgeschnittene Ecke)
    cy = ys[1] - B                         # ein Pixel hoch
    sv = min(x for x, _ in innen) - L      # Strichstärke senkrecht
    sh = min(y for _, y in innen) - B      # Strichstärke waagerecht
    sp = [L, L + cx] + [L + cx + (R - L - 2 * cx) * i / 3 for i in (1, 2)] + [R - cx, R]
    ze = [B, B + cy] + [B + cy + (T - B - 2 * cy) * i / 5 for i in (1, 2, 3, 4)] + [T - cy, T]
    return sp, ze, max(0, sv - cx), max(0, sh - cy)


def bauen(font, karte):
    sp, ze, zx, zy = raster(font)
    zeilen = list(reversed(karte))          # Zeile 0 unten
    an = lambda c, r: 0 <= c < 5 and 0 <= r < 7 and zeilen[r][c] == '#'
    innen = lambda c, r: 0 < c < 4 and 0 < r < 6
    pfad = pathops.Path()
    for r in range(7):
        for c in range(5):
            if not an(c, r):
                continue
            x0, x1, y0, y1 = sp[c], sp[c + 1], ze[r], ze[r + 1]
            # Strich wie im Schnitt verdicken, nur zu leeren Innenfeldern hin (äußere Ecken bleiben ein Pixel)
            if not an(c + 1, r) and innen(c + 1, r): x1 += zx
            if not an(c - 1, r) and innen(c - 1, r): x0 -= zx
            if not an(c, r + 1) and innen(c, r + 1): y1 += zy
            if not an(c, r - 1) and innen(c, r - 1): y0 -= zy
            q = pathops.Path()
            q.moveTo(x0, y0); q.lineTo(x0, y1); q.lineTo(x1, y1); q.lineTo(x1, y0); q.close()
            pfad = pathops.op(pfad, q, pathops.PathOp.UNION)
    pen = TTGlyphPen(None)
    pfad.draw(pen)
    g = pen.glyph()
    return g


for datei in sorted(ORDNER.glob('pixelify-sans-latin-*-normal.woff2')):
    font = TTFont(datei)
    namen = font['name']
    if any(MERKMAL in str(r) for r in namen.names):
        print(datei.name, 'schon ersetzt')
        continue
    cmap = font.getBestCmap()
    for name, karte in ZEICHEN.items():
        g = bauen(font, karte)
        font['glyf'][name] = g
        g.recalcBounds(font['glyf'])
        font['hmtx'][name] = (font['hmtx'][name][0], g.xMin)
    alt = namen.getDebugName(5) or ''
    namen.setName(f'{alt}; {MERKMAL}' if alt else MERKMAL, 5, 3, 1, 0x409)
    font.flavor = 'woff2'
    font.save(datei)
    print(datei.name, 'ersetzt:', ', '.join(ZEICHEN))

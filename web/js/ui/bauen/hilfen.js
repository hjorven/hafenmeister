// Bauen-Menü (ui/bauen/): kleine gemeinsame Helfer der Teile.
export const U = 0.62;
export function el(tag, attrs = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'onclick') e.addEventListener('click', v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kinder.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

// Ränge der Gruppen in der Bauliste (game.bauen.anbieten(fn, { rang })). Der Kern hat steg, versorgung,
// angebot, buero und stufe; die anderen Zahlen sind die Plätze der Features von vor Welle 2.
// Ein neues Feature ohne rang kommt vor die Ausbaustufe (neu).
export const RANG = {
  steg: 100, nachruesten: 200, baggern: 300, umbauen: 400, bojenfeld: 500, verschoenern: 600,
  versorgung: 700, angebot: 800, buero: 900, naturecke: 950, neu: 990, stufe: 1000,
};

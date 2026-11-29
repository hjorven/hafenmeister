// Gerät und Wortwahl: Am Touch-Gerät heißt es "tippen", mit Maus "klicken".
// Gleiche Grenze wie die übrigen Module und das CSS: (pointer: coarse) ist ein Finger.
// Bewusst bei jedem Aufruf neu gefragt: ein Tablet mit angesteckter Maus wechselt.
export const istTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Text je nach Gerät: wort('Tippe', 'Klicke'). */
export const wort = (touch, maus) => (istTouch() ? touch : maus);

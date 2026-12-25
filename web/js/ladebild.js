// Ladebild beim Start (W2-36, Welle 1 leistung I5 und N4).
//
// Klassisches Skript ohne Importe, damit es sofort läuft, während die rund 320 Module noch laden.
// Zeigt das Vorschaubild des eigenen Hafens (aus dem Speicherplatz, save/plaetze.js) und einen Balken,
// an dem ein kleines Pixel-Segelboot entlangfährt. Der Fortschritt zählt die geladenen Startdateien:
// tools/startmodule.mjs schreibt beim Bau der Seite für jede ein <link rel="modulepreload">.
// Sind alle da, baut das Spiel den Hafen (Gelände, Stege, Boote); der Balken kriecht dann bis kurz vor
// das Ende. main.js setzt am Schluss die Klasse "done" auf #boot (wie bisher), dann blendet es aus.
(function ladebild() {
  'use strict';
  var boot = document.getElementById('boot');
  if (!boot || !boot.querySelector('.hm-lade')) return;
  var balken = boot.querySelector('.hm-lade-bahn');
  var text = boot.querySelector('.hm-lade-text');

  // Hafenbild und Name des aktiven Speicherplatzes (gleiche Schlüssel wie save/plaetze.js)
  try {
    var v = JSON.parse(localStorage.getItem('hafenmeister.plaetze') || 'null');
    var platz = v && v.plaetze && v.plaetze.filter(function (p) { return p && p.id === v.aktiv; })[0];
    var bild = platz && localStorage.getItem('hafenmeister.bild.' + platz.id);
    if (bild && bild.indexOf('data:image/') === 0) {
      var fig = boot.querySelector('.hm-lade-bild');
      fig.querySelector('img').src = bild;
      var info = platz.info || {};
      var teile = [platz.name || 'Dein Hafen'];
      if (info.stufe != null) teile.push('Stufe ' + info.stufe);
      if (info.tag != null) teile.push('Tag ' + info.tag);
      fig.querySelector('figcaption').textContent = teile.join(' · ');
      fig.hidden = false;
    }
  } catch (e) { /* privates Fenster oder kein Spielstand: ohne Bild */ }

  var links = document.querySelectorAll('link[rel="modulepreload"]');
  var erwartet = {};
  for (var i = 0; i < links.length; i++) erwartet[links[i].href] = true;
  var gesamt = links.length;
  var geladen = 0;
  var gezaehlt = {};
  var bauen = false;
  var anteil = 0;

  function zeige(a, satz) {
    anteil = Math.max(anteil, Math.min(1, a));
    balken.style.setProperty('--hm-lade', anteil.toFixed(3));
    balken.setAttribute('aria-valuenow', String(Math.round(anteil * 100)));
    if (satz && text.textContent !== satz) text.textContent = satz;
  }

  // Laden: 0 bis 85 %. Ohne Liste (Spiel direkt aus web/ ohne Bau) mit geschätzter Gesamtzahl.
  function zaehle(eintraege) {
    for (var k = 0; k < eintraege.length; k++) {
      var n = eintraege[k].name;
      if (gezaehlt[n]) continue;
      if (gesamt ? !erwartet[n] : !/\.js(\?|$)/.test(n)) continue;
      gezaehlt[n] = true;
      geladen++;
    }
    if (bauen) return;
    var g = gesamt || Math.max(320, geladen + 20);
    if (gesamt && geladen >= gesamt) { starteBauen(); return; }
    zeige(0.85 * geladen / g, 'Hafen lädt … ' + Math.round(85 * geladen / g) + ' %');
  }

  // Bauen: von 85 % langsam gegen 98 %, bis main.js fertig meldet
  var seit = 0;
  function starteBauen() {
    if (bauen) return;
    bauen = true;
    seit = Date.now();
    zeige(0.85, 'Hafen wird gebaut …');
    var takt = setInterval(function () {
      if (boot.classList.contains('done') || boot.classList.contains('error')) { clearInterval(takt); return; }
      var s = (Date.now() - seit) / 1000;
      zeige(0.85 + 0.13 * (1 - Math.exp(-s / 2)));
    }, 200);
  }

  try {
    performance.setResourceTimingBufferSize(2000);
    var obs = new PerformanceObserver(function (liste) { zaehle(liste.getEntries()); });
    obs.observe({ type: 'resource', buffered: true });
    new MutationObserver(function () {
      if (boot.classList.contains('done')) { zeige(1, 'Leinen los!'); obs.disconnect(); }
    }).observe(boot, { attributes: true, attributeFilter: ['class'] });
  } catch (e) {
    // Alter Browser ohne PerformanceObserver: Balken wandert nur mit der Zeit
    starteBauen();
  }
  // Module sind schon geladen (zweiter Besuch, Service Worker): sofort in den Bau-Abschnitt
  document.addEventListener('DOMContentLoaded', function () { if (gesamt && geladen >= gesamt) starteBauen(); });
  window.addEventListener('load', starteBauen);
})();

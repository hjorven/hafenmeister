// Immer nur ein großes Fenster: Gästebuch, Logbuch, Statistik, Bauen, Fotomodus und die
// Tastenhilfe schließen sich gegenseitig. Am PC öffnen Tasten (N, J, T, B, P, F1) jedes
// davon auch, wenn schon ein anderes offen ist; ohne diese Absprache lagen sie übereinander.
//
// const auf = einFenster(game, 'logbuch', schliessen);   // einmal beim Start
// auf();                                                  // in oeffnen(), bevor es sichtbar wird
//
// Ereignis: 'fenster:auf' { name }
export function einFenster(game, name, schliessen) {
  game.on('fenster:auf', (d) => { if (d?.name !== name) schliessen(); });
  return () => game.emit('fenster:auf', { name });
}

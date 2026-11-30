import { signal } from '@angular/core';

/** Anfragen an das echte Backend, die schon länger als ein paar Sekunden laufen (Server startet nach Ruhezeit neu). */
export const langsameAnfragen = signal(0);

const SCHWELLE_MS = 3000;

/** Beobachtet eine Anfrage; dauert sie länger als die Schwelle, zeigt die Oberfläche „Server wacht auf“. Liefert die Abmeldefunktion. */
export function anfrageBeobachten(): () => void {
  let gezaehlt = false;
  const t = setTimeout(() => {
    gezaehlt = true;
    langsameAnfragen.update(n => n + 1);
  }, SCHWELLE_MS);
  return () => {
    clearTimeout(t);
    if (gezaehlt) langsameAnfragen.update(n => Math.max(0, n - 1));
  };
}

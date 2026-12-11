/**
 * Fristen und Grenzen des Krankenkassenwahlrechts (§§ 173–175 SGB V, § 9 SGB V) und der Verlauf des kassenindividuellen
 * Zusatzbeitrags der VitaPlus. Einzige Stelle für diese Werte – wie Kassenwahlfristen.java im Backend.
 */

/** Bindung an die gewählte Kasse ab Beginn der Mitgliedschaft (§ 175 Abs. 4 S. 1) */
export const BINDUNG_MONATE = 12;

/** Ein Zusatzbeitragssatz ab einem Stichtag; ab der Bekanntgabe kann das Sonderkündigungsrecht ausgeübt werden */
export interface Zusatzbeitrag {
  ab: string;
  satz: number;
  bekanntgabe: string | null;
}

/** Verlauf des Zusatzbeitrags der VitaPlus (fiktiv) */
export const ZUSATZBEITRAEGE: Zusatzbeitrag[] = [
  { ab: '2022-01-01', satz: 1.3, bekanntgabe: '2021-11-15' },
  { ab: '2023-01-01', satz: 1.6, bekanntgabe: '2022-11-15' },
  { ab: '2024-01-01', satz: 1.7, bekanntgabe: '2023-11-15' },
  { ab: '2025-01-01', satz: 2.29, bekanntgabe: '2024-11-15' },
  { ab: '2026-01-01', satz: 2.49, bekanntgabe: '2025-11-14' },
];

/** Verlauf mit zusätzlichen Änderungen (z. B. einer Erhöhung im Testbestand), nach Stichtag sortiert; spätere Angabe gewinnt */
export function verlauf(zusaetzlich: Zusatzbeitrag[] = []): Zusatzbeitrag[] {
  const alle = ZUSATZBEITRAEGE.filter(x => !zusaetzlich.some(z => z.ab === x.ab));
  for (const z of zusaetzlich) {
    const i = alle.findIndex(x => x.ab === z.ab);
    if (i >= 0) alle.splice(i, 1);
    alle.push(z);
  }
  return alle.sort((a, b) => (a.ab < b.ab ? -1 : a.ab > b.ab ? 1 : 0));
}

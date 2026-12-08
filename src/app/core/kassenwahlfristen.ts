/**
 * Fristen und Grenzen des Krankenkassenwahlrechts (§§ 173–175 SGB V, § 9 SGB V) und der Verlauf des kassenindividuellen
 * Zusatzbeitrags der VitaPlus. Einzige Stelle für diese Werte – wie Kassenwahlfristen.java im Backend.
 */

/** Bindung an die gewählte Kasse ab Beginn der Mitgliedschaft (§ 175 Abs. 4 S. 1) */
export const BINDUNG_MONATE = 12;
/** Kündigung zum Ablauf des übernächsten Kalendermonats nach dem Monat der Erklärung (§ 175 Abs. 4 S. 3) */
export const KUENDIGUNG_MONATE = 2;
/** Bestätigung der bisherigen Kasse bzw. Kündigungsbestätigung spätestens nach zwei Wochen (§ 175 Abs. 2 S. 2, Abs. 4 S. 5) */
export const RUECKMELDUNG_TAGE = 14;
/** Wahl bei Eintritt der Versicherungspflicht spätestens zwei Wochen danach (§ 175 Abs. 3 S. 2) */
export const WAHL_PFLICHT_TAGE = 14;
/** Beitritt zur freiwilligen Versicherung binnen drei Monaten (§ 9 Abs. 2) */
export const BEITRITT_MONATE = 3;
/** Vorversicherungszeit: zwölf Monate unmittelbar vorher oder 24 Monate in den letzten fünf Jahren (§ 9 Abs. 1 S. 1 Nr. 1) */
export const VORVERSICHERUNG_UNMITTELBAR_MONATE = 12;
export const VORVERSICHERUNG_FUENF_JAHRE_MONATE = 24;
/** Wahlrecht ab Vollendung des 15. Lebensjahres (§ 175 Abs. 1 S. 3) */
export const WAHLRECHT_AB_JAHRE = 15;
/** Bisher privat Versicherte ab 55 bleiben versicherungsfrei (§ 6 Abs. 3a, vereinfacht) */
export const PRIVAT_ALTERSGRENZE = 55;
/** Versicherungspflicht als Student bis zum 30. Lebensjahr (§ 5 Abs. 1 Nr. 9, vereinfacht) */
export const STUDENT_ALTERSGRENZE = 30;
/** Wunschbeginn online höchstens so weit im Voraus */
export const VORAUS_MONATE = 6;
/** Auf ein abgelaufenes Sonderkündigungsrecht wird so lange danach noch hingewiesen */
export const SONDER_HINWEIS_MONATE = 3;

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

/** Satz am Stichtag; vor dem ersten Eintrag 0 */
export function zusatzbeitragAm(v: Zusatzbeitrag[], stichtag: string): number {
  let satz = 0;
  for (const z of v) if (z.ab <= stichtag) satz = z.satz;
  return satz;
}

/** Satz der VitaPlus im Kalenderjahr (zum 1. Januar) */
export function zusatzbeitragImJahr(jahr: number): number {
  return zusatzbeitragAm(ZUSATZBEITRAEGE, `${jahr}-01-01`);
}

/**
 * Jährlich festgelegte Grenzwerte der Sozialversicherung. Maßgeblich ist immer das Kalenderjahr des Stichtags
 * (z. B. Beginn der Familienversicherung), nicht das heutige Datum.
 */
export interface Jahreswerte {
  jahr: number;
  /** Grenze für das regelmäßige monatliche Gesamteinkommen (ein Siebtel der monatlichen Bezugsgröße) */
  gesamteinkommen: number;
  /** Geringfügigkeitsgrenze im Monat */
  minijob: number;
  /** allgemeine Jahresarbeitsentgeltgrenze (Versicherungspflichtgrenze) */
  jahresarbeitsentgeltgrenze: number;
  jahresarbeitsentgeltgrenzeMonat: number;
  /** false, solange die Werte noch nicht amtlich bekannt gemacht sind */
  endgueltig: boolean;
}

function jahr(jahr: number, gesamteinkommen: number, minijob: number, jahresarbeitsentgeltgrenze: number, endgueltig: boolean): Jahreswerte {
  return { jahr, gesamteinkommen, minijob, jahresarbeitsentgeltgrenze, jahresarbeitsentgeltgrenzeMonat: Math.round(jahresarbeitsentgeltgrenze / 12 * 100) / 100, endgueltig };
}

export const GRENZWERTE: Jahreswerte[] = [
  jahr(2025, 535, 556, 73_800, true),
  jahr(2026, 565, 603, 77_400, true),
  jahr(2027, 590, 633, 84_150, false),
];

/** Werte für das Jahr des Stichtags; vor bzw. nach der Tabelle gelten die Werte des ersten bzw. letzten Jahres. */
export function grenzwerte(stichtag: Date | string): Jahreswerte {
  const j = typeof stichtag === 'string' ? Number(stichtag.slice(0, 4)) : stichtag.getFullYear();
  let gefunden = GRENZWERTE[0];
  for (const w of GRENZWERTE) if (w.jahr <= j) gefunden = w;
  return gefunden;
}

/** true, wenn für das Jahr des Stichtags noch keine Werte vorliegen und die des letzten bekannten Jahres gelten. */
export function fortgeschrieben(stichtag: Date | string): boolean {
  const j = typeof stichtag === 'string' ? Number(stichtag.slice(0, 4)) : stichtag.getFullYear();
  return j > GRENZWERTE[GRENZWERTE.length - 1].jahr;
}

/** Betrag wie „565 €“ bzw. „7.012,50 €“ */
export function euroGrenze(n: number): string {
  return n.toLocaleString('de-DE', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }) + ' €';
}

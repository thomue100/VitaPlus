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
  /** Beitragsbemessungsgrenze der Krankenversicherung im Jahr (§ 223 Abs. 3 SGB V) */
  beitragsbemessungsgrenze: number;
  /** Kinderkrankengeld (§ 45 Abs. 2 bzw. 2a SGB V): Arbeitstage je Kind und insgesamt je Elternteil, Höchstbetrag je Tag */
  kinderkrankengeld: Kinderkrankengeld;
  /** false, solange die Werte noch nicht amtlich bekannt gemacht sind */
  endgueltig: boolean;
}

export interface Kinderkrankengeld {
  tageJeKind: number;
  tageJeKindAlleinerziehend: number;
  tageGesamt: number;
  tageGesamtAlleinerziehend: number;
  /** 70 % der Beitragsbemessungsgrenze, umgerechnet auf den Kalendertag (÷ 360) */
  hoechstbetragTag: number;
}

/**
 * Befristete Sonderregel § 45 Abs. 2a SGB V (2024 und 2025 nach dem Pflegestudiumstärkungsgesetz, 2026 in der geltenden Fassung).
 * Eine Verlängerung über 2026 hinaus ist nicht beschlossen (Stand 16.12.2026). Ab 2027 gilt wieder die dauerhafte Regel § 45 Abs. 2.
 */
const KINDERKRANKENGELD_ABS_2A_BEFRISTET = [15, 30, 35, 70] as const;
const KINDERKRANKENGELD_ABS_2 = [10, 20, 25, 50] as const;

function jahr(jahr: number, gesamteinkommen: number, minijob: number, jahresarbeitsentgeltgrenze: number, beitragsbemessungsgrenze: number,
  kkg: readonly [number, number, number, number], endgueltig: boolean): Jahreswerte {
  return {
    jahr, gesamteinkommen, minijob, jahresarbeitsentgeltgrenze, jahresarbeitsentgeltgrenzeMonat: Math.round(jahresarbeitsentgeltgrenze / 12 * 100) / 100,
    beitragsbemessungsgrenze,
    kinderkrankengeld: { tageJeKind: kkg[0], tageJeKindAlleinerziehend: kkg[1], tageGesamt: kkg[2], tageGesamtAlleinerziehend: kkg[3], hoechstbetragTag: Math.round(beitragsbemessungsgrenze * KINDERKRANKENGELD_HOECHST_PROZENT_BBG / 360) / 100 },
    endgueltig,
  };
}

/** Quellen: Sozialversicherungs-Rechengrößenverordnungen 2025–2027, § 8 Abs. 1a SGB IV, § 45 SGB V – gleichlautend mit dem Backend (GET /api/grenzwerte). */
/** Kinderkrankengeld (§ 45 SGB V) wie Fachwerte im Backend: Altersgrenze des Kindes, Höchstbetrag je Tag in Prozent der Beitragsbemessungsgrenze */
export const KINDERKRANKENGELD_ALTERSGRENZE = 12;
export const KINDERKRANKENGELD_HOECHST_PROZENT_BBG = 70;

export const GRENZWERTE: Jahreswerte[] = [
  jahr(2025, 535, 556, 73_800, 66_150, KINDERKRANKENGELD_ABS_2A_BEFRISTET, true),
  jahr(2026, 565, 603, 77_400, 69_750, KINDERKRANKENGELD_ABS_2A_BEFRISTET, true),
  jahr(2027, 590, 633, 84_150, 76_500, KINDERKRANKENGELD_ABS_2, false),
];

/** Werte für das Jahr des Stichtags; vor bzw. nach der Tabelle gelten die Werte des ersten bzw. letzten Jahres. */
export function grenzwerte(stichtag: Date | string): Jahreswerte {
  const j = typeof stichtag === 'string' ? Number(stichtag.slice(0, 4)) : stichtag.getFullYear();
  let gefunden = GRENZWERTE[0];
  for (const w of GRENZWERTE) if (w.jahr <= j) gefunden = w;
  return gefunden;
}

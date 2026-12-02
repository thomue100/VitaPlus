/**
 * Arbeitstage und gesetzliche Feiertage je Bundesland – wie Kalender.java im Backend. Bundesland aus den Stammdaten,
 * sonst aus der Postleitzahl (Leitregion; an Landesgrenzen vereinfacht). Ohne Bundesland nur bundesweite Feiertage.
 */

export const OHNE_LAND = 'DE';

const LEITREGION: Record<string, string> = {};
for (const [land, ...regionen] of [['SN', '01', '02', '04', '08', '09'], ['BB', '03', '14', '15', '16'], ['ST', '06', '38', '39'], ['TH', '07', '98', '99'],
  ['BE', '10', '12', '13'], ['MV', '17', '18', '19'], ['HH', '20', '22'], ['SH', '23', '24', '25'], ['NI', '21', '26', '27', '29', '30', '31', '37', '49'], ['HB', '28'],
  ['NW', '32', '33', '40', '41', '42', '44', '45', '46', '47', '48', '50', '51', '52', '53', '57', '58', '59'], ['HE', '34', '35', '36', '60', '61', '63', '64', '65'],
  ['RP', '54', '55', '56', '67'], ['SL', '66'], ['BW', '68', '69', '70', '71', '72', '73', '74', '75', '76', '77', '78', '79', '88', '89'],
  ['BY', '80', '81', '82', '83', '84', '85', '86', '87', '90', '91', '92', '93', '94', '95', '96', '97']]) {
  for (const r of regionen) LEITREGION[r] = land;
}

const LAENDER: Record<string, string> = { BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland', SN: 'Sachsen', ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein', TH: 'Thüringen' };

export function landAusPlz(plz?: string | null): string | null {
  if (!plz || !/^\d{5}$/.test(plz)) return null;
  const n = Number(plz);
  if (n >= 10115 && n <= 14199) return 'BE';
  if ((n >= 20095 && n <= 21149) || (n >= 22041 && n <= 22769)) return 'HH';
  if ((n >= 27568 && n <= 27580) || (n >= 28195 && n <= 28779)) return 'HB';
  if (n >= 28780 && n <= 28879) return 'NI';
  if ((n >= 63739 && n <= 63939) || (n >= 89231 && n <= 89299)) return 'BY';
  return LEITREGION[plz.slice(0, 2)] ?? null;
}

function kuerzel(land?: string | null): string | null {
  if (!land) return null;
  const l = land.trim();
  if (LAENDER[l.toUpperCase()]) return l.toUpperCase();
  return Object.entries(LAENDER).find(([, name]) => name.toLowerCase() === l.toLowerCase())?.[0] ?? null;
}

/** Bundesland einer Person aus Stammdaten oder Postleitzahl */
export function bundesland(b?: { adresse?: { plz?: string; bundesland?: string }; bundesland?: string } | null): string {
  return kuerzel(b?.adresse?.bundesland) ?? kuerzel(b?.bundesland) ?? landAusPlz(b?.adresse?.plz) ?? OHNE_LAND;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const datum = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));

function osterSonntag(jahr: number): Date {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(jahr, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}

const IN = (l: string, ...laender: string[]) => laender.includes(l);

/** Name des gesetzlichen Feiertags im Bundesland, sonst null */
export function feiertag(tag: string, land = OHNE_LAND): string | null {
  const d = datum(tag);
  const o = Math.round((d.getTime() - osterSonntag(d.getFullYear()).getTime()) / 86_400_000);
  const m = d.getMonth() + 1, t = d.getDate();
  if (m === 1 && t === 1) return 'Neujahr';
  if (m === 1 && t === 6 && IN(land, 'BW', 'BY', 'ST')) return 'Heilige Drei Könige';
  if (m === 3 && t === 8 && IN(land, 'BE', 'MV')) return 'Internationaler Frauentag';
  if (o === -2) return 'Karfreitag';
  if (o === 1) return 'Ostermontag';
  if (m === 5 && t === 1) return 'Tag der Arbeit';
  if (o === 39) return 'Christi Himmelfahrt';
  if (o === 50) return 'Pfingstmontag';
  if (o === 60 && IN(land, 'BW', 'BY', 'HE', 'NW', 'RP', 'SL')) return 'Fronleichnam';
  if (m === 8 && t === 15 && IN(land, 'SL', 'BY')) return 'Mariä Himmelfahrt';
  if (m === 9 && t === 20 && IN(land, 'TH')) return 'Weltkindertag';
  if (m === 10 && t === 3) return 'Tag der Deutschen Einheit';
  if (m === 10 && t === 31 && IN(land, 'BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH')) return 'Reformationstag';
  if (m === 11 && t === 1 && IN(land, 'BW', 'BY', 'NW', 'RP', 'SL')) return 'Allerheiligen';
  if (land === 'SN' && m === 11) {
    const bb = new Date(d.getFullYear(), 10, 22);
    while (bb.getDay() !== 3) bb.setDate(bb.getDate() - 1);
    if (bb.getDate() === t) return 'Buß- und Bettag';
  }
  if (m === 12 && t === 25) return '1. Weihnachtstag';
  if (m === 12 && t === 26) return '2. Weihnachtstag';
  return null;
}

export function istArbeitstag(tag: string, land = OHNE_LAND): boolean {
  const w = datum(tag).getDay();
  return w >= 1 && w <= 5 && !feiertag(tag, land);
}

/** Der Tag selbst, wenn Arbeitstag, sonst der nächste */
export function naechsterArbeitstag(tag: string, land = OHNE_LAND): string {
  const d = datum(tag);
  while (!istArbeitstag(iso(d), land)) d.setDate(d.getDate() + 1);
  return iso(d);
}

/** Werktag: Montag bis Samstag ohne Feiertag (Postzustellung) */
export function istWerktag(tag: string, land = OHNE_LAND): boolean {
  const w = datum(tag).getDay();
  return w >= 1 && w <= 6 && !feiertag(tag, land);
}

/** Postlaufzeit eines Briefs in Werktagen (wie im Backend) */
export const POSTLAUFZEIT_WERKTAGE = 2;

/** n Werktage nach dem Tag (Zustelltag eines Briefs) */
export function plusWerktage(tag: string, n: number, land = OHNE_LAND): string {
  const d = datum(tag);
  let rest = n;
  while (rest > 0) {
    d.setDate(d.getDate() + 1);
    if (istWerktag(iso(d), land)) rest--;
  }
  return iso(d);
}

/** Fristende nach § 26 Abs. 3 SGB X: Samstag, Sonntag oder Feiertag → nächster Arbeitstag */
export const fristende = naechsterArbeitstag;

/** Demo-Zeit: Versatz in Tagen gegenüber dem echten Datum (Simulation aus dem Datenbestand, echtes Backend aus /api/demo/status) */
let zeitVersatzTage = 0;

export function zeitVersatzSetzen(tage: number | undefined) {
  zeitVersatzTage = Number(tage) || 0;
}

export function zeitVersatz(): number {
  return zeitVersatzTage;
}

/** Jetzt in der Demo-Zeit */
function jetztDemo(): Date {
  const d = new Date();
  if (zeitVersatzTage) d.setDate(d.getDate() + zeitVersatzTage);
  return d;
}

/** Heutiges Datum (Demo-Zeit) nach Berliner Kalender, als Date um 0 Uhr – wie im Java-Backend, unabhängig von der Zeitzone des Browsers */
export function heute(): Date {
  const [y, m, d] = jetztIso().substring(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function heuteIso(): string {
  return toIso(heute());
}

/** Jetzt (Demo-Zeit) als Berliner Ortszeit ohne Zone, z. B. „2026-12-07T16:20:00“ – dieselbe Form wie zeit.jetztIso() im Java-Backend */
export function jetztIso(): string {
  return ortszeit(jetztDemo().toISOString()).substring(0, 19);
}

export function toIso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.substring(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addTage(d: Date, tage: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + tage);
  return r;
}

export function addMonate(d: Date, monate: number): Date {
  const r = new Date(d);
  r.setMonth(r.getMonth() + monate);
  return r;
}

export function tageZwischen(von: string | Date, bis: string | Date): number {
  const a = typeof von === 'string' ? parseIso(von) : von;
  const b = typeof bis === 'string' ? parseIso(bis) : bis;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function alterAm(geburtsdatum: string, stichtag: Date = heute()): number {
  const g = parseIso(geburtsdatum);
  let alter = stichtag.getFullYear() - g.getFullYear();
  const m = stichtag.getMonth() - g.getMonth();
  if (m < 0 || (m === 0 && stichtag.getDate() < g.getDate())) alter--;
  return alter;
}

export function istWochenende(d: Date): boolean {
  return d.getDay() === 0 || d.getDay() === 6;
}

/** Bundeseinheitliche Feiertage (ohne bewegliche regionale) */
export function istFeiertag(d: Date): boolean {
  const md = `${d.getMonth() + 1}-${d.getDate()}`;
  if (['1-1', '5-1', '10-3', '12-25', '12-26'].includes(md)) return true;
  const ostern = osterSonntag(d.getFullYear());
  const diff = tageZwischen(ostern, d);
  return [-2, 1, 39, 50].includes(diff);
}

function osterSonntag(jahr: number): Date {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31);
  const tag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(jahr, monat - 1, tag);
}

/** Zeitzone der Anzeige: Die VitaPlus ist eine deutsche Kasse, fachliche Zeiten kommen als Berliner Ortszeit. */
const ANZEIGE_ZONE = 'Europe/Berlin';
const MIT_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/;
let berlinFormat: Intl.DateTimeFormat | undefined;

/**
 * Einheitliche Grundlage aller Datums- und Zeitanzeigen. Die Schnittstelle liefert zwei Formen:
 * fachliche Zeitpunkte als Berliner Ortszeit ohne Zone („2026-12-07T16:20:00“) und technische als UTC mit Zone
 * („2026-12-07T15:20:00.000Z“: Sitzungen, Uploads, Monitoring). Zeitpunkte mit Zone werden in Berliner Ortszeit
 * umgerechnet (inkl. Sommerzeit), alle anderen bleiben unverändert. Ergebnis: „JJJJ-MM-TTTHH:mm:ss“ bzw. die Eingabe.
 */
export function ortszeit(iso: string): string {
  if (iso.length < 16 || !MIT_ZONE.test(iso)) return iso;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  berlinFormat ??= new Intl.DateTimeFormat('de-DE', { timeZone: ANZEIGE_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const t: Record<string, string> = {};
  for (const p of berlinFormat.formatToParts(d)) t[p.type] = p.value;
  return `${t['year']}-${t['month']}-${t['day']}T${t['hour']}:${t['minute']}:${t['second']}`;
}

export function formatDatum(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = ortszeit(iso).substring(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

/** „07.12.2026, 16:20 Uhr“ (Berliner Ortszeit); ohne Uhrzeit in der Eingabe nur das Datum */
export function formatDatumZeit(iso?: string): string {
  if (!iso) return '';
  const o = ortszeit(iso);
  return o.length < 16 ? formatDatum(o) : `${formatDatum(o)}, ${o.substring(11, 16)} Uhr`;
}

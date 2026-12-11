import { ZUSATZBEITRAEGE } from './kassenwahlfristen';
import { Tarif, VorgangTyp } from './models';

/** Rechengrößen der VitaPlus (fiktiv). */
export const BEITRAG = {
  allgemeinerSatz: 14.6,
  ermaessigterSatz: 14.0,
  zusatzbeitrag: ZUSATZBEITRAEGE[ZUSATZBEITRAEGE.length - 1].satz,
  pflegeSatz: 3.6,
  pflegeKinderlosZuschlag: 0.6,
  pflegeAbschlagProKind: 0.25,
  pflegeAbschlagMaxKinder: 5,
  bemessungsgrenzeMonat: 5812.5,
  mindestbemessungSelbststaendig: 1318.33,
  studentBeitragKv: 92.25,
  studentBeitragPv: 33.9,
};

export const TARIFE: Record<Tarif, { name: string; monatsZuschlag: number; beschreibung: string }> = {
  BASIS: { name: 'VitaPlus Basis', monatsZuschlag: 0, beschreibung: 'Gesetzliche Leistungen und digitale Services' },
  KOMFORT: { name: 'VitaPlus Komfort', monatsZuschlag: 0, beschreibung: 'Zusätzlich Osteopathie, Zahnreinigung und Naturheilverfahren' },
  PREMIUM: { name: 'VitaPlus Premium', monatsZuschlag: 0, beschreibung: 'Maximale Zusatzleistungen inkl. Sehhilfen und erweiterter Vorsorge' },
};

export interface ErstattungsRegel {
  code: string;
  bezeichnung: string;
  /** Erstattungsquote in Prozent je Tarif; 0 = keine Leistung im Tarif */
  quote: Record<Tarif, number>;
  /** Jahreshöchstbetrag je Tarif in Euro */
  jahresMax: Record<Tarif, number>;
  maxAnzahlProJahr?: number;
  hinweis?: string;
  mindestalter?: number;
}

export const ERSTATTUNGEN: ErstattungsRegel[] = [
  {
    code: 'PZR',
    bezeichnung: 'Professionelle Zahnreinigung',
    quote: { BASIS: 50, KOMFORT: 80, PREMIUM: 100 },
    jahresMax: { BASIS: 40, KOMFORT: 80, PREMIUM: 120 },
    maxAnzahlProJahr: 2,
  },
  {
    code: 'OSTEO',
    bezeichnung: 'Osteopathie',
    quote: { BASIS: 0, KOMFORT: 80, PREMIUM: 90 },
    jahresMax: { BASIS: 0, KOMFORT: 240, PREMIUM: 360 },
    maxAnzahlProJahr: 6,
    hinweis: 'Ärztliche Verordnung erforderlich.',
  },
  {
    code: 'REISEIMPF',
    bezeichnung: 'Reiseschutzimpfung',
    quote: { BASIS: 100, KOMFORT: 100, PREMIUM: 100 },
    jahresMax: { BASIS: 150, KOMFORT: 250, PREMIUM: 400 },
  },
  {
    code: 'NATUR',
    bezeichnung: 'Naturheilverfahren / Homöopathie',
    quote: { BASIS: 0, KOMFORT: 50, PREMIUM: 80 },
    jahresMax: { BASIS: 0, KOMFORT: 200, PREMIUM: 300 },
  },
  {
    code: 'SEHHILFE',
    bezeichnung: 'Brille / Kontaktlinsen',
    quote: { BASIS: 0, KOMFORT: 0, PREMIUM: 100 },
    jahresMax: { BASIS: 0, KOMFORT: 0, PREMIUM: 150 },
    maxAnzahlProJahr: 1,
    mindestalter: 18,
  },
  {
    code: 'SPORTMED',
    bezeichnung: 'Sportmedizinische Untersuchung',
    quote: { BASIS: 0, KOMFORT: 80, PREMIUM: 100 },
    jahresMax: { BASIS: 0, KOMFORT: 100, PREMIUM: 150 },
    maxAnzahlProJahr: 1,
  },
  {
    code: 'KURS',
    bezeichnung: 'Zertifizierter Gesundheitskurs',
    quote: { BASIS: 80, KOMFORT: 80, PREMIUM: 100 },
    jahresMax: { BASIS: 150, KOMFORT: 150, PREMIUM: 200 },
    maxAnzahlProJahr: 2,
    hinweis: 'Bitte reichen Sie die Teilnahmebescheinigung (mind. 80 % Anwesenheit) mit ein.',
  },
  {
    code: 'ARZNEI',
    bezeichnung: 'Rezeptfreie Arzneimittel (Privatrezept)',
    quote: { BASIS: 0, KOMFORT: 50, PREMIUM: 80 },
    jahresMax: { BASIS: 0, KOMFORT: 100, PREMIUM: 150 },
    hinweis: 'Nur apothekenpflichtige Arzneimittel auf ärztlichem Privatrezept (grünes Rezept).',
  },
];

/** Beträge bis zu dieser Höhe werden automatisch genehmigt. */
export const AUTO_GENEHMIGUNG_BIS = 50;
/** Rechnungen dürfen höchstens so viele Monate alt sein. */
export const RECHNUNG_MAX_ALTER_MONATE = 12;

export const BONUS = {
  euroProPunkt: 0.1,
  mindestpunkteAuszahlung: 500,
  maxPunkteProJahr: 2500,
  gesundheitsbudgetAufschlagProzent: 20,
};

export const FILIALEN = [
  'Berlin-Mitte, Friedrichstraße 112',
  'Hamburg-Altona, Große Bergstraße 45',
  'München-Schwabing, Leopoldstraße 78',
  'Köln-Innenstadt, Hohe Straße 21',
  'Frankfurt, Zeil 90',
  'Leipzig, Petersstraße 15',
];

export const BERATUNGSTHEMEN = [
  'Mitgliedschaft & Versicherungsschutz',
  'Beiträge & Zahlungen',
  'Familienversicherung',
  'Krankengeld',
  'Zahnersatz',
  'Pflege',
  'Bonusprogramm',
  'Auslandsaufenthalt',
  'Sonstiges',
];

export const VORGANG_TYP_TEXT: Record<VorgangTyp, string> = {
  KOSTENERSTATTUNG: 'Kostenerstattung',
  ARBEITSUNFAEHIGKEIT: 'Arbeitsunfähigkeit',
  FAMILIENVERSICHERUNG: 'Familienversicherung',
  ERSATZKARTE: 'Ersatzkarte',
  BONUS_AUSZAHLUNG: 'Bonusauszahlung',
  NAMENSAENDERUNG: 'Namensänderung',
  HAUSHALTSHILFE: 'Haushaltshilfe',
  ZAHNERSATZ: 'Zahnersatz',
  MUTTERSCHAFTSGELD: 'Mutterschaftsgeld',
  KINDERKRANKENGELD: 'Kinderkrankengeld',
  KRANKENGELD: 'Krankengeld',
  EINKOMMENSNACHWEIS: 'Einkommensnachweis',
  HILFSMITTEL: 'Hilfsmittel',
};

export const STATUS_TEXT: Record<string, string> = {
  ENTWURF: 'Entwurf',
  EINGEREICHT: 'Eingereicht',
  IN_BEARBEITUNG: 'In Bearbeitung',
  RUECKFRAGE: 'Rückfrage',
  GENEHMIGT: 'Genehmigt',
  TEILWEISE_GENEHMIGT: 'Teilweise genehmigt',
  ABGELEHNT: 'Abgelehnt',
  AUSGEZAHLT: 'Ausgezahlt',
  VERSENDET: 'Versendet',
  STORNIERT: 'Storniert',
  BEANTRAGT: 'Beantragt',
  AKTIV: 'Aktiv',
  BEENDET: 'Beendet',
  GESPERRT: 'Gesperrt',
  IN_PRODUKTION: 'In Produktion',
  ABGELAUFEN: 'Abgelaufen',
  GEBUCHT: 'Gebucht',
  DURCHGEFUEHRT: 'Durchgeführt',
  ERFASST: 'Erfasst',
  BESTAETIGT: 'Bestätigt',
};

export const SESSION_TIMEOUT_MINUTEN = 15;
export const MAX_OFFENE_TERMINE = 3;
export const MAX_ANHANG_BYTES = 5 * 1024 * 1024;
export const ERLAUBTE_DATEITYPEN = ['application/pdf', 'image/jpeg', 'image/png'];

export const TEAMS = ['Leistungen', 'Mitgliedschaft & Beiträge', 'Pflegekasse', 'Kundenservice', 'Datenschutz'] as const;

export const ZUZAHLUNG = {
  belastungsgrenzeProzent: 2,
  belastungsgrenzeChronikerProzent: 1,
  freibetragErsterAngehoeriger: 7140,
  freibetragWeitereAngehoerige: 4760,
  freibetragKind: 9600,
  mindestbemessungJahr: 6741,
};

export const PFLEGE = {
  pflegegeld: [0, 0, 347, 599, 800, 990],
  sachleistung: [0, 0, 796, 1497, 1859, 2299],
  entlastungsbetragMonat: 131,
  entlastungsuebertragBis: '06-30',
  gemeinsamerJahresbetrag: 3539,
  kurzzeitpflegeMaxTage: 56,
  verhinderungspflegeMaxTage: 56,
  pflegehilfsmittelMonat: 42,
  wohnumfeldMax: 4180,
  pflegepersonMindestStunden: 10,
};

export const KRANKENGELD = {
  prozentBrutto: 70,
  maxProzentNetto: 90,
  hoechstbetragTag: 135.63,
  beginnNachTagen: 42,
  maxWochen: 78,
};

export const DIGA_LISTE = [
  { id: 'DIGA01', name: 'somnio', bereich: 'Schlafstörungen', dauerTage: 90, preis: 224.99 },
  { id: 'DIGA02', name: 'Vivira', bereich: 'Rückenschmerzen', dauerTage: 90, preis: 239.96 },
  { id: 'DIGA03', name: 'zanadio', bereich: 'Adipositas', dauerTage: 90, preis: 218.0 },
  { id: 'DIGA04', name: 'Kalmeda', bereich: 'Tinnitus', dauerTage: 90, preis: 203.97 },
  { id: 'DIGA05', name: 'HelloBetter Stress und Burnout', bereich: 'Psychische Gesundheit', dauerTage: 90, preis: 599.0 },
  { id: 'DIGA06', name: 'Mika', bereich: 'Krebserkrankungen', dauerTage: 90, preis: 419.0 },
  { id: 'DIGA07', name: 'Endo-App', bereich: 'Endometriose', dauerTage: 90, preis: 340.0 },
  { id: 'DIGA08', name: 'Kranus Edera', bereich: 'Erektile Dysfunktion', dauerTage: 90, preis: 552.0 },
];

export const DMP_PROGRAMME = [
  { code: 'DIABETES2', name: 'Diabetes mellitus Typ 2' },
  { code: 'DIABETES1', name: 'Diabetes mellitus Typ 1' },
  { code: 'KHK', name: 'Koronare Herzkrankheit' },
  { code: 'ASTHMA', name: 'Asthma bronchiale' },
  { code: 'COPD', name: 'COPD' },
  { code: 'BRUSTKREBS', name: 'Brustkrebs' },
  { code: 'RUECKEN', name: 'Chronischer Rückenschmerz' },
  { code: 'DEPRESSION', name: 'Depression' },
  { code: 'OSTEOPOROSE', name: 'Osteoporose' },
  { code: 'RHEUMA', name: 'Rheumatoide Arthritis' },
];

export const SERVICEZEITEN = {
  telefon: { wochentage: [1, 2, 3, 4, 5], von: '08:00', bis: '20:00', samstagVon: '09:00', samstagBis: '14:00' },
  chat: { wochentage: [1, 2, 3, 4, 5], von: '08:00', bis: '20:00' },
  rueckruf: { wochentage: [1, 2, 3, 4, 5], von: '08:00', bis: '20:00' },
};

type Servicezeit = { wochentage: number[]; von: string; bis: string; samstagVon?: string; samstagBis?: string };

/** „Mo–Fr 8–20 Uhr, Sa 9–14 Uhr“ aus einer Servicezeit (dieselben Werte, mit denen „jetzt erreichbar“ berechnet wird) */
export function servicezeitText(z: Servicezeit): string {
  const h = (t: string) => String(Number(t.substring(0, 2))) + (t.substring(3) === '00' ? '' : ':' + t.substring(3));
  const werktage = z.wochentage.join() === '1,2,3,4,5' ? 'Mo–Fr' : z.wochentage.map(t => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][t]).join(', ');
  const samstag = z.samstagVon && z.samstagBis ? `, Sa ${h(z.samstagVon)}–${h(z.samstagBis)} Uhr` : '';
  return `${werktage} ${h(z.von)}–${h(z.bis)} Uhr${samstag}`;
}

/**
 * Kontaktdaten der (fiktiven) VitaPlus – einzige Quelle für Footer, Kontaktseite (Simulation), Impressum und Hinweise.
 * Das Java-Backend liefert dieselben Werte über /api/kontakt (Quelle dort: betrieb/internal/Kontakt.java und Servicezeiten.java).
 * Abgleich beider Seiten: pruefskripte/kontaktabgleich.mjs
 */
export const KONTAKT = {
  telefon: '0800 123 456 0',
  telefonZeiten: servicezeitText(SERVICEZEITEN.telefon),
  chatZeiten: servicezeitText(SERVICEZEITEN.chat),
  medizinischeHotline: '0800 123 456 9',
  ausland: '+49 30 99887 0',
  email: 'service@vitaplus.de',
  datenschutzEmail: 'datenschutz@vitaplus.de',
  ombudsstelleEmail: 'ombudsstelle@vitaplus.de',
  anschrift: 'Friedrichstraße 112, 10117 Berlin',
};

/** Telefonnummer für tel:-Links (ohne Leerzeichen) */
export function telLink(nummer: string): string {
  return 'tel:' + nummer.replace(/[^\d+]/g, '');
}

export { BINDUNG_MONATE as BINDUNGSFRIST_MONATE } from './kassenwahlfristen';
export const PAPIERKORB_AUFBEWAHRUNG_TAGE = 30;
export const MAHNGEBUEHR = 5;

import { Beschaeftigung } from '../models';

export type FeldTyp =
  | 'text' | 'textarea' | 'zahl' | 'betrag' | 'datum' | 'uhrzeit' | 'auswahl' | 'radio' | 'checkbox' | 'mehrfach'
  | 'person' | 'kind' | 'datei' | 'telefon' | 'email' | 'iban' | 'info' | 'vorgang' | 'liste' | 'gruppe' | 'anzeige';

export interface Option {
  wert: string;
  text: string;
  /** Option nur anbieten, wenn die Bedingung auf den Kontextdaten ('_kontext.…') zutrifft */
  sichtbarWenn?: Bedingung;
}

/**
 * Vergleich eines Wertes. 'feld' ist ein Punktpfad relativ zur Ebene der Bedingung (Formular bzw. Listeneintrag),
 * z. B. 'einkommen.minijob', ein berechneter Wert ('_alter') oder Kontextdaten ('_kontext.partnerVorhanden').
 */
export interface Vergleich {
  feld: string;
  gleich?: any;
  ungleich?: any;
  in?: any[];
  nichtIn?: any[];
  gesetzt?: boolean;
  groesser?: number;
  kleiner?: number;
  mindestens?: number;
  hoechstens?: number;
}

/** Bedingung: Vergleich, UND ('alle'), ODER ('eine') oder NICHT ('nicht'), beliebig verschachtelt. */
export type Bedingung = Vergleich | { alle: Bedingung[] } | { eine: Bedingung[] } | { nicht: Bedingung };

/** Grenzwerte des Stichtagsjahres (core/grenzwerte.ts) */
export type GrenzwertArt = 'gesamteinkommen' | 'minijob' | 'jahresarbeitsentgeltgrenze' | 'jahresarbeitsentgeltgrenzeMonat';

/**
 * Berechneter Wert (Name beginnt mit '_'). Pfade sind relativ zur Ebene; '/feld' greift im Listeneintrag auf das
 * Formular zu, '_kontext.…' auf die Kontextdaten. Werte werden in Reihenfolge berechnet und nie übermittelt.
 */
export type Berechnung =
  | { name: string; art: 'alter'; geburtsdatum: string; stichtag?: string }
  | { name: string; art: 'summe'; teile: { feld: string; faktor?: number; abzug?: number }[] }
  | { name: string; art: 'grenzwert'; wert: GrenzwertArt; stichtag?: string }
  | { name: string; art: 'vergleich'; links: string; op: '>' | '>=' | '<' | '<=' | '=='; rechts: string | number }
  | { name: string; art: 'anzahl'; liste: string; bedingung?: Bedingung }
  | { name: string; art: 'kopie'; quelle: string }
  /** Feld 'feld' des Eintrags aus 'liste', dessen 'schluessel' dem Wert von 'wert' entspricht (z. B. Geburtsdatum des gewählten Kindes) */
  | { name: string; art: 'eintrag'; liste: string; schluessel: string; wert: string; feld: string };

export interface FeldDef {
  name: string;
  label: string;
  typ: FeldTyp;
  pflicht?: boolean;
  optionen?: Option[];
  min?: number;
  max?: number;
  minLaenge?: number;
  maxLaenge?: number;
  muster?: string;
  musterText?: string;
  nichtZukunft?: boolean;
  nichtVergangenheit?: boolean;
  maxTageZurueck?: number;
  maxTageVoraus?: number;
  sichtbarWenn?: Bedingung | Bedingung[];
  /** Pflichtfeld nur, wenn die Bedingung zutrifft (zusätzlich zur Sichtbarkeit) */
  pflichtWenn?: Bedingung;
  hilfe?: string;
  platzhalter?: string;
  maxDateien?: number;
  vorgangFilter?: { status?: string[]; typen?: string[]; nurWiderspruchsfaehig?: boolean };
  breit?: boolean;
  /** Auswahlwerte, die erst zur Laufzeit feststehen (z. B. mögliche Beginntermine) */
  optionenQuelle?: 'MONATSERSTE';
  /** Felder einer Liste (je Eintrag) bzw. einer Gruppe (verschachteltes Objekt) */
  unterfelder?: FeldDef[];
  /** Berechnete Werte je Listeneintrag */
  berechnet?: Berechnung[];
  /** typ 'anzeige': angezeigter berechneter Wert und seine Darstellung */
  quelle?: string;
  format?: 'betrag' | 'zahl' | 'datum';
  minEintraege?: number;
  maxEintraege?: number;
  eintragBezeichnung?: string;
}

export interface SchrittDef {
  titel: string;
  beschreibung?: string;
  /** Schritt nur anzeigen (und prüfen), wenn die Bedingung zutrifft */
  sichtbarWenn?: Bedingung;
  felder: FeldDef[];
}

export type FormularKategorie =
  | 'LEISTUNG' | 'PFLEGE' | 'MITGLIEDSCHAFT' | 'BEITRAG' | 'FAMILIE' | 'DIGITAL' | 'RECHT' | 'KONTAKT' | 'STAMMDATEN';

export interface FormularDef {
  code: string;
  titel: string;
  kurz: string;
  kategorie: FormularKategorie;
  zustaendig: string;
  bearbeitungTage: number;
  schritte: SchrittDef[];
  einwilligung?: string;
  entwurfErlaubt: boolean;
  nurFuer?: Beschaeftigung[];
  oeffentlich?: boolean;
  suchbegriffe: string[];
  lebenslagen: string[];
  hinweis?: string;
  /** Fragebögen mit Brief-PIN: Folge bei Nichtbeantwortung (Brief und Seite) */
  folgeHinweis?: string;
  automatischErledigt?: boolean;
  /** Berechnete Werte auf Formularebene */
  berechnet?: Berechnung[];
}

export const FORMULAR_KATEGORIEN: Record<FormularKategorie, string> = {
  LEISTUNG: 'Leistungen & Behandlungen',
  PFLEGE: 'Pflege',
  MITGLIEDSCHAFT: 'Mitgliedschaft & Versicherung',
  BEITRAG: 'Beiträge & Zahlungen',
  FAMILIE: 'Familie & Lebensereignisse',
  DIGITAL: 'Digitale Gesundheit',
  RECHT: 'Widerspruch & Datenschutz',
  KONTAKT: 'Kontakt & Service',
  STAMMDATEN: 'Persönliche Daten',
};

export const LEBENSLAGEN: { code: string; titel: string; beschreibung: string; symbol: string; ton: string }[] = [
  { code: 'KRANK', titel: 'Ich bin krank', beschreibung: 'Krankmeldung, Krankengeld, Behandlungen und Hilfsmittel', symbol: 'thermometer', ton: '#c2507a' },
  { code: 'FAMILIE', titel: 'Familie & Nachwuchs', beschreibung: 'Schwangerschaft, Geburt, Familienversicherung, Kinderkrankengeld', symbol: 'baby', ton: '#d9822b' },
  { code: 'JOB', titel: 'Beruf & Ausbildung', beschreibung: 'Jobwechsel, Ausbildung, Studium, Selbstständigkeit', symbol: 'briefcase-business', ton: '#1d6fb8' },
  { code: 'RENTE', titel: 'Rente', beschreibung: 'Renteneintritt und Krankenversicherung der Rentner', symbol: 'sun', ton: '#b8860b' },
  { code: 'PFLEGE', titel: 'Pflege', beschreibung: 'Pflegegrad, Pflegegeld, Entlastung für Angehörige', symbol: 'heart-handshake', ton: '#7c5cc4' },
  { code: 'AUSLAND', titel: 'Ausland', beschreibung: 'Urlaub, Studium oder Arbeit im Ausland', symbol: 'plane', ton: '#1d8fb8' },
  { code: 'GELD', titel: 'Geld & Beiträge', beschreibung: 'Beiträge, Ratenzahlung, Zuzahlungen und Erstattungen', symbol: 'wallet', ton: '#0b6e69' },
  { code: 'TRAUER', titel: 'Trauerfall', beschreibung: 'Was im Todesfall zu tun ist', symbol: 'flower-2', ton: '#5b6b73' },
  { code: 'GESUND', titel: 'Gesund bleiben', beschreibung: 'Vorsorge, Bonusprogramm, Kurse', symbol: 'heart-pulse', ton: '#2a9d8f' },
];

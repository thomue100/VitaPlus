/**
 * Typen der REST-Schnittstelle, die Seiten und Simulations-Backend gemeinsam nutzen.
 *
 * Die Handler der Simulation sind mit diesen Typen annotiert; aus ihnen erzeugt `npm run api:vertrag` den OpenAPI-Vertrag.
 * Seiten verwenden dieselben Typen beim Aufruf (`api.get<Kennzahlen>(…)`) – so prüft der Compiler, dass Anzeige, Simulation
 * und Vertrag zusammenpassen. Fachliche Stammtypen (Vorgang, Benutzer, …) liegen weiter in `models.ts`.
 */
import type { TEAMS } from './konfiguration';
import type { Leistung } from './inhalte/leistungen';

/** Organisationseinheit der Sachbearbeitung */
export type Team = (typeof TEAMS)[number];
import type { Anrede, Benachrichtigung, Benutzer, DokumentAnforderung, EinmalformularStatus, Feedback, Gesundheitsziel, Meldung, Protokolleintrag, Rolle, Vorgang } from './models';

// ------------------------------------------------------------------ Fehler

/** Einzelner Feldfehler eines Formulars */
export interface FeldFehler {
  /** Pfad des Feldes, z. B. „vorname“, „einkommen.minijob“ oder „personen[1].geburtsdatum“ */
  feld: string;
  meldung: string;
}

/** Fehlerantwort nach RFC 9457 (Problem Details) mit fachlichen Erweiterungen */
export interface Problem {
  type?: string;
  title?: string;
  status?: number;
  /** Meldung für die Versicherten (deutsch) */
  detail?: string;
  instance?: string;
  /** Fachlicher Fehlercode, z. B. SITZUNG_ABGELAUFEN, GESPERRT, PFLICHTFELD */
  code?: string;
  feld?: string;
  details?: FeldFehler[];
  /** Ältere Handler der Simulation melden den Text unter diesem Namen */
  meldung?: string;
}

/** Fehler, wie ihn HttpClient bei einer Fehlerantwort wirft (oder ein sonstiger Laufzeitfehler) */
export interface HttpFehler {
  status?: number;
  name?: string;
  message?: string;
  error?: Problem | null;
}

/** Typisiert einen abgefangenen Fehler, ohne ihn zu verändern (gleiche Referenz, kann weitergeworfen werden). */
export function apiFehler(fehler: unknown): HttpFehler {
  return (typeof fehler === 'object' && fehler !== null ? fehler : { message: String(fehler) }) as HttpFehler;
}

// ------------------------------------------------------------------ Administration

/** Fehlerprotokoll des Betriebs (Backend- und Browserfehler) */
export interface Fehlereintrag { zeitpunkt: string; quelle: 'BACKEND' | 'FRONTEND'; meldung: string; details?: string; pfad?: string }

/** GET /api/admin/monitoring */
export interface Monitoring {
  anfragen: number;
  anfragenLetzteStunde: number;
  p50: number;
  p95: number;
  p99: number;
  fehlerquote: number;
  verfuegbarkeit: number;
  endpunkte: { endpunkt: string; anzahl: number; fehler: number; mittelMs: number }[];
  verlauf: { bis: string; anzahl: number; mittelMs: number }[];
  dienste: { name: string; status: string }[];
}

/** GET /api/admin/kennzahlen */
export interface Kennzahlen {
  offenGesamt: number;
  offenNachTeam: { team: Team; anzahl: number }[];
  nachTyp: { typ: string; bezeichnung: string; anzahl: number; mittlereTage: number; genehmigungsquote: number; fristquote: number }[];
  registrierteNutzer: number;
  aktiveSitzungen: number;
  nutzungsanalyse: { seite: string; anzahl: number }[];
}

/** Benutzer, wie ihn die Schnittstelle ausliefert – ohne Passwort und Zugangsgeheimnisse */
export type BenutzerOhneGeheimnisse = Omit<Benutzer, 'passwort' | 'zweiFaktorCode' | 'fehlversuche' | 'aktivierungscode'>;

/** GET /api/admin/mitarbeitende */
export type Mitarbeiter = BenutzerOhneGeheimnisse & { aktiveSitzungen: number };

/** POST /api/admin/mitarbeitende – einmalige Zugangsdaten für die neue Person */
export type NeuerZugang = BenutzerOhneGeheimnisse & { startpasswort: string; zweiFaktorCode: string };

/** GET /api/admin/protokoll */
export type ProtokollZeile = Protokolleintrag & { benutzer: string | undefined; akteur: string | undefined };

/** GET /api/admin/feedback */
export interface FeedbackAuswertung {
  anzahl: number;
  durchschnitt: number;
  verteilung: { sterne: number; anzahl: number }[];
  nachArt: { art: string; anzahl: number }[];
  eintraege: Feedback[];
  faq: { id: string; frage: string; hilfreich: number; nichtHilfreich: number }[];
}

/** GET/PUT /api/admin/system */
export interface Systemstatus {
  speicherKb: number;
  datensaetze: { benutzer: number; vorgaenge: number; nachrichten: number; protokoll: number };
  wartungsmodus: boolean;
  wartungstext: string;
  version: string;
  stoerung?: boolean;
  zeitVersatzTage?: number;
}

/** POST /api/admin/loeschlauf – Anzahl gelöschter Datensätze */
export interface Loeschlauf { nachrichten: number; tokens: number }

/** GET /api/inhalte/meldungen */
export interface Meldungsstand { wartungsmodus: boolean; wartungstext: string; version: string; meldungen: Meldung[] }

/** POST /api/admin/mitarbeitende */
export interface MitarbeiterAnlage {
  anrede?: Anrede;
  vorname: string;
  nachname: string;
  email: string;
  rolle: Rolle;
  team: string;
  freigabeLimit: number;
  teamleitung: boolean;
}

/** PUT /api/admin/mitarbeitende/:id – nur die geänderten Felder */
export type MitarbeiterAenderung = Partial<Pick<Benutzer, 'freigabeLimit' | 'gesperrt' | 'rolle' | 'team' | 'teamleitung'>>;

// ------------------------------------------------------------------ Versicherte

/** GET /api/inhalte/leistungen – bei angemeldeten Versicherten mit ihrem Anspruch im Tarif */
export type LeistungMitAnspruch = Leistung & { meinAnspruch: string | null };

/** GET /api/vorgaenge/uebersicht */
export interface VorgangsUebersicht {
  offen: number;
  rueckfragen: number;
  offeneRueckfragen: { id: string; vorgangsnummer: string; titel: string; frist: string | undefined }[];
  entwuerfe: number;
  erstattetImJahr: number;
  letzte: Vorgang[];
}

/** GET /api/einmalformulare – offene Fragebögen der angemeldeten Person */
export interface OffenerFragebogen { kennung: string; typ: string; titel: string; anlass: string; frist: string; status: EinmalformularStatus }

/** GET /api/konto/geraete */
export interface Geraet { name: string; aktiv: boolean }

/** GET /api/benachrichtigungen */
export interface Benachrichtigungsliste { ungelesen: number; eintraege: Benachrichtigung[] }

/** POST /api/karten/ersatzbescheinigung */
export type Ersatzbescheinigung = Omit<DokumentAnforderung, 'parameter'> & {
  parameter: { praxis: string; behandlungsdatum: string; gueltigBis: string; inhaber: string };
  uebermittelt: boolean;
  hinweis: string;
};

/** GET /api/vorsorge */
export interface Vorsorgeuntersuchung {
  code: string;
  titel: string;
  ab: number;
  bis: number;
  intervall: string;
  bonus: string | null;
  geschlecht?: string;
  erledigtImJahr: boolean;
  bonuspunkte: number | null;
}

/** Bonus-Challenge mit der eigenen Teilnahme (null = nicht angemeldet) */
export interface Challenge {
  id: string;
  titel: string;
  zielwert: number;
  einheit: string;
  punkte: number;
  bis: string;
  teilnahme: { benutzerId: string; challengeId: string; seit: string; fortschritt: number } | null;
}

/** GET /api/ziele */
export interface ZieleUebersicht { ziele: Gesundheitsziel[]; challenges: Challenge[] }

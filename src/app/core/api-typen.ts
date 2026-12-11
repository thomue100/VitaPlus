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
import type { BeitragsErgebnis } from './util/berechnungen';
import type {
  Anrede, Arbeitgebermeldung, Bankverbindung, Kassenwahlmeldung, Benachrichtigung, Benutzer, Beschaeftigung, Buchung, DokumentAnforderung, EinmalformularStatus, EpaAkte, Feedback, Gesundheitsziel,
  KartenStatus, KrankengeldZahlung, Leistungsdatensatz, Meldung, Nachricht, Pflegeakte, Protokolleintrag, Rolle, Tarif, Vollmacht, Vorgang, VorgangStatus, Zuzahlung,
} from './models';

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

/** GET /api/konto/protokoll – eigener Eintrag mit „Sie“, „Bevollmächtigte Person“ oder „Mitarbeitende/r der VitaPlus“ */
export type Sicherheitsereignis = Protokolleintrag & { akteur: string };

/** GET /api/vorgaenge/:id/nachrichten – Postfachnachrichten zu einem Vorgang (ohne Text) */
export type VorgangsNachricht = Pick<Nachricht, 'id' | 'betreff' | 'datum' | 'ordner' | 'absender' | 'gelesen' | 'kategorie'>;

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

// ------------------------------------------------------------------ Versicherte: Geld, Konto, Gesundheit

/** Beitragskonto: Soll, Zahlungen, Rückstand und Mahnstufe */
export interface Kontostand {
  soll: number;
  gezahlt: number;
  offen: number;
  ueberfaellig: number;
  mahnstufe: 0 | 1 | 2 | 3;
  aeltesteFaelligkeit?: string;
  saeumniszuschlagVorschau: number;
}

/** Gesundheitskurs (Präventionsangebot) */
export interface Kurs {
  id: string;
  titel: string;
  kategorie: 'BEWEGUNG' | 'ERNAEHRUNG' | 'STRESS' | 'SUCHT' | 'PFLEGE';
  anbieter: string;
  plz: string;
  ort: string;
  online: boolean;
  start: string;
  termine: number;
  preis: number;
  zertifiziert: boolean;
  plaetze: number;
  belegt: number;
  beschreibung: string;
}

/** GET /api/kurse – mit freien Plätzen und eigener Buchung */
export type KursAngebot = Kurs & { frei: number; gebucht: boolean; zuschussMoeglich: boolean };

/** GET /api/konto/sitzungen */
export interface Sitzungseintrag { id: string; geraet: string; angemeldetSeit: string; letzteAktivitaet: string; aktuell: boolean }

/** GET /api/einwilligungen */
export interface Einwilligungsstatus {
  code: string;
  titel: string;
  text: string;
  pflichtFuer?: string;
  erteilt: boolean;
  zeitpunkt: string | null;
  historie: { zeitpunkt: string; erteilt: boolean; kanal: string }[];
}

/** Vollmacht, die eine andere Person der angemeldeten Person erteilt hat */
export type ErhalteneVollmacht = Vollmacht & { vollmachtgeber: string };

/** GET /api/vollmachten */
export interface VollmachtUebersicht {
  erteilt: Vollmacht[];
  erhalten: ErhalteneVollmacht[];
  /** Kinder, für die die Eltern gesetzlich vertreten (bis zum eigenen Zugang) */
  gesetzlich: { id: string; name: string; alter: number; endetAm: string; eigenerZugangAb: string }[];
  umfaenge: string[];
}

/** GET /api/vollmachten/:id/ansicht – nur die Bereiche, die der Umfang der Vollmacht freigibt (sonst null) */
export interface Vertretungsansicht {
  vollmachtgeber: string;
  umfang: string[];
  nachrichten: Nachricht[] | null;
  vorgaenge: { vorgangsnummer: string; titel: string; status: VorgangStatus; geaendertAm: string }[] | null;
  pflege: Pflegeakte | null;
  /** Elektronische Patientenakte (nur echtes Backend) */
  epa?: EpaAkte | null;
}

// ------------------------------------------------------------------ Demo-Umgebung

/** GET /api/demo/status, auch Antwort von POST /api/demo/zeit und /api/demo/stoerung */
export interface DemoStatus {
  stoerung: boolean;
  inVerarbeitung: number;
  auszahlungOffen: number;
  angemeldet: boolean;
  rolle?: Rolle | null;
  /** Datum in der Demo (ISO), ggf. verschoben */
  heute: string;
  zeitVersatzTage: number;
}

/** GET /api/demo/testausweise – Ausweise des Demo-Identitätsdienstes (nur echtes Backend) */
export interface Testausweis { id: string; name: string; dokument: string; nummer: string; fehlversuche: number; gesperrt: boolean; pin?: string }

// ------------------------------------------------------------------ Sachbearbeitung

/** GET /api/sb/versicherte – Trefferliste der Versichertensuche */
export interface SbVersicherter {
  id: string;
  name: string;
  versichertennummer?: string | null;
  email: string;
  geburtsdatum: string;
  gesperrt: boolean;
  tarif: Tarif;
  ort: string | null;
}

/** Vorgang in der Eingangsliste der Sachbearbeitung */
export type SbVorgang = Vorgang & {
  versicherter: { id: string; name: string; versichertennummer?: string; tarif?: string } | null;
  bearbeiter: string | null;
  ueberfaellig: boolean;
  typText: string;
  /** Fristampel und Frist (nur echtes Backend) */
  ampel?: 'GRUEN' | 'GELB' | 'ROT';
  frist?: string;
  /** Vier-Augen-Vorschlag wartet auf Freigabe (nur echtes Backend) */
  freigabeOffen?: boolean;
};

/** GET /api/sb/vorgaenge/:id – mit Stammdaten und weiteren Vorgängen der versicherten Person */
export type SbVorgangDetail = SbVorgang & {
  versicherterDetails: SbVersichertenDetails | null;
  weitereVorgaenge: { id: string; vorgangsnummer: string; titel: string; status: string; erstelltAm: string }[];
  darfEntscheiden: boolean;
  freigabeLimit: number;
};

/** Stammdaten der versicherten Person im Vorgang (Bankverbindung nur Inhaber und IBAN) */
export type SbVersichertenDetails = Omit<BenutzerOhneGeheimnisse, 'bank'> & { bank: Pick<Bankverbindung, 'kontoinhaber' | 'iban'> | null };

/** GET/PUT/DELETE /api/sb/abwesenheit – eigene Abwesenheit, mögliche Vertretungen, wen man vertritt (nur echtes Backend) */
export interface SbAbwesenheit {
  abwesenheit: { von: string; bis?: string; vertretungId: string; vertretungName: string } | null;
  kollegen: { id: string; name: string; team: string }[];
  vertretungFuer: string[];
}

// ------------------------------------------------------------------ Registrierung & Passwort

/** POST /api/registrierung/pruefen – Mitgliedschaft gefunden, noch kein Online-Zugang */
export interface Registrierungspruefung { vorname: string; nachname: string; ort: string; email?: string }

/** POST /api/registrierung */
export interface Registrierungsergebnis {
  ok: boolean;
  /** Aktivierungscode kommt per Brief (Identifizierung POST) */
  aktivierungPerPost: boolean;
  /** Nur in der Entwicklung: Aktivierungscode zum direkten Eingeben */
  entwicklerCode?: string | null;
}

/** POST /api/passwort/vergessen – gleiche Meldung, ob ein Zugang passt oder nicht */
export interface PasswortVergessenErgebnis {
  meldung: string;
  /** Nur in der Entwicklung: Link zum Zurücksetzen */
  entwicklerLink?: string | null;
}

// ------------------------------------------------------------------ Passkeys (WebAuthn, nur echtes Backend)

/** POST /api/konto/passkeys/optionen – Optionen für navigator.credentials.create (Binärwerte in base64url) */
export interface PasskeyRegistrierungsoptionen {
  challenge: string;
  rp: { name: string };
  user: { id: string; name: string; displayName: string };
  pubKeyCredParams: { type: 'public-key'; alg: number }[];
  authenticatorSelection: { residentKey: ResidentKeyRequirement; userVerification: UserVerificationRequirement };
  attestation: AttestationConveyancePreference;
  timeout: number;
  excludeCredentials: { type: 'public-key'; id: string }[];
}

/** POST /api/auth/passkey/optionen – Optionen für navigator.credentials.get */
export interface PasskeyAnmeldeoptionen {
  challenge: string;
  userVerification: UserVerificationRequirement;
  timeout: number;
  allowCredentials: { type: 'public-key'; id: string }[];
}

/** GET /api/konto/passkeys */
export interface Passkey { id: string; name: string; erstellt: string; zuletzt: string | null }

/** GET /api/versicherung */
export interface Versicherungsstatus {
  status: string;
  versicherungsart: 'PFLICHT' | 'FREIWILLIG' | 'KVDR' | 'STUDENT' | undefined;
  beschaeftigung: Beschaeftigung;
  arbeitgeber: string | undefined;
  tarif: Tarif;
  tarifName: string;
  tarifBeschreibung: string;
  mitgliedSeit: string;
  mitgliedBis: string | null;
  kuendigungVorgang: string | null;
  zeiten: { von: string; bis: string | null; art: string; kasse: string }[];
  pflegeversichert: boolean;
  krankengeldanspruch: boolean;
  kundenberater: { name: string; team: string | undefined; telefon: string } | null;
}

/** GET /api/beitraege */
export interface BeitragsUebersicht {
  aktuell: BeitragsErgebnis;
  zusatzbeitrag: number;
  allgemeinerSatz: number;
  selbstzahler: boolean;
  zahlungsweg: string;
  entwicklung: { jahr: number; zusatzbeitrag: number; monatsbeitrag: number }[];
  konto: Buchung[];
  kontostand: Kontostand | null;
  arbeitgebermeldungen: Arbeitgebermeldung[];
  /** Genehmigte Ratenzahlung (null = keine) */
  ratenplan: { faellig: string; betrag: number }[] | null;
  /** Freiwillig Versicherte: Mandat, Einkommensnachweis, Mahnung (nur echtes Backend) */
  freiwillig?: FreiwilligeVersicherung | null;
}

/** Teil von GET /api/beitraege für freiwillig Versicherte */
export interface FreiwilligeVersicherung {
  glaeubigerId: string;
  mandat: (Bankverbindung & { mandatsreferenz?: string; mandatErteiltAm?: string }) | null;
  /** Offene Anfrage nach dem Einkommensteuerbescheid */
  einkommensanfrage: Vorgang | null;
  mahnung: { stufe: number; am: string } | null;
  hoechstbeitragSeit: string | null;
  monatsbeitrag: number;
  naechsteFaelligkeit?: { datum: string; betrag: number; angekuendigt: boolean };
}

/** GET /api/zuzahlungen */
export interface ZuzahlungsUebersicht {
  jahr: string;
  liste: Zuzahlung[];
  summe: number;
  /** Summe je Zuzahlungsart */
  nachArt: Record<string, number>;
  schaetzung: {
    chroniker: boolean;
    angehoerige: number;
    kinder: number;
    erreicht: boolean;
    prozentErreicht: number;
    grundlage: number;
    prozent: number;
    grenze: number;
    freibetraege: number;
  };
  befreit: boolean;
  befreiungsnummer: string | null;
}

/** GET /api/leistungsdaten (Patientenquittung) */
export interface LeistungsdatenUebersicht { eintraege: Leistungsdatensatz[]; summe: number; personen: string[] }

/** Berechnung des Krankengelds je Kalendertag (nur echtes Backend) */
export interface KrankengeldBerechnung {
  regelentgeltTag: number;
  nettoentgeltTag: number;
  bruttoTag: number;
  begrenzung: string;
  rentenversicherungTag: number;
  arbeitslosenversicherungTag: number;
  pflegeversicherungTag: number;
  pflegeSatz: number;
  abzuegeTag?: number;
  auszahlungTag: number;
}

/** Fall mit Krankengeld; Status, Zeitraum und Berechnung liefert nur das echte Backend */
export interface KrankengeldFall {
  id: string;
  vorgangsnummer: string;
  titel: string;
  status?: VorgangStatus;
  kettenTage?: number;
  arbeitsunfaehigSeit?: string;
  beginn?: string;
  bezahltBis?: string;
  endeAm?: string;
  berechnung?: KrankengeldBerechnung;
}

/** GET /api/krankengeld */
export interface KrankengeldUebersicht {
  anspruch: boolean;
  zahlungen: KrankengeldZahlung[];
  faelle: KrankengeldFall[];
  schaetzungTag: number;
  regeln: { prozentBrutto: number; maxProzentNetto: number; hoechstbetragTag: number; beginnNachTagen: number; maxWochen: number };
}

/** Leistungsbeträge der Pflegeversicherung je Pflegegrad (Index 0 = Pflegegrad 1) */
export interface Pflegewerte {
  pflegegeld: number[];
  sachleistung: number[];
  entlastungsbetragMonat: number;
  entlastungsuebertragBis: string;
  gemeinsamerJahresbetrag: number;
  kurzzeitpflegeMaxTage: number;
  verhinderungspflegeMaxTage: number;
  pflegehilfsmittelMonat: number;
  wohnumfeldMax: number;
  pflegepersonMindestStunden: number;
}

/** GET /api/pflege – ohne Pflegegrad nur Anträge und Leistungswerte */
export type PflegeUebersicht =
  | { akte: null; antraege: Vorgang[]; werte: Pflegewerte }
  | {
      akte: Pflegeakte;
      antraege: Vorgang[];
      werte: Pflegewerte;
      pflegegeld: number;
      sachleistung: number;
      entlastung: { anspruch: number; genutzt: number; uebertrag: number; verfuegbar: number };
      budget: { gesamt: number; genutzt: number; rest: number };
      bescheide: { id: string; betreff: string; datum: string }[];
    };

/** GET /api/digital */
export interface DigitaleAngebote {
  digas: { id: string; name: string; bereich: string; dauerTage: number; preis: number }[];
  dmps: { code: string; name: string }[];
  eigene: Vorgang[];
}

/** GET /api/kontakt */
export interface Kontaktdaten {
  telefon: { nummer: string; kostenfrei: boolean; offen: boolean; zeiten: string };
  notfall: { nummer: string; text: string };
  chat: { offen: boolean; zeiten: string };
  ausland: string;
  ansprechpartner: { name: string; team: string | undefined; telefon: string; email: string } | null;
  zustaendig: { leistungen: string; beitraege: string; pflege: string } | null;
  aufsicht: { name: string; aufgabe: string; adresse: string }[];
}

/** GET /api/karten/:id/versand */
export interface Sendungsverfolgung { kartennummer: string; status: KartenStatus; sendungsnummer: string | null; schritte: { text: string; erledigt: boolean }[] }

// ------------------------------------------------------------------ Kassenwahl: Meldeverfahren (Demo-Gegenstelle)

/** GET /api/demo/kassenwahl: Meldungen im Testbestand (im gemeinsamen Bestand leer) und der heutige Zusatzbeitrag */
export interface KassenwahlDemo {
  meldungen: Kassenwahlmeldung[];
  zusatzbeitrag: number;
}

/** POST /api/demo/zusatzbeitrag: angekündigte Erhöhung mit Sonderkündigungsrecht bis zum Ende des Monats der Erhöhung */
export interface ZusatzbeitragErhoehung {
  ab: string;
  satzAlt: number;
  satzNeu: number;
  bekanntgabe: string;
  sonderkuendigungBis: string;
  briefe: number;
}

/** Ergebnis der Familienregeln für eine Person */
export interface FamilienErgebnis {
  einstufung: 'MOEGLICH' | 'PRUEFUNG' | 'NICHT_MOEGLICH';
  gruende: { art: 'PRUEFUNG' | 'NICHT_MOEGLICH'; text: string; feld: string }[];
  hinweise: string[];
  beginn: string | null;
  alterBeiBeginn: number;
  gesamteinkommen: number;
  grenze: number;
  endeVoraussichtlich: string | null;
  nachweise: string[];
  grenzwerteJahr: number;
  grenzwerteEndgueltig: boolean;
}

/** POST /api/familie/vorpruefung mit dem ganzen Antrag ({ personen: [...] }): Ergebnis je Person wie beim Absenden */
export interface FamilienVorpruefung {
  personen: { index: number; vorname: string; nachname: string; ergebnis: FamilienErgebnis }[];
}

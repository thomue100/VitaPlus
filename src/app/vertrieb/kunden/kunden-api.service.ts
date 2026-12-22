import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Vorgangskurz } from '../vorgaenge/vorgaenge-api.service';

export type Kundenart = 'VERSICHERT' | 'FAMILIENVERSICHERT' | 'INTERESSENT';

export interface Suchtreffer {
  kundenId: string;
  art: Kundenart;
  name: string;
  geburtsdatum?: string | null;
  ort?: string | null;
  versichertennummer?: string | null;
  status: string;
}

export interface Suchergebnis {
  merkmal: 'KUNDEN_ID' | 'VERSICHERTENNUMMER' | 'EMAIL' | 'TELEFON' | 'NAME';
  anzahl: number;
  mehr: boolean;
  treffer: Suchtreffer[];
}

export interface Adresse { strasse?: string; hausnummer?: string; plz?: string; ort?: string; land?: string }

export interface KundenStammdaten {
  anrede?: string | null;
  vorname: string;
  nachname: string;
  geburtsdatum?: string | null;
  adresse?: Adresse | null;
  telefon?: string | null;
  mobil?: string | null;
  email?: string | null;
  sprache: string;
  kanaele: { email: boolean; post: boolean; sms: boolean };
  onlineKonto: boolean;
  kontoStatus?: string | null;
  hinweis?: string;
}

export interface KundenVersicherung {
  versichertennummer?: string | null;
  status: string;
  statusText?: string;
  mitgliedSeit?: string | null;
  mitgliedBis?: string | null;
  versicherungsart?: string;
  versicherungsartText?: string;
  tarifName?: string;
  beschaeftigung?: string | null;
  organisationseinheit?: string;
  kuendigungVorgang?: string | null;
  hauptversichert?: { name: string; kundenId: string };
  leadNummer?: string;
  leadStatus?: string;
  hinweis?: string;
}

export interface Familienbeziehung { name: string; beziehung: string; status: string; geburtsdatum?: string; versichertennummer?: string; kundenId?: string }

export interface KundenVorgang {
  id: string;
  nummer: string;
  typ: string;
  typText: string;
  titel: string | null;
  status: string;
  statusText: string;
  offen: boolean;
  geschuetzt: boolean;
  erstelltAm: string;
  geaendertAm: string;
  frist?: string;
  bearbeiter?: string;
  team?: string;
}

export interface Kontakt {
  kontaktId?: string;
  vorgangNummer?: string;
  status?: string;
  zeitpunkt: string;
  kanal: string;
  richtung: 'EIN' | 'AUS' | 'BERATUNG' | 'KONTAKT' | 'INTERN';
  betreff: string;
  quelle: string;
  text?: string;
  vorgangId?: string;
  geschuetzt?: boolean;
  terminStatus?: string;
}

export interface KundenDokument { name: string; datum: string; herkunft: string }

export interface KundenEinwilligung {
  code: string;
  titel: string;
  erteilt: boolean;
  zeitpunkt: string | null;
  widerrufErfassbar: boolean;
  letzteAenderung: { zeitpunkt: string; erteilt: boolean; kanal: string } | null;
}

export interface Kundenhinweis {
  id: string;
  kundenId: string;
  sichtbarkeit: 'SERVICE' | 'LEISTUNG';
  erstellt: string;
  text: string;
  von: string;
  rolle: string;
  wiedervorlage?: string;
  zustaendigId?: string;
  zustaendig?: string;
  erledigt: boolean;
  erledigtAm?: string;
  erledigtVon?: string;
}

export interface Kundenaufgabe { art: 'WIEDERVORLAGE' | 'TERMIN' | 'RUECKRUF' | 'AUFGABE'; datum: string; text: string; zustaendig: string; hinweisId?: string; rueckrufId?: string; vorgangId?: string; ueberfaellig: boolean }

export interface Versichertenuebersicht {
  kundenId: string;
  art: Kundenart;
  rechte: { leistungsbezug: boolean; kontaktAendern: boolean };
  /** Besonders geschützter Datensatz: jeder Aufruf wird dem Datenschutz gemeldet */
  schutzvermerk?: string;
  bestand: { quelle: 'BESTAND' | 'VERTRIEB'; erreichbar?: boolean; aktuell: boolean; stand: string | null };
  stammdaten: KundenStammdaten | null;
  versicherung: KundenVersicherung | null;
  familie: Familienbeziehung[];
  vorgaenge: { offen: KundenVorgang[]; abgeschlossen: KundenVorgang[] };
  /** CRM-Vorgänge (Modul 3); Vorgänge mit Leistungsbezug sieht das Servicecenter nicht */
  servicevorgaenge?: { offen: Vorgangskurz[]; abgeschlossen: Vorgangskurz[]; mitLeistungsbezugAusgeblendet: number };
  beschwerden: KundenVorgang[];
  kontaktverlauf: Kontakt[];
  dokumente: KundenDokument[];
  einwilligungen: KundenEinwilligung[];
  praeferenzen: { newsletter?: boolean; erinnerungVorsorge?: boolean; benachrichtigungEmail?: boolean; benachrichtigungSms?: boolean; kontaktErlaubt?: boolean; einwilligungNachweis?: string | null; informationswiderspruch?: boolean };
  bonus: { teilnahme: boolean; seit: string | null; punkteJahr?: number } | null;
  /** art VERTRIEB: Lead-Herkunft; art MARKETING: Sendung einer Kampagne bzw. Strecke mit Reaktionen (Modul 5) */
  kampagnen: ({ art: 'VERTRIEB'; bezeichnung: string; quelle: string; kanal: string; herkunft: string; status: string; seit: string }
    | { art: 'MARKETING'; name: string; typ: string; zweck: string; kanal: string; am: string; betreff: string; geklickt: boolean; abgemeldet: boolean; zielaktion: boolean; beantwortet: boolean })[];
  ansprechpartner: { rolle: string; name: string; team?: string | null }[];
  hinweise: Kundenhinweis[];
  aufgaben: Kundenaufgabe[];
  aenderungen: { id: string; zeitpunkt: string; bereich: string; alt: string; neu: string; von: string }[];
  leistung?: { pflegegrad: number | null };
}

export interface Kontaktaenderung {
  telefon?: string;
  mobil?: string;
  sprache?: string;
  kanaele?: { email?: boolean; post?: boolean; sms?: boolean };
  anlass: string;
}

export interface NeuerHinweis { text: string; sichtbarkeit: 'SERVICE' | 'LEISTUNG'; wiedervorlage?: string; zustaendigId?: string }

export interface Wiedervorlage { hinweisId: string; kundenId: string; name: string; datum: string; text: string; ueberfaellig: boolean }

export interface Kundenservicekraft { id: string; name: string; rolle: string; team?: string | null }

export const KANAL_TEXT: Record<string, string> = { APP: 'Postfach (App)', EMAIL: 'E-Mail', SMS: 'SMS', BRIEF: 'Brief', TELEFON: 'Telefon', FILIALE: 'Geschäftsstelle',
  ONLINE: 'Online-Antrag', VERTRIEB: 'Vertrieb', AUSSENDIENST: 'Außendienst', EVENT: 'Veranstaltung', WEBSITE: 'Website', LIVECHAT: 'Live-Chat', CHATBOT: 'Chatbot',
  DIGITALER_POSTEINGANG: 'Digitaler Posteingang', VIDEO: 'Videoberatung', GESCHAEFTSSTELLE: 'Geschäftsstelle' };
export const RICHTUNG_TEXT: Record<string, string> = { EIN: 'eingehend', AUS: 'ausgehend', BERATUNG: 'Beratung', KONTAKT: 'Kontakt', INTERN: 'intern' };
export const ART_TEXT: Record<Kundenart, string> = { VERSICHERT: 'Versicherte Person', FAMILIENVERSICHERT: 'Familienversichert', INTERESSENT: 'Interessent' };
export const VERSICHERUNGSSTATUS_TEXT: Record<string, string> = { AKTIV: 'Mitglied', GEKUENDIGT: 'Gekündigt', BEENDET: 'Beendet', BEANTRAGT: 'Beantragt',
  INTERESSENT: 'Interessent – noch kein Mitglied', MITGLIED: 'Mitglied' };
export const BEZIEHUNG_TEXT: Record<string, string> = { EHEPARTNER: 'Ehe-/Lebenspartner', KIND: 'Kind', HAUPTVERSICHERT: 'Hauptversichert', LEBENSPARTNER: 'Lebenspartner' };
export const MERKMAL_TEXT: Record<string, string> = { KUNDEN_ID: 'Kunden-ID', VERSICHERTENNUMMER: 'Versichertennummer', EMAIL: 'E-Mail-Adresse', TELEFON: 'Telefonnummer', NAME: 'Name' };

// ------------------------------------------------------------------ Kontaktcenter (Omnichannel)

export interface Kontaktkataloge {
  kanaele: Record<string, string>;
  anliegen: Record<string, string>;
  anliegenMitLeistungsbezug: string[];
  abteilungen: Record<string, string>;
  status: Record<string, string>;
  warteschlangen: { code: string; text: string; darf: boolean }[];
  vorlagen: { code: string; titel: string }[];
  versandkanaele: Record<string, string>;
  termine: { themen: string[]; filialen: string[] };
  rueckruf: { ab: string; bis: string; maxVersuche: number };
  leistungsbezug: boolean;
  servicelevelSekunden: number;
}

export interface Absender { name?: string; email?: string; telefon?: string; anschrift?: string }
export interface Verlaufseintrag { zeitpunkt: string; status: string; text: string; von: string }
export interface Anruf {
  rufnummer: string; warteschlange: string; warteschlangeText?: string; eingereiht?: string; beginn?: string; ende?: string;
  wartezeitSek?: number; dauerSek?: number; wartetSek?: number; laeuftSek?: number; identifikationVersuche?: number; identifikationGesperrt?: boolean;
  identifiziert?: { am: string; merkmale: string }; weiterleitungen?: { zeitpunkt: string; ziel: string; von: string }[]; aufzeichnung: boolean;
  leitfaden?: { artikelId: string; version: number; titel: string; schritte: number; erledigt: number[] };
}

/** Lösungsart eines Gesprächs (Gesprächskategorisierung, Modul 4). */
export type Loesung = 'ERSTLOESUNG' | 'VORGANG' | 'RUECKRUF' | 'WEITERGELEITET' | 'OHNE';
export const LOESUNG_TEXT: Record<Loesung, string> = { ERSTLOESUNG: 'Im Gespräch gelöst', VORGANG: 'Vorgang angelegt oder fortgeführt',
  RUECKRUF: 'Rückruf vereinbart', WEITERGELEITET: 'An Fachabteilung weitergeleitet', OHNE: 'Ohne Lösung (abgebrochen, falsch verbunden)' };
/** Vorbelegung der Lösungsart je Ergebnis; „Im Gespräch gelöst“ passt nur zu „Erledigt“. */
export function loesungFuer(ergebnis: 'ERLEDIGT' | 'IN_BEARBEITUNG', bisher?: Loesung): Loesung {
  if (ergebnis === 'ERLEDIGT') return bisher && bisher !== 'VORGANG' ? bisher : 'ERSTLOESUNG';
  return bisher && bisher !== 'ERSTLOESUNG' ? bisher : 'VORGANG';
}
export interface Kurzkontakt {
  id: string; kanal: string; kanalText: string; richtung: 'EIN' | 'AUS'; eingang: string; betreff: string; status: string; statusText: string;
  anliegenText?: string; vorgangNummer?: string; kundenId?: string; kundenName?: string;
}
export interface Kundenkontakt extends Kurzkontakt {
  absender: Absender;
  loesung?: Loesung; loesungText?: string;
  inhalt?: string;
  anliegen: string;
  anliegenErkannt?: boolean;
  geschuetzt: boolean;
  vorgangId?: string;
  zuordnung?: { art: 'AUTOMATISCH' | 'IDENTIFIZIERT' | 'MANUELL' | 'RUECKRUF'; merkmal?: string; von?: string; am: string };
  abteilung?: string;
  abteilungText?: string;
  bearbeiterId?: string;
  bearbeiter?: string;
  erfasstVon: string;
  notizen: { zeitpunkt: string; von: string; text: string }[];
  verlauf: Verlaufseintrag[];
  eingangsbestaetigung?: { am: string; kanal: string; an?: string };
  versand?: boolean;
  anruf?: Anruf;
  ki?: KiPosteingang;
  angaben?: { feld: string; name: string; wert: string; dokumentId: string; am: string; von: string }[];
  doppelKi?: { vorschlagId: string; status: KiStatus; treffer: { id: string; wert: number; gemeinsam: string[] }[] };
}
/** Ausgelesene Angabe aus einem Dokument (KI-Vorschlag mit Fundstelle) */
export interface Dokumentangabe {
  feld: string; name: string; wert: string; fundstelle: string; begruendung: string; vorschlagId: string; status: KiStatus; statusText: string;
  entscheidung?: { am: string; von: string; wert: string; folge?: string };
}
/** Dokument an einem Kontakt (Anhang, Scan) mit KI-Auswertung */
export interface Kontaktdokument {
  id: string; name: string; mimeType: string; groesse: number; erstellt: string; quelle: 'UPLOAD' | 'EMAIL' | 'SCAN'; quelleText: string; von: string;
  lesbar: boolean; hinweis?: string; leistungsbezug: boolean; geschuetzt: boolean; darfOeffnen: boolean;
  ki?: {
    vorschlagId: string; status: KiStatus; statusText: string; typ: string; typName: string; wahrscheinlichkeit: number; sicher: boolean; schutzregel: boolean;
    alternativen: { typ: string; typName: string; wahrscheinlichkeit: number }[]; merkmale: string[]; begruendung: string[]; modell: string;
    anliegen: string; anliegenText: string; weiterleitung: string; weiterleitungText: string; vorgangsart: string;
    entscheidung?: { am: string; von: string; typ: string; typName: string; grund?: string };
  };
  angaben?: Dokumentangabe[];
  vorgang?: { art: string; titel: string; text: string };
}
export type KiStatus = 'OFFEN' | 'UEBERNOMMEN' | 'GEAENDERT' | 'ABGELEHNT';
/** KI-Vorschlag im Posteingang: Anliegen, Sprache, Dringlichkeit und Weiterleitung mit Begründung und Modellversion */
export interface KiPosteingang {
  vorschlagId: string; status: KiStatus; statusText: string;
  anliegen: string; anliegenText: string; wahrscheinlichkeit: number; sicher: boolean; schutzregel: boolean;
  alternativen?: { anliegen: string; anliegenText: string; wahrscheinlichkeit: number }[];
  begruendung: string[]; modell: string;
  weiterleitung: string; weiterleitungText: string; weiterleitungGefolgt?: boolean;
  sprache: { code: string; name: string; sicher: boolean; merkmale: string[] };
  dringlichkeit: { stufe: 'HOCH' | 'NORMAL'; merkmale: string[] };
  entscheidung?: { am: string; von: string; anliegen: string; grund?: string };
}
export interface Vorschlag extends Suchtreffer { merkmal: 'EMAIL' | 'TELEFON' | 'VERSICHERTENNUMMER' }
export interface Kontaktdetail extends Kundenkontakt {
  vorschlaege?: Vorschlag[];
  person?: { kundenId: string; name: string; art: Kundenart; onlineKonto: boolean };
  vorgaenge?: KundenVorgang[];
  doppel: Kurzkontakt[];
  verknuepft: Kurzkontakt[];
  vorgangskontakte: Kurzkontakt[];
  abteilungVorschlag?: string;
  rechte: { gespraech: boolean; identifizieren: boolean; bearbeiten: boolean; eingangsbestaetigung: boolean; anliegenAendern: boolean; kiEntscheiden: boolean; dokumente: boolean };
  dokumente: Kontaktdokument[];
  dokumenttypen: Record<string, string>;
}
export interface Kontaktliste { kontakte: Kundenkontakt[]; neu: number; offen: number; wartend: number }
export interface NeuerKontakt {
  kanal: string; richtung: 'EIN' | 'AUS'; betreff: string; inhalt?: string; anliegen?: string; absender?: Absender; kundenId?: string; vorgangId?: string; erledigt?: boolean;
}
export interface Kennzahlen {
  eingegangen: number; angenommen: number; wartendJetzt: number; wartezeitDurchschnittSek: number; gespraechsdauerDurchschnittSek: number;
  servicelevelProzent: number | null; weitergeleitet: number; identifiziert: number;
}
export interface Telefonie {
  warteschlangen: { code: string; text: string; wartend: number; darf: boolean; laengsteWartezeitSek: number }[];
  anrufe: { id: string; rufnummer: string; warteschlange: string; warteschlangeText: string; wartetSek: number; weitergeleitet: boolean }[];
  gespraech: Kundenkontakt | null;
  heute: Kennzahlen;
  aufzeichnung: boolean;
}
export interface Rueckruf {
  id: string; kundenId: string; kundenName: string; telefon: string; datum: string; von: string; bis: string; anliegen: string; anliegenText: string;
  notiz: string; zustaendigId?: string; zustaendig: string; kontaktId?: string; status: 'OFFEN' | 'ERLEDIGT' | 'NICHT_ERREICHT'; statusText: string;
  versuche: { zeitpunkt: string; ergebnis: 'ERREICHT' | 'NICHT_ERREICHT'; notiz: string; von: string }[];
  faellig: boolean; ueberfaellig: boolean; geschuetzt: boolean; benachrichtigt?: boolean; erstellt: string; erstelltVon: string;
}
export interface NeuerRueckruf { telefon?: string; datum: string; von: string; bis: string; anliegen: string; notiz?: string; zustaendigId?: string; kontaktId?: string }
export interface Kontaktstatistik {
  von: string; bis: string; tage: number;
  eingehendNachKanal: Record<string, number>; eingehend: number; ausgehend: number;
  zuordnung: { AUTOMATISCH: number; IDENTIFIZIERT: number; MANUELL: number; offen: number };
  status: Record<string, number>; weiterleitungen: Record<string, number>;
  doppelErkannt: number; eingangsbestaetigungen: number;
  anrufe: Kennzahlen;
  rueckrufe: { offen: number; ueberfaellig: number; erreicht: number; nichtErreicht: number };
}
export interface Nachricht { kanal: string; betreff: string; text: string; vorgangId?: string; kontaktId?: string; kiVorschlagId?: string }

/** Aussage der KI-Zusammenfassung mit Quelle (Kontakt, CRM-Vorgang oder Vorgang im Fachsystem). */
export interface Zusammenfassungsaussage {
  art: 'KONTAKTE' | 'VORGANG' | 'FACHVORGANG' | 'BESCHWERDE' | 'ANLIEGEN' | 'KERNSATZ'; text: string;
  quelle?: { art: 'KONTAKT' | 'VORGANG' | 'FACHVORGANG' | 'VERLAUF'; id: string; text: string };
}
export interface Verlaufszusammenfassung {
  kiId: string; erstellt: string; modell: string; tage: number; leistungsbezugAusgeblendet: boolean; aussagen: Zusammenfassungsaussage[]; begruendung: string[];
}
export interface Antwortvorschlag {
  kiId: string; code: string; titel: string; betreff: string; text: string; modell: string; hinweis: string; begruendung: string[]; leistungsbezug: boolean;
  wert?: number; baustein?: { artikelId: string; version: number; titel: string };
  /** Sprache der vorgeschlagenen Antwort und erkannte Sprache des Eingangs */
  sprache: { code: string; name: string; richtung: 'ltr' | 'rtl' }; erkannt: { code: string; name: string; sicher: boolean };
  /** Mögliche Antwortsprachen (Code → Name) */
  sprachen: Record<string, string>;
  /** Hinweis auf den Dolmetscherdienst (Eingang in anderer Sprache, Antwort auf Deutsch) */
  dolmetscher?: string; demoUebersetzung?: string; ohneFassung?: boolean;
}
export interface Termin { id: string; thema: string; kanal: string; filiale?: string; datum: string; uhrzeit: string; telefon?: string; gebuchtVon?: string }
export interface NeuerTermin { thema: string; kanal: 'TELEFON' | 'VIDEO' | 'FILIALE'; filiale?: string; datum: string; uhrzeit: string; telefon?: string; anmerkung?: string; kontaktId?: string }

export const ZUORDNUNG_TEXT: Record<string, string> = { AUTOMATISCH: 'automatisch', IDENTIFIZIERT: 'nach Identifikation', MANUELL: 'von Hand', RUECKRUF: 'Rückruf' };

/** Sekunden als „1:05 min“ bzw. „42 s“ */
export function dauer(sek: number | null | undefined): string {
  const s = Math.max(0, Math.round(sek ?? 0));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

/** Schnittstelle des Kundenservice (/api/kundenservice) */
@Injectable({ providedIn: 'root' })
export class KundenApi {
  private http = inject(HttpClient);

  suchen(q: string, geburtsdatum?: string): Promise<Suchergebnis> {
    let params = new HttpParams().set('q', q);
    if (geburtsdatum) params = params.set('geburtsdatum', geburtsdatum);
    return firstValueFrom(this.http.get<Suchergebnis>('/api/kundenservice/kunden', { params }));
  }

  uebersicht(kundenId: string): Promise<Versichertenuebersicht> {
    return firstValueFrom(this.http.get<Versichertenuebersicht>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}`));
  }

  kontaktAendern(kundenId: string, daten: Kontaktaenderung): Promise<Versichertenuebersicht> {
    return firstValueFrom(this.http.put<Versichertenuebersicht>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/kontakt`, daten));
  }

  widerruf(kundenId: string, code: string, anlass: string): Promise<Versichertenuebersicht> {
    return firstValueFrom(this.http.post<Versichertenuebersicht>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/einwilligungen/${code}/widerruf`, { anlass }));
  }

  hinweis(kundenId: string, daten: NeuerHinweis): Promise<Versichertenuebersicht> {
    return firstValueFrom(this.http.post<Versichertenuebersicht>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/hinweise`, daten));
  }

  erledigt(kundenId: string, hinweisId: string): Promise<Versichertenuebersicht> {
    return firstValueFrom(this.http.post<Versichertenuebersicht>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/hinweise/${hinweisId}/erledigt`, {}));
  }

  wiedervorlagen(): Promise<Wiedervorlage[]> {
    return firstValueFrom(this.http.get<Wiedervorlage[]>('/api/kundenservice/wiedervorlagen'));
  }

  mitarbeitende(): Promise<Kundenservicekraft[]> {
    return firstValueFrom(this.http.get<Kundenservicekraft[]>('/api/kundenservice/mitarbeitende'));
  }

  bestand(): Promise<{ erreichbar: boolean }> {
    return firstValueFrom(this.http.get<{ erreichbar: boolean }>('/api/kundenservice/demo/bestand'));
  }

  bestandSetzen(erreichbar: boolean): Promise<{ erreichbar: boolean }> {
    return firstValueFrom(this.http.put<{ erreichbar: boolean }>('/api/kundenservice/demo/bestand', { erreichbar }));
  }

  // ---------------------------------------------------------------- Kontaktcenter

  private kataloge$?: Promise<Kontaktkataloge>;

  kataloge(): Promise<Kontaktkataloge> {
    this.kataloge$ ??= firstValueFrom(this.http.get<Kontaktkataloge>('/api/kundenservice/kataloge')).catch(e => { this.kataloge$ = undefined; throw e; });
    return this.kataloge$;
  }

  kontakte(filter: { status?: string; kanal?: string; q?: string }): Promise<Kontaktliste> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filter)) if (v) params = params.set(k, v);
    return firstValueFrom(this.http.get<Kontaktliste>('/api/kundenservice/kontakte', { params }));
  }

  kontakt(id: string): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.get<Kontaktdetail>(`/api/kundenservice/kontakte/${encodeURIComponent(id)}`));
  }

  kontaktErfassen(daten: NeuerKontakt): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.post<Kontaktdetail>('/api/kundenservice/kontakte', daten));
  }

  private aktion(id: string, pfad: string, daten: object = {}): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.post<Kontaktdetail>(`/api/kundenservice/kontakte/${encodeURIComponent(id)}/${pfad}`, daten));
  }

  zuordnen(id: string, kundenId: string, vorgangId?: string | null): Promise<Kontaktdetail> {
    return this.aktion(id, 'zuordnung', vorgangId === undefined ? { kundenId } : { kundenId, vorgangId: vorgangId ?? '' });
  }

  /** Über den KI-Vorschlag entscheiden */
  kiEntscheiden(id: string, d: { entscheidung: Exclude<KiStatus, 'OFFEN'>; anliegen?: string; grund?: string }): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.post<Kontaktdetail>(`/api/kundenservice/kontakte/${encodeURIComponent(id)}/ki`, d));
  }

  anliegen(id: string, anliegen: string): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.put<Kontaktdetail>(`/api/kundenservice/kontakte/${encodeURIComponent(id)}/anliegen`, { anliegen }));
  }

  notiz(id: string, text: string): Promise<Kontaktdetail> { return this.aktion(id, 'notizen', { text }); }
  weiterleiten(id: string, daten: { abteilung?: string; warteschlange?: string; text?: string }): Promise<Kontaktdetail> { return this.aktion(id, 'weiterleitung', daten); }
  status(id: string, status: 'IN_BEARBEITUNG' | 'ERLEDIGT', text?: string): Promise<Kontaktdetail> { return this.aktion(id, 'status', { status, text: text ?? '' }); }
  verknuepfen(id: string, mitId: string, alsDoppel: boolean): Promise<Kontaktdetail> { return this.aktion(id, 'verknuepfung', { mitId, alsDoppel }); }
  keinDoppel(id: string): Promise<Kontaktdetail> { return this.aktion(id, 'kein-doppel'); }
  eingangsbestaetigung(id: string): Promise<Kontaktdetail> { return this.aktion(id, 'eingangsbestaetigung'); }
  identifizieren(id: string, daten: { kundenId: string; geburtsdatum: string; plz?: string; versichertennummer?: string }): Promise<Kontaktdetail> {
    return this.aktion(id, 'identifizierung', daten);
  }
  beenden(id: string, ergebnis: 'ERLEDIGT' | 'IN_BEARBEITUNG', notiz?: string, zusatz: { loesung?: Loesung; leitfaden?: { artikelId: string; version: number; erledigt: number[] } | null } = {}): Promise<Kontaktdetail> {
    return this.aktion(id, 'ende', { ergebnis, notiz: notiz ?? '', ...(zusatz.loesung ? { loesung: zusatz.loesung } : {}), ...(zusatz.leitfaden ? { leitfaden: zusatz.leitfaden } : {}) });
  }

  telefonie(): Promise<Telefonie> {
    return firstValueFrom(this.http.get<Telefonie>('/api/kundenservice/telefonie'));
  }

  annehmen(warteschlange?: string): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.post<Kontaktdetail>('/api/kundenservice/telefonie/annehmen', warteschlange ? { warteschlange } : {}));
  }

  anrufSimulieren(rufnummer: string, warteschlange: string): Promise<Telefonie> {
    return firstValueFrom(this.http.post<Telefonie>('/api/kundenservice/demo/anruf', { rufnummer, warteschlange }));
  }

  eingangSimulieren(kanal: string, beispiel?: string): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.post<Kontaktdetail>('/api/kundenservice/demo/eingang', beispiel ? { kanal, beispiel } : { kanal }));
  }

  dokumentHochladen(id: string, datei: File): Promise<Kontaktdetail> {
    const form = new FormData();
    form.append('datei', datei, datei.name);
    return firstValueFrom(this.http.post<Kontaktdetail>(`/api/kundenservice/kontakte/${encodeURIComponent(id)}/dokumente`, form));
  }

  dokumentInhalt(id: string, dokumentId: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`/api/kundenservice/kontakte/${encodeURIComponent(id)}/dokumente/${encodeURIComponent(dokumentId)}/inhalt`, { responseType: 'blob' }));
  }

  dokumentTyp(id: string, dokumentId: string, d: { entscheidung: Exclude<KiStatus, 'OFFEN'>; typ?: string; grund?: string }): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.post<Kontaktdetail>(`/api/kundenservice/kontakte/${encodeURIComponent(id)}/dokumente/${encodeURIComponent(dokumentId)}/ki`, d));
  }

  dokumentAngabe(id: string, dokumentId: string, feld: string, d: { entscheidung: Exclude<KiStatus, 'OFFEN'>; wert?: string }): Promise<Kontaktdetail> {
    return firstValueFrom(this.http.post<Kontaktdetail>(
      `/api/kundenservice/kontakte/${encodeURIComponent(id)}/dokumente/${encodeURIComponent(dokumentId)}/angaben/${encodeURIComponent(feld)}`, d));
  }

  statistik(tage: number): Promise<Kontaktstatistik> {
    return firstValueFrom(this.http.get<Kontaktstatistik>('/api/kundenservice/statistik', { params: new HttpParams().set('tage', tage) }));
  }

  vorlage(kundenId: string, code: string, bezug: { vorgangId?: string; kontaktId?: string }): Promise<{ code: string; titel: string; betreff: string; text: string }> {
    let params = new HttpParams();
    if (bezug.vorgangId) params = params.set('vorgangId', bezug.vorgangId);
    if (bezug.kontaktId) params = params.set('kontaktId', bezug.kontaktId);
    return firstValueFrom(this.http.get<{ code: string; titel: string; betreff: string; text: string }>(
      `/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/vorlagen/${code}`, { params }));
  }

  /** KI-Zusammenfassung des Verlaufs einer Person; mit kontaktId ohne den gerade geöffneten Kontakt */
  zusammenfassung(kundenId: string, kontaktId?: string): Promise<Verlaufszusammenfassung> {
    return firstValueFrom(this.http.post<Verlaufszusammenfassung>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/zusammenfassung`, { kontaktId }));
  }

  zusammenfassungBewerten(kundenId: string, kiId: string, d: { entscheidung: Exclude<KiStatus, 'OFFEN'>; grund?: string }): Promise<unknown> {
    return firstValueFrom(this.http.post(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/zusammenfassung/${encodeURIComponent(kiId)}`, d));
  }

  antwortvorschlag(kontaktId: string, sprache?: string): Promise<Antwortvorschlag> {
    return firstValueFrom(this.http.post<Antwortvorschlag>(`/api/kundenservice/kontakte/${encodeURIComponent(kontaktId)}/antwortvorschlag`, sprache ? { sprache } : {}));
  }

  antwortVerwerfen(kontaktId: string, kiId: string, grund?: string): Promise<unknown> {
    return firstValueFrom(this.http.post(`/api/kundenservice/kontakte/${encodeURIComponent(kontaktId)}/antwortvorschlag/${encodeURIComponent(kiId)}`, { grund }));
  }

  nachrichtSenden(kundenId: string, daten: Nachricht): Promise<{ id: string; kanal: string; an: string }> {
    return firstValueFrom(this.http.post<{ id: string; kanal: string; an: string }>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/nachrichten`, daten));
  }

  rueckrufe(alle: boolean): Promise<Rueckruf[]> {
    return firstValueFrom(this.http.get<Rueckruf[]>('/api/kundenservice/rueckrufe', { params: alle ? new HttpParams().set('alle', 'true') : undefined }));
  }

  rueckrufAnlegen(kundenId: string, daten: NeuerRueckruf): Promise<Rueckruf> {
    return firstValueFrom(this.http.post<Rueckruf>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/rueckrufe`, daten));
  }

  rueckrufVersuch(id: string, ergebnis: 'ERREICHT' | 'NICHT_ERREICHT', notiz: string): Promise<Rueckruf> {
    return firstValueFrom(this.http.post<Rueckruf>(`/api/kundenservice/rueckrufe/${encodeURIComponent(id)}/versuch`, { ergebnis, notiz }));
  }

  termintage(): Promise<string[]> {
    return firstValueFrom(this.http.get<string[]>('/api/kundenservice/termine/tage'));
  }

  terminslots(datum: string, kanal: string, filiale?: string): Promise<{ uhrzeit: string; frei: boolean }[]> {
    let params = new HttpParams().set('datum', datum).set('kanal', kanal);
    if (filiale) params = params.set('filiale', filiale);
    return firstValueFrom(this.http.get<{ uhrzeit: string; frei: boolean }[]>('/api/kundenservice/termine/slots', { params }));
  }

  terminBuchen(kundenId: string, daten: NeuerTermin): Promise<Termin> {
    return firstValueFrom(this.http.post<Termin>(`/api/kundenservice/kunden/${encodeURIComponent(kundenId)}/termine`, daten));
  }
}

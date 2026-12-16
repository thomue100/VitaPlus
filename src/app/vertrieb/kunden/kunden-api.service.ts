import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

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

export interface Kundenaufgabe { art: 'WIEDERVORLAGE' | 'TERMIN'; datum: string; text: string; zustaendig: string; hinweisId?: string; ueberfaellig: boolean }

export interface Versichertenuebersicht {
  kundenId: string;
  art: Kundenart;
  rechte: { leistungsbezug: boolean; kontaktAendern: boolean };
  bestand: { quelle: 'BESTAND' | 'VERTRIEB'; erreichbar?: boolean; aktuell: boolean; stand: string | null };
  stammdaten: KundenStammdaten | null;
  versicherung: KundenVersicherung | null;
  familie: Familienbeziehung[];
  vorgaenge: { offen: KundenVorgang[]; abgeschlossen: KundenVorgang[] };
  beschwerden: KundenVorgang[];
  kontaktverlauf: Kontakt[];
  dokumente: KundenDokument[];
  einwilligungen: KundenEinwilligung[];
  praeferenzen: { newsletter?: boolean; erinnerungVorsorge?: boolean; benachrichtigungEmail?: boolean; benachrichtigungSms?: boolean; kontaktErlaubt?: boolean; einwilligungNachweis?: string | null };
  bonus: { teilnahme: boolean; seit: string | null; punkteJahr?: number } | null;
  kampagnen: { art: string; bezeichnung: string; quelle: string; kanal: string; herkunft: string; status: string; seit: string }[];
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
  ONLINE: 'Online-Antrag', VERTRIEB: 'Vertrieb', AUSSENDIENST: 'Außendienst', EVENT: 'Veranstaltung', WEBSITE: 'Website' };
export const RICHTUNG_TEXT: Record<string, string> = { EIN: 'eingehend', AUS: 'ausgehend', BERATUNG: 'Beratung', KONTAKT: 'Kontakt', INTERN: 'intern' };
export const ART_TEXT: Record<Kundenart, string> = { VERSICHERT: 'Versicherte Person', FAMILIENVERSICHERT: 'Familienversichert', INTERESSENT: 'Interessent' };
export const VERSICHERUNGSSTATUS_TEXT: Record<string, string> = { AKTIV: 'Mitglied', GEKUENDIGT: 'Gekündigt', BEENDET: 'Beendet', BEANTRAGT: 'Beantragt',
  INTERESSENT: 'Interessent – noch kein Mitglied', MITGLIED: 'Mitglied' };
export const BEZIEHUNG_TEXT: Record<string, string> = { EHEPARTNER: 'Ehe-/Lebenspartner', KIND: 'Kind', HAUPTVERSICHERT: 'Hauptversichert', LEBENSPARTNER: 'Lebenspartner' };
export const MERKMAL_TEXT: Record<string, string> = { KUNDEN_ID: 'Kunden-ID', VERSICHERTENNUMMER: 'Versichertennummer', EMAIL: 'E-Mail-Adresse', TELEFON: 'Telefonnummer', NAME: 'Name' };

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
}

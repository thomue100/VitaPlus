import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Status im Vertriebstrichter */
export type LeadStatus = 'NEU' | 'KONTAKTIERT' | 'QUALIFIZIERT' | 'ANTRAG_LAEUFT' | 'GEWONNEN' | 'VERLOREN';
export type Ampel = 'GRUEN' | 'GELB' | 'ROT';

/** Eintrag der Lead-Historie (Statuswechsel, Kontakte, Notizen, Systemereignisse) */
export interface LeadEreignis {
  zeitpunkt: string;
  art: 'ANGELEGT' | 'STATUS' | 'KONTAKT' | 'NOTIZ' | 'WIEDERVORLAGE' | 'ANTRAG' | 'EINLADUNG' | 'SYSTEM' | 'GEAENDERT' | 'BLOCKIERT';
  von: string;
  vonStatus?: LeadStatus;
  nachStatus?: LeadStatus;
  text?: string;
}

/** Interessent im Vertrieb (GET /api/vertrieb/leads/{id}) */
export interface Lead {
  id: string;
  nummer: string;
  status: LeadStatus;
  vorname: string;
  nachname: string;
  email?: string;
  telefon?: string;
  plz?: string;
  ort?: string;
  geburtsdatum?: string;
  quelle: string;
  kanal: string;
  /** Früherer Freitext (vor dem Partnermanagement) */
  vermittler?: string;
  /** Vermittler-ID aus dem Partnermanagement (VM-…) mit Partner */
  vermittlerId?: string;
  vermittlerName?: string;
  partnerId?: string;
  partnerName?: string;
  /** Festgeschriebene Vermittlung (Vergütung) */
  vermittlung?: { id: string; status: string; statusText: string; leadStatus: string };
  empfohlenVon?: string;
  kampagne?: string;
  herkunft?: string;
  einwilligung: 'JA' | 'NEIN' | 'RECHTSGRUNDLAGE';
  einwilligungAm?: string;
  einwilligungNachweis?: string;
  rechtsgrundlage?: string;
  gebiet?: string;
  zustaendigId?: string;
  zustaendigName?: string;
  verlustgrund?: string;
  verlustText?: string;
  wiedervorlage?: { datum: string; text?: string };
  ampel?: Ampel;
  kontaktErlaubt: boolean;
  letzterKontakt?: string;
  vorgangId?: string;
  vorgangsnummer?: string;
  mitgliedAb?: string;
  versichertennummer?: string;
  einladung?: { versendetAm: string };
  notizen: { zeitpunkt: string; von: string; text: string }[];
  erstelltAm: string;
  geaendertAm: string;
  historie?: LeadEreignis[];
}

/** GET /api/vertrieb/vermittlerauswahl */
export interface VermittlerAuswahl { id: string; name: string; partnerName: string; partnerTyp: string; zulaessig: boolean; grund?: string }

export interface VertriebsPerson { id: string; name: string; rolle: string; gebiete: string[] }

/** GET /api/vertrieb/kataloge */
export interface Vertriebskataloge {
  quellen: Record<string, string>;
  kanaele: Record<string, string>;
  status: Record<LeadStatus, string>;
  verlustgruende: Record<string, string>;
  automatischeVerlustgruende: string[];
  einwilligung: Record<string, string>;
  rechtsgrundlagen: Record<string, string>;
  kontaktarten: Record<string, string>;
  gebiete: Record<string, string>;
  mitarbeitende: VertriebsPerson[];
  ich: VertriebsPerson;
  heute: string;
}

/** GET /api/vertrieb/cockpit */
export interface Cockpit {
  jeStatus: Record<LeadStatus, number>;
  zugaenge30Tage: Record<string, number>;
  gewonnen: number;
  verloren: number;
  offen: number;
  abschlussquote: number | null;
  conversionJeQuelle: Record<string, { gewonnen: number; abgeschlossen: number }>;
  wiedervorlagenUeberfaellig: number;
  ohneEinwilligung: number;
}

export interface LeadFilter {
  status?: string; quelle?: string; zustaendig?: string; gebiet?: string; von?: string; bis?: string; einwilligung?: string; suche?: string;
}

export const STATUS_REIHE: LeadStatus[] = ['NEU', 'KONTAKTIERT', 'QUALIFIZIERT', 'ANTRAG_LAEUFT', 'GEWONNEN', 'VERLOREN'];
export const AMPEL_TEXT: Record<Ampel, string> = { GRUEN: 'Wiedervorlage im Plan', GELB: 'Wiedervorlage in höchstens drei Arbeitstagen fällig', ROT: 'Wiedervorlage überfällig' };
export const ROLLEN_TEXT: Record<string, string> = { VERTRIEB: 'Vertrieb (Innendienst)', AUSSENDIENST: 'Außendienst', VERTRIEBSLEITUNG: 'Vertriebsleitung',
  PARTNERBETREUER: 'Partnerbetreuung', COMPLIANCE: 'Compliance', AUDITOR: 'Revision (Auditor)', ABRECHNUNG: 'Abrechnung',
  KUNDENBERATER: 'Kundenberatung', SERVICECENTER: 'Servicecenter', TEAMLEITER: 'Teamleitung Kundenservice', CRM_ADMINISTRATOR: 'CRM-Administration',
  WISSENSREDAKTION: 'Wissensredaktion', BESCHWERDEMANAGEMENT: 'Beschwerdemanagement', MARKETING: 'Marketing', VERTRIEBSCONTROLLING: 'Vertriebscontrolling', DATENSCHUTZ: 'Datenschutz' };

/** Schnittstelle von VitaSale (/api/vertrieb) */
@Injectable({ providedIn: 'root' })
export class VertriebApi {
  private http = inject(HttpClient);
  private katalogCache?: Promise<Vertriebskataloge>;

  kataloge(neu = false): Promise<Vertriebskataloge> {
    if (neu || !this.katalogCache) {
      this.katalogCache = firstValueFrom(this.http.get<Vertriebskataloge>('/api/vertrieb/kataloge'));
      this.katalogCache.catch(() => (this.katalogCache = undefined));
    }
    return this.katalogCache;
  }

  leads(filter: LeadFilter = {}): Promise<Lead[]> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filter)) if (v) params = params.set(k, v);
    return firstValueFrom(this.http.get<Lead[]>('/api/vertrieb/leads', { params }));
  }

  lead(id: string): Promise<Lead> {
    return firstValueFrom(this.http.get<Lead>(`/api/vertrieb/leads/${encodeURIComponent(id)}`));
  }

  anlegen(daten: Partial<Lead> & { dubletteBestaetigt?: boolean }): Promise<Lead> {
    return firstValueFrom(this.http.post<Lead>('/api/vertrieb/leads', daten));
  }

  aendern(id: string, daten: Partial<Lead> & { dubletteBestaetigt?: boolean }): Promise<Lead> {
    return firstValueFrom(this.http.put<Lead>(`/api/vertrieb/leads/${encodeURIComponent(id)}`, daten));
  }

  status(id: string, status: LeadStatus, verlustgrund?: string, verlustText?: string, text?: string): Promise<Lead> {
    return firstValueFrom(this.http.post<Lead>(`/api/vertrieb/leads/${encodeURIComponent(id)}/status`, { status, verlustgrund, verlustText, text }));
  }

  kontakt(id: string, art: string, text: string): Promise<Lead> {
    return firstValueFrom(this.http.post<Lead>(`/api/vertrieb/leads/${encodeURIComponent(id)}/kontakte`, { art, text }));
  }

  notiz(id: string, text: string): Promise<Lead> {
    return firstValueFrom(this.http.post<Lead>(`/api/vertrieb/leads/${encodeURIComponent(id)}/notizen`, { text }));
  }

  wiedervorlage(id: string, datum: string, text: string): Promise<Lead> {
    return firstValueFrom(this.http.put<Lead>(`/api/vertrieb/leads/${encodeURIComponent(id)}/wiedervorlage`, { datum, text }));
  }

  antragVerknuepfen(id: string, vorgangsnummer: string): Promise<Lead> {
    return firstValueFrom(this.http.post<Lead>(`/api/vertrieb/leads/${encodeURIComponent(id)}/antrag`, { vorgangsnummer }));
  }

  einladen(id: string): Promise<Lead> {
    return firstValueFrom(this.http.post<Lead>(`/api/vertrieb/leads/${encodeURIComponent(id)}/antrag`, { einladen: true }));
  }

  vermittlerauswahl(): Promise<VermittlerAuswahl[]> {
    return firstValueFrom(this.http.get<VermittlerAuswahl[]>('/api/vertrieb/vermittlerauswahl'));
  }

  cockpit(): Promise<Cockpit> {
    return firstValueFrom(this.http.get<Cockpit>('/api/vertrieb/cockpit'));
  }
}

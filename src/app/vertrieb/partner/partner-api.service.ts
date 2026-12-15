import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Anhang } from '../../core/models';
import { Api } from '../../core/services/api.service';

export type PartnerStatus = 'INTERESSENT' | 'REGISTRIERUNG_BEGONNEN' | 'REGISTRIERUNG_VOLLSTAENDIG' | 'PRUEFUNG_AUSSTEHEND' | 'FREIGEGEBEN' | 'AKTIV'
  | 'GESPERRT' | 'VERTRAGSBEENDIGUNG' | 'INAKTIV';

export interface Anschrift { strasse?: string; hausnummer?: string; plz?: string; ort?: string }
export interface Ansprechpartner { name: string; funktion?: string; email?: string; telefon?: string }
export interface Nachweis { dateiId: string; dateiname: string; gueltigBis?: string; erfasstAm: string; erfasstVon: string }
export interface Pruefung { vonId: string; von: string; am: string; ergebnis: 'OK' | 'MAENGEL'; bemerkung?: string }

export interface Vertrag {
  id: string;
  version: number;
  status: 'ENTWURF' | 'IN_FREIGABE' | 'FREIGEGEBEN' | 'ABGELOEST';
  beginn: string;
  ende?: string;
  kuendigungsfristMonate: number;
  verguetungsvereinbarung: string;
  aenderung?: string;
  dokumente: { dateiId: string; dateiname: string }[];
  erstelltVon: string;
  erstelltAm: string;
  freigegebenVon?: string;
  freigegebenAm?: string;
  abgelehnt?: string;
  kuendigung?: { eingang: string; zum: string; durch: 'PARTNER' | 'KASSE'; grund: string; erfasstVon: string };
}

export interface Betreuungseintrag {
  nr: number;
  zeitpunkt: string;
  art: string;
  betreff: string;
  text?: string;
  kontaktperson?: string;
  faellig?: string;
  von: string;
  erledigt: boolean;
  erledigtAm?: string;
}

export interface Protokolleintrag {
  nr: number;
  zeitpunkt: string;
  partnerId?: string;
  objekt: 'PARTNER' | 'VERMITTLER' | 'VERTRAG' | 'BETREUUNG' | 'PARTNERTYP';
  objektId?: string;
  aktion: string;
  wer: string;
  werId?: string;
  rolle?: string;
  text?: string;
  grund?: string;
  vonStatus?: PartnerStatus;
  nachStatus?: PartnerStatus;
  aenderungen?: { feld: string; vorher: unknown; nachher: unknown }[];
  hash: string;
}

export interface Vermittlung { nummer: string; status: string; statusText: string; datum: string; vermittlerId?: string }

export interface Vermittler {
  id: string;
  partnerId: string;
  name: string;
  vorname: string;
  nachname: string;
  email?: string;
  telefon?: string;
  typ: string;
  typText: string;
  anschrift?: Anschrift;
  berechtigungVon?: string;
  berechtigungBis?: string;
  status: PartnerStatus;
  statusText: string;
  nachweise: Record<string, Nachweis>;
  nachweisMaengel: string[];
  vermittlungMoeglich: boolean;
  vermittlungGesperrtGrund?: string;
  partnerName: string;
  partnerStatus: PartnerStatus;
  pruefung?: Pruefung;
  freigabe?: { von: string; am: string };
  // nur im Detail
  partnertyp?: Partnertyp;
  vermittlungen?: Vermittlung[];
  historie?: Protokolleintrag[];
  aktionen?: string[];
  darfPflegen?: boolean;
  darfFreigeben?: boolean;
}

export interface Partner {
  id: string;
  typ: string;
  typName: string;
  name: string;
  rechtsform?: string;
  kategorie?: string;
  email?: string;
  telefon?: string;
  website?: string;
  bemerkung?: string;
  anschrift?: Anschrift;
  ansprechpartner?: Ansprechpartner[];
  bank?: { kontoinhaber: string; ibanMaskiert: string; freigabeOffen?: boolean; geaendertVon?: string; geaendertAm?: string; freigegebenVon?: string; freigegebenAm?: string };
  rechnung?: { empfaenger?: string; ustId?: string; email?: string };
  betreuerId?: string;
  betreuerName?: string;
  region?: string;
  regionName?: string;
  status: PartnerStatus;
  statusText: string;
  statusVorSperre?: PartnerStatus;
  vertragsstatus: string;
  vertragsstatusText: string;
  vertragsende?: string;
  vertragsendeInTagen?: number;
  verguetungsvereinbarung?: string;
  nachweise: Record<string, Nachweis>;
  nachweisMaengel: string[];
  vermittlungMoeglich: boolean;
  vertraege: Vertrag[];
  pruefung?: Pruefung;
  freigabe?: { von: string; am: string };
  erstelltAm: string;
  // nur im Detail
  partnertyp?: Partnertyp;
  vermittler?: Vermittler[];
  betreuung?: Betreuungseintrag[];
  vermittlungen?: Vermittlung[];
  bewertung?: Bewertung;
  historie?: Protokolleintrag[];
  aktionen?: string[];
  darfPflegen?: boolean;
  darfFreigeben?: boolean;
}

export interface Bewertung {
  vermittlungen: number;
  vermittlungen12Monate: number;
  gewonnen: number;
  abgeschlossen: number;
  abschlussquote: number | null;
  stornoquote: number | null;
  beschwerden: number;
  nachweiseVollstaendig: boolean;
  stufe: 'A' | 'B' | 'C' | null;
  begruendung: string;
}

export interface Partnertyp {
  schluessel: string;
  name: string;
  beschreibung?: string;
  nachweisePartner: string[];
  nachweiseVermittler: string[];
  verguetung: boolean;
  vertragPflicht: boolean;
  rechtsformPflicht: boolean;
  maxVermittler?: number;
  aktiv: boolean;
}

export interface Partnerkataloge {
  status: Record<PartnerStatus, string>;
  aktionen: Record<string, string>;
  nachweise: Record<string, string>;
  kategorien: Record<string, string>;
  vermittlertypen: Record<string, string>;
  betreuungsarten: Record<string, string>;
  vertragsstatus: Record<string, string>;
  vertragsstatusPartner: Record<string, string>;
  regionen: Record<string, string>;
  typen: Partnertyp[];
  betreuung: { id: string; name: string; gebiete: string[] }[];
  ich: { id: string; rolle: string; name: string; gebiete: string[] };
  heute: string;
}

export interface PartnerDashboard {
  jeStatus: Record<PartnerStatus, number>;
  jeTyp: Record<string, number>;
  partnerAktiv: number;
  vermittlerAktiv: number;
  neueRegistrierungen: number;
  ausstehendeFreigaben: { art: 'PARTNER' | 'VERMITTLER' | 'VERTRAG'; id: string; name: string; partnerId: string; geprueft: boolean; geprueftVon?: string; erstelltVon?: string }[];
  vermittlungen: number;
  vermittlungen30Tage: number;
  bestaetigteMitgliedschaften: number;
  abgelehnteVermittlungen30Tage: number;
  gesperrt: { id: string; name: string }[];
  vertragsablaeufe: { id: string; name: string; ende: string; tage: number; gekuendigt: boolean }[];
  nachweisMaengel: number;
  faelligeAufgaben: { partnerId: string; partnerName: string; betreff: string; faellig: string; art: string }[];
  heute: string;
}

export interface PartnerFilter { typ?: string; status?: string; region?: string; betreuer?: string; ablaufTage?: string; suche?: string }
export interface ProtokollFilter { partner?: string; objekt?: string; aktion?: string; von?: string; bis?: string }

export const PARTNER_STATUS_REIHE: PartnerStatus[] = ['INTERESSENT', 'REGISTRIERUNG_BEGONNEN', 'REGISTRIERUNG_VOLLSTAENDIG', 'PRUEFUNG_AUSSTEHEND', 'FREIGEGEBEN', 'AKTIV',
  'GESPERRT', 'VERTRAGSBEENDIGUNG', 'INAKTIV'];

/** Schnittstelle des Partnermanagements (/api/vertrieb/partner, /vermittler, /partnertypen, /protokoll) */
@Injectable({ providedIn: 'root' })
export class PartnerApi {
  private http = inject(HttpClient);
  private api = inject(Api);
  private katalogCache?: Promise<Partnerkataloge>;

  kataloge(neu = false): Promise<Partnerkataloge> {
    if (neu || !this.katalogCache) {
      this.katalogCache = firstValueFrom(this.http.get<Partnerkataloge>('/api/vertrieb/partner/kataloge'));
      this.katalogCache.catch(() => (this.katalogCache = undefined));
    }
    return this.katalogCache;
  }

  private params(f: object) {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(f)) if (v) p = p.set(k, String(v));
    return p;
  }

  liste(f: PartnerFilter = {}): Promise<Partner[]> {
    return firstValueFrom(this.http.get<Partner[]>('/api/vertrieb/partner', { params: this.params(f) }));
  }

  partner(id: string): Promise<Partner> {
    return firstValueFrom(this.http.get<Partner>(`/api/vertrieb/partner/${encodeURIComponent(id)}`));
  }

  anlegen(d: object): Promise<Partner> {
    return firstValueFrom(this.http.post<Partner>('/api/vertrieb/partner', d));
  }

  aendern(id: string, d: object): Promise<Partner> {
    return firstValueFrom(this.http.put<Partner>(`/api/vertrieb/partner/${encodeURIComponent(id)}`, d));
  }

  aktion(id: string, d: { aktion: string; grund?: string; ergebnis?: string; bemerkung?: string }): Promise<Partner> {
    return firstValueFrom(this.http.post<Partner>(`/api/vertrieb/partner/${encodeURIComponent(id)}/status`, d));
  }

  nachweis(objekt: 'partner' | 'vermittler', id: string, d: { art: string; dateiId: string; gueltigBis?: string }): Promise<unknown> {
    return firstValueFrom(this.http.post(`/api/vertrieb/${objekt}/${encodeURIComponent(id)}/nachweise`, d));
  }

  vertrag(id: string, d: object): Promise<Partner> {
    return firstValueFrom(this.http.post<Partner>(`/api/vertrieb/partner/${encodeURIComponent(id)}/vertraege`, d));
  }

  vertragAktion(id: string, vertrag: string, d: object): Promise<Partner> {
    return firstValueFrom(this.http.post<Partner>(`/api/vertrieb/partner/${encodeURIComponent(id)}/vertraege/${encodeURIComponent(vertrag)}`, d));
  }

  betreuung(id: string, d: object): Promise<Betreuungseintrag> {
    return firstValueFrom(this.http.post<Betreuungseintrag>(`/api/vertrieb/partner/${encodeURIComponent(id)}/betreuung`, d));
  }

  erledigt(id: string, nr: number): Promise<Betreuungseintrag> {
    return firstValueFrom(this.http.post<Betreuungseintrag>(`/api/vertrieb/partner/${encodeURIComponent(id)}/betreuung/${nr}/erledigt`, {}));
  }

  vermittlerAnlegen(partnerId: string, d: object): Promise<Vermittler> {
    return firstValueFrom(this.http.post<Vermittler>(`/api/vertrieb/partner/${encodeURIComponent(partnerId)}/vermittler`, d));
  }

  vermittler(id: string): Promise<Vermittler> {
    return firstValueFrom(this.http.get<Vermittler>(`/api/vertrieb/vermittler/${encodeURIComponent(id)}`));
  }

  vermittlerAendern(id: string, d: object): Promise<Vermittler> {
    return firstValueFrom(this.http.put<Vermittler>(`/api/vertrieb/vermittler/${encodeURIComponent(id)}`, d));
  }

  vermittlerAktion(id: string, d: { aktion: string; grund?: string; ergebnis?: string; bemerkung?: string }): Promise<Vermittler> {
    return firstValueFrom(this.http.post<Vermittler>(`/api/vertrieb/vermittler/${encodeURIComponent(id)}/status`, d));
  }

  dashboard(): Promise<PartnerDashboard> {
    return firstValueFrom(this.http.get<PartnerDashboard>('/api/vertrieb/partner/dashboard'));
  }

  typen(): Promise<Partnertyp[]> {
    return firstValueFrom(this.http.get<Partnertyp[]>('/api/vertrieb/partnertypen'));
  }

  typAnlegen(d: Partial<Partnertyp>): Promise<Partnertyp> {
    return firstValueFrom(this.http.post<Partnertyp>('/api/vertrieb/partnertypen', d));
  }

  typAendern(schluessel: string, d: Partial<Partnertyp>): Promise<Partnertyp> {
    return firstValueFrom(this.http.put<Partnertyp>(`/api/vertrieb/partnertypen/${encodeURIComponent(schluessel)}`, d));
  }

  protokoll(f: ProtokollFilter = {}): Promise<Protokolleintrag[]> {
    return firstValueFrom(this.http.get<Protokolleintrag[]>('/api/vertrieb/protokoll', { params: this.params(f) }));
  }

  kettePruefen(): Promise<{ intakt: boolean; eintraege: number; fehlerAb?: number; letzterHash?: string; geprueftAm?: string }> {
    return firstValueFrom(this.http.get<{ intakt: boolean; eintraege: number; fehlerAb?: number; letzterHash?: string; geprueftAm?: string }>('/api/vertrieb/protokoll/pruefung'));
  }

  hochladen(datei: File): Promise<Anhang> {
    return this.api.hochladen<Anhang>('/api/dateien', datei);
  }

  datei(id: string): Promise<Blob> {
    return this.api.datei(`/api/dateien/${encodeURIComponent(id)}/inhalt`);
  }
}

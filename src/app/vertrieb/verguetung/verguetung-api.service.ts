import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Anhang } from '../../core/models';
import { Api } from '../../core/services/api.service';

export type VermittlungStatus = 'OFFEN' | 'KLAERUNG' | 'NICHT_ZUSTANDE_GEKOMMEN' | 'NICHT_VERGUETUNGSFAEHIG' | 'VERGUETUNGSFAEHIG' | 'GEPRUEFT' | 'FREIGEGEBEN'
  | 'ABGERECHNET' | 'STORNIERT';
export type AbrechnungStatus = 'ERSTELLT' | 'RECHNUNG_EINGEGANGEN' | 'GUTSCHRIFT_ERSTELLT' | 'GEPRUEFT' | 'ZAHLUNG_FREIGEGEBEN' | 'BEZAHLT' | 'VERRECHNET';

export interface Verlaufseintrag { zeitpunkt: string; wer: string; text: string }

/** Stand von Partner und Vermittler bei der Übermittlung (maßgeblich für die Vergütungsfähigkeit). */
export interface Stand {
  zeitpunkt: string;
  partnerStatus: string;
  vermittlerStatus: string;
  typ: string;
  typName: string;
  vermittlerTyp: string;
  klasse: string;
  vertragPflicht: boolean;
  vertragsstatus: string;
  vertragVersion?: number;
  verguetungsvereinbarung?: string;
  nachweisMaengel: string[];
  erlaubnis: boolean;
  hinweis?: string;
}

export interface Grundlage {
  stichtag: string;
  modellId: string;
  modellGueltigAb: string;
  modellBetragCent: number;
  klasse: string;
  hoechstbetragCent: number;
  herleitung: string;
  betragCent: number;
  gekappt: boolean;
  haftungMonate: number;
  haftungBis: string;
  abrechnungsweg: string;
  versichertennummer: string;
  text: string;
}

export interface Buchung {
  nr: number;
  partnerId: string;
  vermittlungId?: string;
  abrechnungId?: string;
  art: 'VERGUETUNG' | 'STORNO' | 'KORREKTUR' | 'VORTRAG';
  artText: string;
  status: 'BEANTRAGT' | 'OFFEN' | 'ABGERECHNET' | 'ABGELEHNT' | 'ENTFALLEN';
  statusText: string;
  betragCent: number;
  betrag: string;
  text: string;
  periode?: string;
  grund?: string;
  erstellt: string;
  beantragtVon?: string;
  beantragtVonId?: string;
  freigegebenVon?: string;
  ablehnungsgrund?: string;
  entfallenGrund?: string;
}

export interface Vermittlung {
  id: string;
  leadId: string;
  leadNummer?: string;
  interessent: string;
  partnerId: string;
  partnerName: string;
  vermittlerId: string;
  vermittlerName: string;
  uebermitteltAm: string;
  stand: Stand;
  herkunft: { quelle: string; kanal?: string; erfasstVon: string; leadErfasstAm?: string };
  zuordnung: 'EINDEUTIG' | 'KLAERUNG' | 'VERWORFEN';
  hinweise: string[];
  status: VermittlungStatus;
  statusText: string;
  klasseText: string;
  leadStatus: string;
  versichertennummer?: string;
  mitgliedAb?: string;
  maengel?: string[];
  grundlage?: Grundlage;
  betrag?: string;
  pruefung?: { geprueftVonId: string; geprueftVon: string; geprueftAm: string; ergebnis: string };
  freigabe?: { freigegebenVonId: string; freigegebenVon: string; freigegebenAm: string };
  korrektur?: { aktion: string; grund: string; entschiedenVon: string; entschiedenAm: string; vorherVermittler?: string; vorherVermittlerId?: string; vorherPartner?: string };
  abrechnungId?: string;
  stornoGrund?: string;
  bewertetAm?: string;
  verlauf: Verlaufseintrag[];
  buchungen?: Buchung[];
}

export interface Beleg { nummer: string; datum: string; betragCent: number; betrag: string; dateiId?: string; dateiname?: string; erfasstVon?: string; erstelltVon?: string;
  erstelltVonId?: string; geprueftVon?: string; geprueftVonId?: string; grund?: string; zurueckgewiesenVon?: string }

export interface Abrechnung {
  id: string;
  partnerId: string;
  partnerName: string;
  periode: string;
  periodeText: string;
  status: AbrechnungStatus;
  statusText: string;
  summeCent: number;
  summe: string;
  anzahl: number;
  abrechnungsweg: 'RECHNUNG' | 'GUTSCHRIFT';
  abrechnungswegText: string;
  erstelltAm: string;
  rechnung?: Beleg;
  gutschrift?: Beleg;
  zurueckgewiesen?: Beleg[];
  zahlung?: { freigegebenVon: string; freigegebenVonId: string; freigegebenAm: string; kontoinhaber: string; ibanMaskiert: string; datum?: string; gebuchtVon?: string };
  verlauf: Verlaufseintrag[];
  buchungen?: Buchung[];
  bank?: { kontoinhaber?: string; ibanMaskiert?: string; freigabeOffen?: boolean; geaendertVon?: string; geaendertAm?: string };
  partnerStatus?: string;
  partnerStatusText?: string;
}

export interface Modell {
  id: string;
  typ: string;
  typName: string;
  gueltigAb: string;
  betrag: number;
  betragText: string;
  haftungMonate: number;
  abrechnungsweg: string;
  abrechnungswegText: string;
  begruendung: string;
  status: 'BEANTRAGT' | 'FREIGEGEBEN' | 'ABGELEHNT' | 'ZURUECKGEZOGEN';
  statusText: string;
  beantragtVon: string;
  beantragtVonId: string;
  beantragtAm: string;
  freigegebenVon?: string;
  freigegebenAm?: string;
  pruefvermerk?: string;
  abgelehntVon?: string;
  ablehnungsgrund?: string;
  abgeloestDurch?: string;
}

export interface Regelwerk {
  grenzen: { jahr: number; bezugsgroesse: string; LAIE: { betrag: string; herleitung: string }; GEWERBLICH: { betrag: string; herleitung: string } }[];
  typen: { schluessel: string; name: string; klasse: string; klasseText: string; hoechstbetrag?: string; gueltig?: Modell }[];
  modelle: Modell[];
  abrechnungswege: Record<string, string>;
}

export interface Bankfreigabe { partnerId: string; partnerName: string; kontoinhaber: string; ibanMaskiert: string; geaendertVon: string; geaendertAm: string; eigeneAenderung: boolean }

export interface Kontrollen {
  auffaelligkeiten: { art: string; text: string; partnerId?: string; partnerName?: string; vermittlungen: string[] }[];
  werbebudget: { jahr: number; mitglieder: number; budget: string; laienwerber: string; anteilProzent: number; herleitung: string };
  kennzahlen: { jeStatus: Record<VermittlungStatus, number>; ausgezahlt: string; offen: string; klaerung: number; korrekturenOffen: number; modelleOffen: number;
    bankfreigabenOffen: number };
  dokumentiert: { nr: number; zeitpunkt: string; wer: string; text: string; partnerId?: string; objektId?: string }[];
}

export interface Verguetungskataloge {
  vermittlungsstatus: Record<VermittlungStatus, string>;
  abrechnungsstatus: Record<AbrechnungStatus, string>;
  buchungsarten: Record<string, string>;
  buchungsstatus: Record<string, string>;
  regelstatus: Record<string, string>;
  abrechnungswege: Record<string, string>;
  klassen: Record<string, string>;
  rolle: string;
  ich: string;
}

export interface PartnerVerguetung { vermittlungen: Vermittlung[]; buchungen: Buchung[]; abrechnungen: Abrechnung[]; offen: string }

export const AUFFAELLIGKEIT_TEXT: Record<string, string> = {
  HAEUFUNG: 'Häufung', SELBSTVERMITTLUNG: 'Kontaktdaten wie Vermittler', GLEICHE_KONTAKTDATEN: 'Gleiche Kontaktdaten', STORNOQUOTE: 'Stornoquote',
  GESPERRTE_VERSUCHE: 'Versuche über gesperrte Partner', WERBEBUDGET: 'Werbebudget',
};

const V = '/api/vertrieb/verguetung';
const e = encodeURIComponent;

/** Schnittstelle der Vergütung (/api/vertrieb/verguetung) */
@Injectable({ providedIn: 'root' })
export class VerguetungApi {
  private http = inject(HttpClient);
  private api = inject(Api);
  /** Kataloge mit der eigenen Rolle (bewusst ohne Zwischenspeicher: nach einem Wechsel der Anmeldung gilt die neue Rolle) */
  kataloge(): Promise<Verguetungskataloge> { return firstValueFrom(this.http.get<Verguetungskataloge>(`${V}/kataloge`)); }

  vermittlungen(): Promise<Vermittlung[]> { return firstValueFrom(this.http.get<Vermittlung[]>(`${V}/vermittlungen`)); }
  vermittlung(id: string): Promise<Vermittlung> { return firstValueFrom(this.http.get<Vermittlung>(`${V}/vermittlungen/${e(id)}`)); }
  aktion(id: string, d: { aktion: string; grund?: string }): Promise<Vermittlung> {
    return firstValueFrom(this.http.post<Vermittlung>(`${V}/vermittlungen/${e(id)}/aktion`, d));
  }
  zuordnung(id: string, d: { aktion: string; grund: string; vermittlerId?: string }): Promise<Vermittlung> {
    return firstValueFrom(this.http.post<Vermittlung>(`${V}/vermittlungen/${e(id)}/zuordnung`, d));
  }
  neuBewerten(id: string): Promise<Vermittlung> { return firstValueFrom(this.http.post<Vermittlung>(`${V}/vermittlungen/${e(id)}/bewerten`, {})); }

  regelwerk(): Promise<Regelwerk> { return firstValueFrom(this.http.get<Regelwerk>(`${V}/regelwerk`)); }
  modellBeantragen(d: object): Promise<Modell> { return firstValueFrom(this.http.post<Modell>(`${V}/modelle`, d)); }
  modellEntscheiden(id: string, d: { aktion: string; grund?: string }): Promise<Modell> {
    return firstValueFrom(this.http.post<Modell>(`${V}/modelle/${e(id)}/entscheidung`, d));
  }

  buchungen(): Promise<Buchung[]> { return firstValueFrom(this.http.get<Buchung[]>(`${V}/buchungen`)); }
  korrektur(d: { vermittlungId: string; betrag: string; grund: string }): Promise<Buchung> { return firstValueFrom(this.http.post<Buchung>(`${V}/korrekturen`, d)); }
  korrekturEntscheiden(nr: number, d: { aktion: string; grund?: string }): Promise<Buchung> {
    return firstValueFrom(this.http.post<Buchung>(`${V}/korrekturen/${nr}/entscheidung`, d));
  }

  abrechnungen(): Promise<Abrechnung[]> { return firstValueFrom(this.http.get<Abrechnung[]>(`${V}/abrechnungen`)); }
  abrechnung(id: string): Promise<Abrechnung> { return firstValueFrom(this.http.get<Abrechnung>(`${V}/abrechnungen/${e(id)}`)); }
  schritt(id: string, d: object): Promise<Abrechnung> { return firstValueFrom(this.http.post<Abrechnung>(`${V}/abrechnungen/${e(id)}/schritt`, d)); }
  bankfreigaben(): Promise<Bankfreigabe[]> { return firstValueFrom(this.http.get<Bankfreigabe[]>(`${V}/bankfreigaben`)); }
  bankFreigeben(partnerId: string): Promise<unknown> { return firstValueFrom(this.http.post(`${V}/bankfreigaben/${e(partnerId)}`, {})); }
  export(periode: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${V}/export`, { params: { periode }, responseType: 'blob' }));
  }

  kontrollen(): Promise<Kontrollen> { return firstValueFrom(this.http.get<Kontrollen>(`${V}/kontrollen`)); }
  kontrolleDokumentieren(d: { text: string; partnerId?: string; art?: string }): Promise<unknown> { return firstValueFrom(this.http.post(`${V}/kontrollen`, d)); }
  mitglieder(mitglieder: string): Promise<unknown> { return firstValueFrom(this.http.put(`${V}/werbebudget`, { mitglieder })); }

  fuerPartner(partnerId: string): Promise<PartnerVerguetung> {
    return firstValueFrom(this.http.get<PartnerVerguetung>(`/api/vertrieb/partner/${e(partnerId)}/verguetung`));
  }

  hochladen(datei: File): Promise<Anhang> { return this.api.hochladen<Anhang>('/api/dateien', datei); }
  datei(id: string): Promise<Blob> { return this.api.datei(`/api/dateien/${e(id)}/inhalt`); }
}

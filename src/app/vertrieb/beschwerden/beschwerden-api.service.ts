import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Vorgangsdetail, Vorgangskurz } from '../vorgaenge/vorgaenge-api.service';

/** VitaSale Modul 6: Beschwerde- und Qualitätsmanagement (/api/kundenservice/beschwerden). Beschwerden sind CRM-Vorgänge der Art BESCHWERDE. */

export interface Beschwerdekataloge {
  kataloge: {
    kategorien: Record<string, string>; ursachen: Record<string, string>; ergebnisse: Record<string, string>;
    bestaetigungswege: Record<string, string>; kanaele: Record<string, string>;
  };
  grenzen: { text: number; bestaetigungArbeitstage: number; wiederholungMonate: number; mindestAntworten: number; berichtMonate: number };
  rechte: { steuern: boolean; beschwerdemanagement: boolean };
  hinweisPersonen: string;
  hinweisBefragung: string;
}

/** Beschwerdeangaben am Vorgang (Vorgangsdetail.beschwerde). */
export interface Beschwerdeangaben {
  kategorie: string; kategorieText: string; kanal: string; kanalText: string; aufsicht: boolean; bestaetigungsfrist?: string;
  bestaetigung?: { am: string; weg: string; wegText: string; von: string; quelle?: string };
  bestaetigungUeberfaellig: boolean;
  wiederholung?: { anzahl: number; nummern: string[] };
  ursache?: string; ursacheText: string; ursacheNotiz?: string; massnahme?: string;
  loesung?: { ergebnis: string; ergebnisText: string; text: string; am: string; von: string };
  befragung?: { eingeladen: boolean; am?: string; grund?: string };
  weitergabe?: { anId: string; anName: string; am: string; von: string; notiz?: string };
  betrifftPerson: boolean; betroffenId?: string; betroffenName?: string;
  fehlt: string[];
  rechte: { aendern: boolean; betroffen: boolean; weitergeben: boolean };
}

export interface Cockpitbeschwerde extends Vorgangskurz {
  kategorieText: string; aufsicht: boolean; wiederholung: number; bestaetigt: boolean; bestaetigungsfrist: string;
  bestaetigungUeberfaellig: boolean; bestaetigungFaellig: boolean; laeuftAb: boolean; betrifftPerson: boolean; ohneKategorie: boolean; anMichWeitergegeben: boolean;
}
export interface Eingangseintrag {
  quelle: 'KONTAKT' | 'ANTRAG'; id: string; nummer?: string; eingang: string; kundenId: string; kundenName: string; kanalText: string; betreff: string; statusText: string;
}
export interface Cockpit {
  kennzahlen: Record<'offen' | 'unzugewiesen' | 'bestaetigungFaellig' | 'bestaetigungUeberfaellig' | 'antwortUeberfaellig' | 'laeuftAb' | 'eskaliert'
    | 'wiederholungen' | 'aufsicht' | 'ohneKategorie', number>;
  beschwerden: Cockpitbeschwerde[];
  weitergaben: Cockpitbeschwerde[];
  eingang: Eingangseintrag[];
}

export interface Verteilungseintrag { code: string; text: string; anzahl: number }
export interface Qualitaetsbericht {
  von: string; bis: string;
  kennzahlen: {
    eingegangen: number; abgeschlossen: number; offen: number; kontakte: number; quote: number | null; mindestKontakte: number; berechtigtQuote: number | null;
    wiederholungen: number; wiederholungsquote: number | null; aufsicht: number; eskaliert: number;
    bestaetigungInFrist: number | null; antwortInFrist: number | null; dauerArbeitstage: number | null;
  };
  monate: { monat: string; eingegangen: number; abgeschlossen: number }[];
  kategorien: { code: string; text: string; eingegangen: number; abgeschlossen: number; berechtigtQuote: number | null }[];
  kanaele: Verteilungseintrag[]; ursachen: Verteilungseintrag[]; ergebnisse: Verteilungseintrag[];
  massnahmen: { monat: string; kategorieText: string; ursacheText: string; massnahme: string; umgesetzt: boolean }[];
  zufriedenheit: {
    eingeladen: number; beantwortet: number; mindestAntworten: number; ruecklaufquote: number | null; ausreichend: boolean;
    durchschnitt?: number; zufrieden?: number; verteilung?: { sterne: number; text: string; anzahl: number }[]; texte?: { sterne: number; text: string }[];
  };
  hinweis: string;
}

export interface Beschwerdeperson {
  kundenId: string; name: string; postfach: boolean;
  fachvorgaenge: { id: string; nummer: string; typText: string; titel?: string; statusText: string }[];
  beschwerden: { nummer: string; titel: string; erstellt: string; offen: boolean }[];
}

const BASIS = '/api/kundenservice/beschwerden';

@Injectable({ providedIn: 'root' })
export class BeschwerdenApi {
  private http = inject(HttpClient);

  uebersicht(): Promise<Beschwerdekataloge> {
    return firstValueFrom(this.http.get<Beschwerdekataloge>(BASIS));
  }

  cockpit(): Promise<Cockpit> {
    return firstValueFrom(this.http.get<Cockpit>(`${BASIS}/cockpit`));
  }

  bericht(von?: string, bis?: string): Promise<Qualitaetsbericht> {
    let params = new HttpParams();
    if (von) params = params.set('von', von);
    if (bis) params = params.set('bis', bis);
    return firstValueFrom(this.http.get<Qualitaetsbericht>(`${BASIS}/bericht`, { params }));
  }

  person(kundenId: string): Promise<Beschwerdeperson> {
    return firstValueFrom(this.http.get<Beschwerdeperson>(`${BASIS}/personen/${encodeURIComponent(kundenId)}`));
  }

  aendern(id: string, d: object): Promise<Vorgangsdetail> {
    return firstValueFrom(this.http.put<Vorgangsdetail>(`${BASIS}/${encodeURIComponent(id)}`, d));
  }

  bestaetigen(id: string, weg: string): Promise<Vorgangsdetail> {
    return firstValueFrom(this.http.post<Vorgangsdetail>(`${BASIS}/${encodeURIComponent(id)}/bestaetigung`, { weg }));
  }

  loesung(id: string, d: { ergebnis: string; text: string }): Promise<Vorgangsdetail> {
    return firstValueFrom(this.http.put<Vorgangsdetail>(`${BASIS}/${encodeURIComponent(id)}/loesung`, d));
  }

  weitergeben(id: string, notiz: string): Promise<Vorgangsdetail> {
    return firstValueFrom(this.http.post<Vorgangsdetail>(`${BASIS}/${encodeURIComponent(id)}/weitergabe`, { notiz }));
  }
}

/** Monat „2026-03“ als „März 2026“ */
export function monatText(m: string, kurz = false): string {
  const [j, mo] = m.split('-').map(Number);
  return new Date(j, mo - 1, 1).toLocaleDateString('de-DE', { month: kurz ? 'short' : 'long', year: 'numeric' });
}

export function prozent(x: number | null | undefined): string {
  return x == null ? '–' : `${x.toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`;
}

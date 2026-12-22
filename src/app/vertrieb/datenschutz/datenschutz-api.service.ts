import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

const BASIS = '/api/datenschutz';

export type Aktion = 'LOESCHEN' | 'ANONYMISIEREN';
export interface Loeschregel {
  code: string; datenart: string; bereich: string; bereichName: string; modul: string; frist: string; rechtsgrundlage: string; aktion: Aktion;
  faelligHeute: number; faelligVorschau: number;
}
export interface OhneFrist { code: string; datenart: string; bereich: string; bereichName: string; modul: string; vorschlag: string; grundlage: string }
export interface Loeschlauf {
  id: string; tag: string; zeitpunkt: string; ausloeser: 'TAEGLICH' | 'MANUELL'; von?: string; summe: number;
  ergebnis: { code: string; datenart: string; aktion: Aktion; anzahl: number }[];
}
export interface Loeschkonzept {
  hinweis: string; heute: string; vorschauTage: number; regeln: Loeschregel[]; ohneFrist: OhneFrist[]; laeufe: Loeschlauf[]; rechte: { ausfuehren: boolean };
}
export type Zugriff = 'AENDERN' | 'LESEN';
export interface Datenbereich {
  code: string; name: string; daten: string; inhaltsregeln: { text: string; fundstelle: string }[];
  zugriff: Record<string, Zugriff>; endpunkte: { pfad: string; methoden: string; rollen: string[] }[];
}
export interface Massnahme { code: string; name: string; stand: 'UMGESETZT' | 'KONZEPT' | 'GEPLANT' | 'IN_ARBEIT'; text: string }
export interface Berechtigungskonzept { hinweis: string; erzeugt: string; rollen: string[]; bereiche: Datenbereich[]; endpunkte: number; massnahmen: Massnahme[] }

/** VitaSale Modul 10: Datenschutz (Löschkonzept, Berechtigungskonzept) */
@Injectable({ providedIn: 'root' })
export class DatenschutzApi {
  private http = inject(HttpClient);

  loeschkonzept(): Promise<Loeschkonzept> { return firstValueFrom(this.http.get<Loeschkonzept>(`${BASIS}/loeschkonzept`)); }
  loeschlauf(): Promise<Loeschlauf> { return firstValueFrom(this.http.post<Loeschlauf>(`${BASIS}/loeschlauf`, {})); }
  berechtigungskonzept(): Promise<Berechtigungskonzept> { return firstValueFrom(this.http.get<Berechtigungskonzept>(`${BASIS}/berechtigungskonzept`)); }
}

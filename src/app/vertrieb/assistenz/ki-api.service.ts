import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { KiStatus } from '../kunden/kunden-api.service';

/**
 * VitaSale Modul 8: KI-Assistenz (/api/assistenz). Verzeichnis der KI-Komponenten (alle, die KI nutzen), Kennzahlen je Komponente
 * (Teamleitung, CRM-Administration, Compliance, Revision), Protokoll der Vorschläge (CRM-Administration, Compliance, Revision),
 * Trainingsbeispiele und Training (nur CRM-Administration).
 */

export interface KiKomponente {
  code: string; name: string; zweck: string; verfahren: string; eingaben: string; nichtVerwendet: string; aufsicht: string;
  einstufung: string; begruendungEinstufung: string; verantwortlich: string; lernend: boolean; vorschlaege: boolean; ort: string;
  modell?: { version: number; erstellt: string; beispiele: number; korrekturen: number; guete: number };
  kennzahlen?: { vorschlaege: number; uebernommen: number; geaendert: number; abgelehnt: number; offen: number; uebernahmequote?: number };
}
export interface KiVerzeichnis {
  aufbewahrungMonate: number; kennzahlenTage: number; komponenten: KiKomponente[];
  rechte: { kennzahlen: boolean; protokoll: boolean; training: boolean };
}
export interface KiVorschlagEintrag {
  id: string; komponente: string; komponenteText: string; objektArt: string; objektId: string; erstellt: string; status: KiStatus; statusText: string;
  vorschlag: Record<string, unknown>; begruendung: string[]; modell: string;
  entscheidung?: { am: string; von: string; wert?: Record<string, unknown>; grund?: string };
}
export interface KiModellversion {
  komponente: string; version: number; erstellt: string; von: string; startbeispiele: number; korrekturen: number; beispiele: number;
  guete: number; vokabular: number; klassen: string[]; korrekturIds: string[];
}
export type BeispielStatus = 'VORGEMERKT' | 'FREIGEGEBEN' | 'VERWORFEN';
export interface Trainingsbeispiel {
  id: string; status: BeispielStatus; statusText: string; text: string; klasse: string; vorher: string; quelle: string; erstellt: string; von: string;
  entscheidung?: { am: string; von: string };
}
export interface KiModellseite {
  komponente: string; name: string; klassen: Record<string, string>; versionen: KiModellversion[]; startbeispieleJeKlasse: Record<string, number>; beispiele: Trainingsbeispiel[];
}

@Injectable({ providedIn: 'root' })
export class KiApi {
  private http = inject(HttpClient);

  verzeichnis(): Promise<KiVerzeichnis> {
    return firstValueFrom(this.http.get<KiVerzeichnis>('/api/assistenz/verzeichnis'));
  }

  vorschlaege(komponente?: string): Promise<{ vorschlaege: KiVorschlagEintrag[]; status: Record<string, string> }> {
    const params = komponente ? new HttpParams().set('komponente', komponente) : undefined;
    return firstValueFrom(this.http.get<{ vorschlaege: KiVorschlagEintrag[]; status: Record<string, string> }>('/api/assistenz/vorschlaege', { params }));
  }

  modell(komponente: string): Promise<KiModellseite> {
    return firstValueFrom(this.http.get<KiModellseite>(`/api/assistenz/modelle/${encodeURIComponent(komponente)}`));
  }

  beispielEntscheiden(id: string, d: { entscheidung: Exclude<BeispielStatus, 'VORGEMERKT'>; text?: string; klasse?: string }): Promise<Trainingsbeispiel> {
    return firstValueFrom(this.http.post<Trainingsbeispiel>(`/api/assistenz/trainingsbeispiele/${encodeURIComponent(id)}`, d));
  }

  trainieren(komponente: string): Promise<KiModellversion> {
    return firstValueFrom(this.http.post<KiModellversion>(`/api/assistenz/modelle/${encodeURIComponent(komponente)}/training`, {}));
  }
}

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

export type AnfrageArt = 'AUSKUNFT' | 'BERICHTIGUNG' | 'LOESCHUNG' | 'EINSCHRAENKUNG' | 'DATENUEBERTRAGBARKEIT' | 'WIDERSPRUCH';
export type AnfrageStatus = 'EINGEGANGEN' | 'IN_BEARBEITUNG' | 'ERLEDIGT' | 'ABGELEHNT';
export type Ampel = 'GRUEN' | 'GELB' | 'ROT';
export interface AnfrageKurz {
  id: string; kundenId: string; name: string; art: AnfrageArt; artName: string; artErkannt: boolean; kanal: string; kanalName: string;
  eingang: string; frist: string; fristUrspruenglich: string; status: AnfrageStatus; statusName: string; leistungsbezug: boolean;
  restTage?: number; ampel?: Ampel; verspaetet?: boolean; abgeschlossen?: string; quelle?: { kontaktId: string };
  identitaet?: { geprueft: boolean; art: string; am: string; von: string };
  verlaengert?: { am: string; von: string; begruendung: string; bis: string };
  ergebnis?: { ergebnis: 'UMGESETZT' | 'TEILWEISE' | 'ABGELEHNT'; begruendung: string; am: string; von: string; massnahmen: string[];
    bleibt: { bereich: string; begruendung: string }[] };
}
export interface AuskunftBereich {
  code: string; titel: string; zweck: string; rechtsgrundlage: string; empfaenger: string; speicherdauer: string; herkunft: string;
  eintraege: string[]; loeschbar: boolean; loeschhinweis: string;
}
export interface Anfrage extends AnfrageKurz {
  text: string; verlauf: { zeitpunkt: string; von: string; text: string }[]; bereiche?: AuskunftBereich[];
  rechte: { bearbeiten: boolean; verlaengern: boolean; schreiben: boolean };
}
export interface Anfragenliste {
  anfragen: AnfrageKurz[]; heute: string; warnungTage: number;
  kennzahlen: { offen: number; baldFaellig: number; ueberfaellig: number; abgeschlossenImJahr: number; verspaetetImJahr: number };
  arten: Record<AnfrageArt, string>; kanaele: Record<string, string>; identitaet: Record<string, string>; rechte: { bearbeiten: boolean };
}

export type MeldungStatus = 'OFFEN' | 'BERECHTIGT' | 'VERSTOSS';
export interface Zugriffsmeldung {
  id: string; regel: 'HAEUFUNG' | 'OHNE_ANLASS' | 'GESCHUETZT'; regelName: string; benutzerId: string; benutzer: string; rolle: string;
  tag: string; erstellt: string; zuletzt: string; status: MeldungStatus; statusName: string; erklaerung: string; anzahl: number;
  kundenId?: string; name?: string; beschreibung?: string;
  zugriffe?: { zeitpunkt: string; kundenId: string; name: string; anlass?: string }[];
  bewertung?: { ergebnis: 'BERECHTIGT' | 'VERSTOSS'; begruendung: string; am: string; von: string; art33?: boolean; hinweis?: string };
  rechte?: { bewerten: boolean };
}
export interface Schutzvermerk { kundenId: string; name: string; grund: string; grundName: string; am: string; von: string }
export interface Zugriffsliste {
  meldungen: Zugriffsmeldung[]; kennzahlen: { offen: number; verstoesseImJahr: number; berechtigtImJahr: number };
  regeln: { code: string; name: string; beschreibung: string }[]; schutzvermerke: Schutzvermerk[]; gruende: Record<string, string>;
  hinweis: string; rechte: { bewerten: boolean };
}

/** VitaSale Modul 10: Datenschutz (Anfragen von Betroffenen, auffällige Zugriffe, Löschkonzept, Berechtigungskonzept) */
@Injectable({ providedIn: 'root' })
export class DatenschutzApi {
  private http = inject(HttpClient);

  loeschkonzept(): Promise<Loeschkonzept> { return firstValueFrom(this.http.get<Loeschkonzept>(`${BASIS}/loeschkonzept`)); }
  loeschlauf(): Promise<Loeschlauf> { return firstValueFrom(this.http.post<Loeschlauf>(`${BASIS}/loeschlauf`, {})); }
  anfragen(): Promise<Anfragenliste> { return firstValueFrom(this.http.get<Anfragenliste>(`${BASIS}/anfragen`)); }
  anfrage(id: string): Promise<Anfrage> { return firstValueFrom(this.http.get<Anfrage>(`${BASIS}/anfragen/${encodeURIComponent(id)}`)); }
  anlegen(d: { kundenId: string; art: string; kanal: string; eingang: string; text: string }): Promise<Anfrage> {
    return firstValueFrom(this.http.post<Anfrage>(`${BASIS}/anfragen`, d));
  }
  schritt(id: string, schritt: 'art' | 'identitaet' | 'verlaengern' | 'abschliessen', d: object): Promise<Anfrage> {
    return firstValueFrom(this.http.post<Anfrage>(`${BASIS}/anfragen/${encodeURIComponent(id)}/${schritt}`, d));
  }
  schreiben(id: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${BASIS}/anfragen/${encodeURIComponent(id)}/schreiben`, { responseType: 'blob' }));
  }
  zugriffe(): Promise<Zugriffsliste> { return firstValueFrom(this.http.get<Zugriffsliste>(`${BASIS}/zugriffe`)); }
  zugriffsmeldung(id: string): Promise<Zugriffsmeldung> { return firstValueFrom(this.http.get<Zugriffsmeldung>(`${BASIS}/zugriffe/${encodeURIComponent(id)}`)); }
  bewerten(id: string, d: { ergebnis: string; begruendung: string; art33: boolean }): Promise<Zugriffsmeldung> {
    return firstValueFrom(this.http.post<Zugriffsmeldung>(`${BASIS}/zugriffe/${encodeURIComponent(id)}/bewertung`, d));
  }
  vermerkSetzen(d: { kundenId: string; grund: string }): Promise<Zugriffsliste> { return firstValueFrom(this.http.post<Zugriffsliste>(`${BASIS}/schutzvermerke`, d)); }
  vermerkEntfernen(kundenId: string): Promise<Zugriffsliste> {
    return firstValueFrom(this.http.delete<Zugriffsliste>(`${BASIS}/schutzvermerke/${encodeURIComponent(kundenId)}`));
  }
  berechtigungskonzept(): Promise<Berechtigungskonzept> { return firstValueFrom(this.http.get<Berechtigungskonzept>(`${BASIS}/berechtigungskonzept`)); }
}

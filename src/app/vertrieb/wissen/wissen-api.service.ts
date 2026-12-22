import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** VitaSale Modul 7: Wissensmanagement (/api/wissen). */

export type Artikelart = 'LEISTUNG' | 'PROZESS' | 'LEITFADEN' | 'ARBEITSANWEISUNG' | 'FAQ' | 'RECHT' | 'ZUSTAENDIGKEIT';
export type Fassungsstatus = 'ENTWURF' | 'ZUR_FREIGABE' | 'FREIGEGEBEN' | 'ERSETZT';
export type Artikelzustand = 'GUELTIG' | 'GEPLANT' | 'ABGELAUFEN' | 'NICHT_FREIGEGEBEN' | 'ZURUECKGEZOGEN';
export type Wissensansicht = 'GUELTIG' | 'ALLE' | 'ENTWUERFE' | 'FREIGABE' | 'PRUEFUNG' | 'MELDUNGEN' | 'ZURUECKGEZOGEN' | 'LUECKEN';

export interface Wissenskataloge {
  arten: Record<string, string>; rollen: Record<string, string>; regionen: Record<string, string>; status: Record<string, string>;
  anliegen: Record<string, string>; vorgangsarten: Record<string, string>; eigeneRegion: string;
  /** Sprachen, in denen ein Antwortbaustein zusätzlich (geprüft übersetzt) vorliegen kann */
  bausteinSprachen: Record<string, string>;
  rechte: { redaktion: boolean };
  grenzen: { titel: number; zusammenfassung: number; abschnitte: number; ueberschrift: number; abschnitt: number; schlagwoerter: number; fundstelle: number;
    hinweis: number; begruendung: number; pruefintervallMin: number; pruefintervallMax: number; pruefintervall: number; antwortbaustein: number; pruefvermerk: number; frage: number };
}

export interface Abschnitt { ueberschrift: string; text: string }
/** Fassung des Antwortbausteins in einer weiteren Sprache – vom Übersetzungsdienst geprüft, nie maschinell übersetzt. */
export interface Sprachfassung {
  sprache: string; text: string; geprueft: boolean; vermerk?: string;
  /** Prüfung für den geänderten deutschen Baustein erneut bestätigen */
  erneutBestaetigen?: boolean;
  spracheText?: string; aktuell?: boolean; demoHinweis?: string; bestaetigtAm?: string; bestaetigtVon?: string;
}
export interface RegionalerHinweis { region: string; text: string }

/** Inhalt einer Fassung, wie ihn der Editor sendet. */
export interface Fassungsinhalt {
  titel: string; zusammenfassung: string; abschnitte: Abschnitt[]; schlagwoerter: string[]; fundstelle: string; regionen: string[]; rollen: string[];
  regionaleHinweise: RegionalerHinweis[]; bezuege: { vorgangsarten: string[]; anliegen: string[] }; pruefintervallMonate: number;
  gueltigAb: string; gueltigBis: string; aenderungsgrund: string;
  /** Freigegebener Text für Antworten an Versicherte (KI-Antwortvorschläge), ohne Anrede und Gruß */
  antwortbaustein?: string;
  antwortbausteinSprachen?: Sprachfassung[];
}

export interface Fassung extends Fassungsinhalt {
  nr: number; status: Fassungsstatus; statusText: string; autor: string; erstellt: string; bearbeitet?: string[];
  eingereicht?: { am: string; von: string }; freigegeben?: { am: string; von: string }; rueckmeldungen?: { am: string; von: string; text: string }[];
  ersetztDurch?: number; basis?: number;
}

export interface Artikelkurz {
  id: string; art: Artikelart; artText: string; zustand: Artikelzustand; titel: string; zusammenfassung: string; version: number;
  regionen: string[]; rollen: string[]; gueltigAb: string; gueltigBis: string; stand?: string; neueFassungAb?: string;
  pruefungUeberfaellig: boolean; offeneMeldungen: number; veraltet: boolean; naechstePruefung?: string;
  offeneFassung?: { nr: number; status: Fassungsstatus; statusText: string; autor: string; titel: string }; gewicht?: number;
}

export interface Versionseintrag {
  nr: number; status: Fassungsstatus; statusText: string; titel: string; gueltigAb: string; gueltigBis: string; aenderungsgrund: string; autor: string;
  gilt: boolean; freigegeben?: { am: string; von: string };
}

export interface Meldung { id: string; am: string; von: string; text: string; fassung: number; offen: boolean; erledigt?: { am: string; von: string; vermerk: string } }

export interface Artikel extends Artikelkurz {
  fassung?: Fassung; angezeigtGilt?: boolean; versionen: Versionseintrag[]; meldungen: Meldung[];
  letztePruefung?: { am: string; von: string; anlass: string }; zurueckgezogen?: { am: string; von: string; grund: string };
  verlauf?: { zeitpunkt: string; text: string; von: string }[];
  rechte: { redaktion: boolean; neueFassung: boolean; bearbeiten: boolean; einreichen: boolean; freigeben: boolean; zurueckweisen: boolean; verwerfen: boolean;
    pruefen: boolean; zurueckziehen: boolean; reaktivieren: boolean; melden: boolean; vierAugen: boolean };
  geloescht?: boolean;
}

/** Fundstelle des Wissensassistenten: Abschnitt eines gültigen Artikels mit den passenden Wörtern. */
export interface Fundstelle {
  id: string; version: number; titel: string; art: Artikelart; artText: string; wert: number; fundstelle: string; woerter: string[];
  abschnitt: { nr: number; ueberschrift: string; text: string };
}
export interface Assistentenantwort { kiId: string; modell: string; treffer: Fundstelle[]; begruendung: string[]; hinweis: string }
export interface Wissensluecke { id: string; am: string; von: string; text: string; offen: boolean; erledigt?: { am: string; von: string; vermerk: string; artikel?: string } }

export interface Wissensliste { ansicht: Wissensansicht; artikel: Artikelkurz[]; zaehler?: Record<string, number> }

export const ZUSTAND_TEXT: Record<Artikelzustand, string> = { GUELTIG: 'Gültig', GEPLANT: 'Gilt erst künftig', ABGELAUFEN: 'Nicht mehr gültig',
  NICHT_FREIGEGEBEN: 'Noch nicht freigegeben', ZURUECKGEZOGEN: 'Zurückgezogen' };

/** Leerer Inhalt für einen neuen Artikel bzw. Grundlage des Editors. */
export function leererInhalt(heute: string, pruefintervall = 12): Fassungsinhalt {
  return { titel: '', zusammenfassung: '', abschnitte: [{ ueberschrift: '', text: '' }], schlagwoerter: [], fundstelle: '', regionen: [], rollen: [],
    regionaleHinweise: [], bezuege: { vorgangsarten: [], anliegen: [] }, pruefintervallMonate: pruefintervall, gueltigAb: heute, gueltigBis: '', aenderungsgrund: '',
    antwortbaustein: '', antwortbausteinSprachen: [] };
}

@Injectable({ providedIn: 'root' })
export class WissenApi {
  private http = inject(HttpClient);
  private basis = '/api/wissen';

  kataloge() {
    return firstValueFrom(this.http.get<Wissenskataloge>(`${this.basis}/kataloge`));
  }

  suche(f: { q?: string; art?: string; region?: string; ansicht?: string }) {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(f)) if (v) p = p.set(k, v);
    return firstValueFrom(this.http.get<Wissensliste>(this.basis, { params: p }));
  }

  passend(f: { vorgangsart?: string; anliegen?: string }) {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(f)) if (v) p = p.set(k, v);
    return firstValueFrom(this.http.get<Artikelkurz[]>(`${this.basis}/passend`, { params: p }));
  }

  artikel(id: string, version?: number) {
    const p = version ? new HttpParams().set('version', version) : undefined;
    return firstValueFrom(this.http.get<Artikel>(`${this.basis}/${encodeURIComponent(id)}`, { params: p }));
  }

  anlegen(art: string, inhalt: Fassungsinhalt) {
    return firstValueFrom(this.http.post<Artikel>(this.basis, { art, ...inhalt }));
  }

  neueFassung(id: string) {
    return firstValueFrom(this.http.post<Artikel>(`${this.basis}/${encodeURIComponent(id)}/fassungen`, {}));
  }

  entwurfSpeichern(id: string, inhalt: Fassungsinhalt) {
    return firstValueFrom(this.http.put<Artikel>(`${this.basis}/${encodeURIComponent(id)}/entwurf`, inhalt));
  }

  verwerfen(id: string) {
    return firstValueFrom(this.http.delete<Artikel>(`${this.basis}/${encodeURIComponent(id)}/entwurf`));
  }

  aktion(id: string, pfad: 'einreichung' | 'freigabe' | 'rueckgabe' | 'pruefung' | 'zurueckziehen' | 'reaktivieren' | 'meldungen', daten: object = {}) {
    return firstValueFrom(this.http.post<Artikel>(`${this.basis}/${encodeURIComponent(id)}/${pfad}`, daten));
  }

  meldungErledigen(id: string, meldung: string, vermerk: string) {
    return firstValueFrom(this.http.post<Artikel>(`${this.basis}/${encodeURIComponent(id)}/meldungen/${encodeURIComponent(meldung)}/erledigt`, { vermerk }));
  }

  assistent(frage: string) {
    return firstValueFrom(this.http.post<Assistentenantwort>(`${this.basis}/assistent`, { frage }));
  }

  assistentRueckmeldung(kiId: string, entscheidung: 'GEHOLFEN' | 'NICHTS_PASSENDES', artikel?: string) {
    return firstValueFrom(this.http.post<{ status: string }>(`${this.basis}/assistent/${encodeURIComponent(kiId)}`, { entscheidung, artikel }));
  }

  lueckeMelden(text: string, kiId?: string) {
    return firstValueFrom(this.http.post<Wissensluecke>(`${this.basis}/luecken`, { text, kiId }));
  }

  luecken() {
    return firstValueFrom(this.http.get<{ luecken: Wissensluecke[] }>(`${this.basis}/luecken`));
  }

  lueckeErledigen(id: string, vermerk: string, artikel: string) {
    return firstValueFrom(this.http.post<{ luecken: Wissensluecke[] }>(`${this.basis}/luecken/${encodeURIComponent(id)}/erledigt`, { vermerk, artikel: artikel || undefined }));
  }
}

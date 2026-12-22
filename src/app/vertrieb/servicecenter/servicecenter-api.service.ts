import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** VitaSale Modul 4: Servicecenter und Mitarbeiterverwaltung (/api/servicecenter). */

export type Anwesenheit = 'VERFUEGBAR' | 'NACHARBEIT' | 'PAUSE' | 'BESPRECHUNG' | 'ABWESEND';
export type Zeitraum = 'HEUTE' | '7' | '30' | '90';

export interface Ziele { slProzent: number; slSekunden: number; erstloesungZiel: number; wiederkontaktTage: number }

export interface Profil {
  id: string; name: string; email: string; rolle: string; rolleText: string; teamId: string; teamName: string; standort: string; standortText: string;
  abteilung: string; abteilungText: string; teamleitung: string; skills: string[]; sprachen: string[]; durchwahl: string; anwesenheit: Anwesenheit;
  anwesenheitText: string; anwesenheitSeit?: string; leistungsbezug: boolean; bearbeitbar: boolean; auswertbar: boolean; ich: boolean;
}

export interface Servicecenteruebersicht {
  rechte: { teamsPflegen: boolean; zielePflegen: boolean; profilePflegen: boolean; aufgabenverteilung: boolean; prognose?: boolean; bewerten: boolean; anwesenheit: boolean;
    eigeneWerte: boolean; bewertungenSehen: boolean };
  kataloge: { standorte: Record<string, string>; anwesenheit: Record<string, string>; loesungen: Record<string, string>; kriterien: Record<string, string>;
    skala: Record<string, string>; sprachen: Record<string, string>; warteschlangen: Record<string, string>; abteilungen: Record<string, string>;
    rollen: Record<string, string> };
  ziele: Ziele;
  grenzen: { mindestKontakte: number; maxTage: number; mindestTeamgroesse: number; stichprobeTage: number; aufbewahrungMonate: number };
  hinweisAuswertung: string; hinweisBewertung: string; ich?: Profil;
}

export interface Kennzahlen {
  eingegangen?: number; anrufe?: number; angenommen: number; kontakte: number; bearbeitet: number; kategorisiert: number;
  bearbeitungszeitSek: number | null; wartezeitSek?: number | null; wartezeitMaxSek?: number; servicelevel?: number | null; annahmequote?: number | null;
  erstloesungsquote: number | null; wiederkontaktquote?: number | null; servicelevelErfuellt?: boolean; erstloesungErfuellt: boolean;
  kanaele?: Record<string, number>;
}

export interface Tagesverlauf extends Kennzahlen { tag: string }

export interface Teamwert extends Partial<Kennzahlen> { id: string; name: string; standortText: string; mitglieder: number; zuKlein: boolean }

export interface Dashboard {
  zeitraum: Zeitraum; zeitraumText: string; von: string; bis: string; kennzahlen: Kennzahlen; verlauf: Tagesverlauf[]; ziele: Ziele;
  vorgaenge: { offen: number; ueberfaellig: number; unzugewiesen: number; eskaliert: number };
  warteschlangen: { code: string; text: string; wartend: number; laengsteWartezeitSek: number; verfuegbar: number }[];
  anwesenheit: Record<string, number>; teams: Teamwert[];
}

export interface Team { id: string; name: string; standort: string; standortText: string; abteilung: string; abteilungText: string; leitungId: string; leitung: string;
  mitglieder: number; aktiv: boolean }

export interface Personal { teams: Team[]; mitarbeitende: Profil[]; leitungen: { id: string; name: string }[] }

export interface Auswertung {
  id: string; name: string; selbst: boolean; von: string; bis: string; fruehestens: string; kontakte: number; mindestKontakte: number; hinweis: string;
  ausreichend: boolean; kennzahlen?: Kennzahlen; ziele?: { erstloesungZiel: number };
}

export interface Verteilungsmitglied { id: string; name: string; rolleText: string; teamName: string; anwesenheit: Anwesenheit; anwesenheitText: string;
  offen: number; ueberfaellig: number; offeneAufgaben: number; leistungsbezug: boolean }

export interface UnzugewiesenerVorgang { id: string; nummer: string; titel: string; artText: string; prioritaet: string; prioritaetText: string; abteilungText: string;
  frist?: string; ueberfaellig: boolean; kundenName?: string; leistungsbezug: boolean; eigeneAbteilung: boolean; vorschlagId?: string; vorschlag?: string }

export interface Aufgabenverteilung { mitglieder: Verteilungsmitglied[]; unzugewiesen: UnzugewiesenerVorgang[]; teams: number; abteilungen: string[] }

export interface Leitfaden { id: string; version: number; titel: string; passend: boolean; schritte: { ueberschrift: string; text: string }[] }

export interface Bewertung {
  id: string; kontaktId: string; kontaktEingang: string; kanalText: string; anliegenText: string; mitarbeiterId: string; mitarbeiter: string; bewerter: string;
  am: string; prozent?: number; staerken: string; entwicklung: string; loeschenAm: string; leitfaden?: string;
  kenntnisnahme?: { am: string; stellungnahme: string }; eigene: boolean; kannStellungNehmen: boolean;
  kriterienListe: { code: string; text: string; wert: number | null; wertText: string }[];
}

export interface Bewertungen { meine: Bewertung[]; team: Bewertung[]; hinweis: string }

export interface Stichprobenkontakt { id: string; eingang: string; kanal: string; kanalText: string; anliegenText: string; mitarbeiterId: string; mitarbeiter: string;
  loesungText: string; bewertet: boolean }

const BASIS = '/api/servicecenter';

/** Modul 8: Prognose des Serviceaufkommens */
export interface Prognosetag {
  tag: string; wochentag: string; gesamt: number; unten: number; oben: number; anrufe: number; kanaele: Record<string, number>;
  plaetzeSpitze: number; stunden: number; personen: number; ueberBesetzung: boolean;
}
export interface Prognoseerklaerung {
  code: string; name: string; niveau: number; entwicklungProzent: number; mitEntwicklung: boolean; mitSaison: boolean;
  wochentag: Record<string, number>; monat: Record<string, number>; abweichungProzent?: number;
}
export interface Planungsannahmen {
  nachbearbeitungSek: number; spitzenstundeProzent: number; produktiveStunden: number; abwesenheitProzent: number; auslastungProzent: number;
  bearbeitungMin: Record<string, number>; geaendert?: { am: string; von: string };
}
export interface Personalplanung {
  kiId: string; status: 'UEBERNOMMEN' | 'GEAENDERT' | 'ABGELEHNT'; statusText: string; am: string; von: string; grund: string; vonTag: string; bisTag: string;
  personen?: Record<string, number>; geaendert?: Record<string, number>;
}
export interface Prognose {
  stand: string; stichtag: string; von: string; bis: string; horizontTage: number; modell: string; besetzung: number; verlaufTage: number;
  tage: Prognosetag[]; kanaele: Prognoseerklaerung[]; gesamtErklaerung: Prognoseerklaerung; rueckblick: { tag: string; prognose: number; ist: number }[];
  abweichungProzent?: number; spanneUnten: number; spanneOben: number; tageUeberBesetzung: number; bearbeitungszeitTelefonSek: number; gespraechszeitSek: number;
  annahmen: Planungsannahmen; ziele: { slProzent: number; slSekunden: number }; begruendung: string[]; planung?: Personalplanung;
  rechte: { entscheiden: boolean; annahmen: boolean }; bearbeitungKanaele: Record<string, string>;
}

@Injectable({ providedIn: 'root' })
export class ServicecenterApi {
  private http = inject(HttpClient);

  uebersicht(): Promise<Servicecenteruebersicht> { return firstValueFrom(this.http.get<Servicecenteruebersicht>(BASIS)); }
  dashboard(zeitraum: Zeitraum): Promise<Dashboard> {
    return firstValueFrom(this.http.get<Dashboard>(`${BASIS}/dashboard`, { params: new HttpParams().set('zeitraum', zeitraum) }));
  }
  personal(): Promise<Personal> { return firstValueFrom(this.http.get<Personal>(`${BASIS}/personal`)); }
  teamAnlegen(d: Partial<Team>): Promise<Personal> { return firstValueFrom(this.http.post<Personal>(`${BASIS}/teams`, d)); }
  teamAendern(id: string, d: Partial<Team>): Promise<Personal> { return firstValueFrom(this.http.put<Personal>(`${BASIS}/teams/${encodeURIComponent(id)}`, d)); }
  profilAendern(id: string, d: Partial<Pick<Profil, 'teamId' | 'skills' | 'sprachen' | 'durchwahl'>>): Promise<Personal> {
    return firstValueFrom(this.http.put<Personal>(`${BASIS}/mitarbeitende/${encodeURIComponent(id)}`, d));
  }
  anwesenheit(anwesenheit: Anwesenheit): Promise<Profil> { return firstValueFrom(this.http.put<Profil>(`${BASIS}/anwesenheit`, { anwesenheit })); }
  prognose(): Promise<Prognose> { return firstValueFrom(this.http.get<Prognose>(`${BASIS}/prognose`)); }
  prognoseEntscheiden(d: { entscheidung: string; tage?: Record<string, number>; grund?: string }): Promise<Prognose> {
    return firstValueFrom(this.http.post<Prognose>(`${BASIS}/prognose/entscheidung`, d));
  }
  annahmenSetzen(a: Partial<Planungsannahmen>): Promise<Prognose> { return firstValueFrom(this.http.put<Prognose>(`${BASIS}/prognose/annahmen`, a)); }
  zieleSetzen(z: Ziele): Promise<Servicecenteruebersicht> { return firstValueFrom(this.http.put<Servicecenteruebersicht>(`${BASIS}/ziele`, z)); }
  auswertung(mitarbeiter: string, von: string, bis: string): Promise<Auswertung> {
    let p = new HttpParams();
    if (mitarbeiter) p = p.set('mitarbeiter', mitarbeiter);
    if (von) p = p.set('von', von);
    if (bis) p = p.set('bis', bis);
    return firstValueFrom(this.http.get<Auswertung>(`${BASIS}/auswertung`, { params: p }));
  }
  aufgabenverteilung(): Promise<Aufgabenverteilung> { return firstValueFrom(this.http.get<Aufgabenverteilung>(`${BASIS}/aufgabenverteilung`)); }
  leitfaeden(anliegen: string): Promise<Leitfaden[]> {
    return firstValueFrom(this.http.get<Leitfaden[]>(`${BASIS}/leitfaeden`, { params: new HttpParams().set('anliegen', anliegen ?? '') }));
  }
  bewertungen(): Promise<Bewertungen> { return firstValueFrom(this.http.get<Bewertungen>(`${BASIS}/bewertungen`)); }
  stichprobe(): Promise<Stichprobenkontakt[]> { return firstValueFrom(this.http.get<Stichprobenkontakt[]>(`${BASIS}/stichprobe`)); }
  bewerten(d: { kontaktId: string; kriterien: Record<string, number | null>; staerken: string; entwicklung: string }): Promise<Bewertung> {
    return firstValueFrom(this.http.post<Bewertung>(`${BASIS}/bewertungen`, d));
  }
  kenntnisnahme(id: string, stellungnahme: string): Promise<Bewertung> {
    return firstValueFrom(this.http.post<Bewertung>(`${BASIS}/bewertungen/${encodeURIComponent(id)}/kenntnisnahme`, { stellungnahme }));
  }
}

/** Sekunden als „4:05 min“ bzw. „35 s“; ohne Wert ein Gedankenstrich. */
export function dauerText(sek: number | null | undefined): string {
  if (sek === null || sek === undefined) return '–';
  if (sek < 60) return `${sek} s`;
  const m = Math.floor(sek / 60), s = sek % 60;
  return `${m}:${String(s).padStart(2, '0')} min`;
}

export function prozentText(p: number | null | undefined): string {
  return p === null || p === undefined ? '–' : `${p} %`;
}

export const SERVICECENTER_STIL = `
  .reiter { display: flex; gap: .25rem; flex-wrap: wrap; border-bottom: 1px solid var(--vp-rand); margin-bottom: .75rem; }
  .reiter a { padding: .4rem .75rem; text-decoration: none; color: var(--vp-text); border-bottom: 3px solid transparent; margin-bottom: -1px; }
  .reiter a[aria-current="page"] { border-color: var(--vp-primaer); font-weight: 600; color: var(--vp-primaer-dunkel); }
  .vs-tabelle th[scope=row], .vs-tabelle thead th { text-align: left; }
  .vs-tabelle thead th.zahl { text-align: right; }
  .kacheln { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: .6rem; margin-bottom: .75rem; }
  .kachel { background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .55rem .75rem; }
  .kachel .titel { font-size: .78rem; color: var(--vp-text-leise); font-weight: 600; margin: 0; }
  .kachel .wert { font-size: 1.45rem; font-weight: 700; margin: .1rem 0; font-variant-numeric: tabular-nums; }
  .kachel .unter { font-size: .78rem; color: var(--vp-text-leise); margin: 0; display: flex; align-items: center; gap: .25rem; }
  .ziel-ok { color: var(--vp-erfolg); font-weight: 600; }
  .ziel-nein { color: #7a5200; font-weight: 600; }
  .zahl { font-variant-numeric: tabular-nums; text-align: right; }
  .raster { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: .75rem; margin-bottom: .75rem; align-items: start; }
  .hinweis-dv { border-left: 4px solid var(--vp-primaer); background: var(--vp-primaer-hell); padding: .5rem .75rem; border-radius: var(--vp-radius-klein); font-size: .85rem; margin-bottom: .75rem; }
  .status-punkt { display: inline-block; width: .6rem; height: .6rem; border-radius: 50%; background: var(--vp-text-leise); margin-right: .25rem; }
  .status-punkt.VERFUEGBAR { background: var(--vp-erfolg); }
  .status-punkt.NACHARBEIT { background: #d99a00; }
  .status-punkt.PAUSE, .status-punkt.BESPRECHUNG { background: #7a8aa0; }
  .status-punkt.ABWESEND { background: var(--vp-fehler); }
`;

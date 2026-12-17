import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Beschwerdeangaben } from '../beschwerden/beschwerden-api.service';

/** VitaSale Modul 3: Vorgangs- und Fallmanagement (/api/kundenservice/vorgaenge). */

export type Prioritaet = 'NIEDRIG' | 'NORMAL' | 'HOCH' | 'DRINGEND';
export type Schritttyp = 'START' | 'BEARBEITUNG' | 'WARTET' | 'ABSCHLUSS';
export type Ansicht = 'MEINE' | 'UNZUGEWIESEN' | 'OFFEN' | 'UEBERFAELLIG' | 'ESKALIERT' | 'WIEDERVORLAGE' | 'ABGESCHLOSSEN' | 'ALLE';

export interface Vorgangsart {
  code: string; name: string; abteilung: string; workflow: string; fristArbeitstage: number; leistungsbezug: boolean; aktiv: boolean;
  rechtsgrundlage?: string; reihenfolge?: number; vorgaenge?: number;
}
export interface Workflowschritt { code: string; name: string; typ: Schritttyp; optional: boolean; offeneVorgaenge?: number; zustand?: 'ERLEDIGT' | 'AKTUELL' | 'OFFEN' }
export interface Workflow { code: string; name: string; schritte: Workflowschritt[]; reihenfolge?: number; arten?: number }
export interface Eskalationsregel {
  id: string; name: string; aktiv: boolean; bedingung: string; wert: number; stufe: number; prioritaetErhoehen: boolean; prioritaetAb?: string; arten: string[];
}
export interface Mitarbeiterin { id: string; name: string; rolle: string; leistungsbezug: boolean; nurBeschwerden?: boolean }

export interface Vorgangskataloge {
  arten: Vorgangsart[]; workflows: Workflow[]; prioritaeten: Record<string, string>; abteilungen: Record<string, string>;
  schritttypen: Record<string, string>; bedingungen: Record<string, string>; einheiten: Record<string, string>; stufen: Record<string, string>;
  mitarbeitende: Mitarbeiterin[];
  rechte: { leistungsbezug: boolean; teamleitung: boolean; konfigurieren: boolean; bearbeiten: boolean };
  grenzen: { titel: number; text: number; kommentar: number; fristArbeitstage: number; schritteMin: number; schritteMax: number };
}
export interface Konfiguration extends Vorgangskataloge { regeln: Eskalationsregel[] }

export interface Vorgangskurz {
  id: string; nummer: string; kundenId: string; kundenName: string; art: string; artText: string; titel: string; prioritaet: Prioritaet; prioritaetText: string;
  status: string; schrittText: string; schrittTyp: Schritttyp | ''; abteilung: string; abteilungText: string; bearbeiterId?: string; bearbeiter: string;
  zustaendigText: string; erstellt: string; geaendert?: string; frist?: string; fachvorgangNummer?: string; offen: boolean; leistungsbezug: boolean;
  fristPausiert: boolean; ueberfaellig: boolean; ueberfaelligArbeitstage: number; eskalationsstufe: number; eskalationOffen: boolean; hinweisOffen: boolean;
  wiedervorlage?: { datum: string; text: string; von: string }; wiedervorlageFaellig: boolean; offeneAufgaben: number; abgeschlossenAm?: string;
}
export interface Vorgangsaufgabe {
  id: string; text: string; zustaendigId?: string; zustaendig?: string; faellig?: string; angelegt: string; von: string; erledigt: boolean;
  erledigtAm?: string; erledigtVon?: string; ueberfaellig?: boolean; vorgangId?: string; nummer?: string; kundenName?: string;
}
export interface Vorgangsdokument { ref: string; name: string; datum?: string; herkunft?: string; zugeordnetAm?: string; zugeordnetVon?: string }
export interface Fachvorgang { id: string; nummer: string; typText?: string; titel?: string; statusText?: string; offen?: boolean }
export interface Eskalation { regelId: string; regel: string; stufe: number; runde: number; am: string; quittiert?: { am: string; von: string; massnahme: string } }
export interface Vorgangsdetail extends Vorgangskurz {
  beschreibung: string; workflow: string; workflowText?: string; erstelltVon: string; rechtsgrundlage?: string; grundfrist?: number;
  quelle?: { kontaktId: string; kanal: string }; fachvorgangId?: string; fachvorgang?: Fachvorgang; fachvorgaenge: Fachvorgang[];
  abschluss?: { am: string; von: string; vermerk: string }; fristManuell?: boolean; fristPausiertSeit?: string; pausiertTage?: number;
  schritte: Workflowschritt[]; weiter: string[]; zurueck: string[];
  aufgaben: Vorgangsaufgabe[]; kommentare: { zeitpunkt: string; von: string; text: string }[]; dokumente: Vorgangsdokument[];
  verfuegbareDokumente: Vorgangsdokument[]; verlauf: { zeitpunkt: string; schritt: string; text: string; von: string }[];
  eskalationen: Eskalation[]; wiedereroeffnungen: { am: string; von: string; grund: string }[];
  kontakte: { id: string; kanal: string; kanalText: string; richtung: string; eingang: string; betreff: string; statusText: string }[];
  mitarbeitende: Mitarbeiterin[];
  /** Nur bei Beschwerden (Modul 6) */
  beschwerde?: Beschwerdeangaben;
  rechte: { bearbeiten: boolean; teamleitung: boolean; fristAendern: boolean; quittieren: boolean; wiedereroeffnen: boolean };
}
export interface Vorgangsliste { ansicht: Ansicht; vorgaenge: Vorgangskurz[]; zaehler: Record<Ansicht, number>; aufgaben: Vorgangsaufgabe[] }
export interface NeuerVorgang {
  kundenId: string; art: string; titel: string; beschreibung: string; prioritaet: Prioritaet; abteilung: string; bearbeiterId: string;
  fachvorgangId: string; kontaktId: string;
  /** Beschwerden: Kategorie, Eingangskanal, über die Aufsichtsbehörde */
  kategorie?: string; kanal?: string; aufsicht?: boolean;
}
export interface VorgangFilter { ansicht?: string; art?: string; prioritaet?: string; abteilung?: string; bearbeiter?: string; q?: string }

const BASIS = '/api/kundenservice/vorgaenge';

@Injectable({ providedIn: 'root' })
export class VorgaengeApi {
  private http = inject(HttpClient);

  kataloge(): Promise<Vorgangskataloge> {
    return firstValueFrom(this.http.get<Vorgangskataloge>(`${BASIS}/kataloge`));
  }

  liste(f: VorgangFilter): Promise<Vorgangsliste> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(f)) if (v) params = params.set(k, v);
    return firstValueFrom(this.http.get<Vorgangsliste>(BASIS, { params }));
  }

  detail(id: string): Promise<Vorgangsdetail> {
    return firstValueFrom(this.http.get<Vorgangsdetail>(`${BASIS}/${encodeURIComponent(id)}`));
  }

  anlegen(d: Partial<NeuerVorgang>): Promise<Vorgangsdetail> {
    return firstValueFrom(this.http.post<Vorgangsdetail>(BASIS, d));
  }

  /** Aktionen am Vorgang: schritt, zustaendigkeit, prioritaet, frist, aufgaben, kommentare, dokumente, abschluss, wiedereroeffnung, eskalation/quittung */
  aktion(id: string, pfad: string, d: object = {}): Promise<Vorgangsdetail> {
    return firstValueFrom(this.http.post<Vorgangsdetail>(`${BASIS}/${encodeURIComponent(id)}/${pfad}`, d));
  }

  setzen(id: string, pfad: 'wiedervorlage' | 'fachvorgang', d: object): Promise<Vorgangsdetail> {
    return firstValueFrom(this.http.put<Vorgangsdetail>(`${BASIS}/${encodeURIComponent(id)}/${pfad}`, d));
  }

  konfiguration(): Promise<Konfiguration> {
    return firstValueFrom(this.http.get<Konfiguration>(`${BASIS}/konfiguration`));
  }

  artSpeichern(code: string, d: Partial<Vorgangsart>): Promise<Konfiguration> {
    return firstValueFrom(this.http.put<Konfiguration>(`${BASIS}/konfiguration/arten/${encodeURIComponent(code)}`, d));
  }

  workflowSpeichern(code: string, d: Pick<Workflow, 'name' | 'schritte'>): Promise<Konfiguration> {
    return firstValueFrom(this.http.put<Konfiguration>(`${BASIS}/konfiguration/workflows/${encodeURIComponent(code)}`, d));
  }

  regelSpeichern(id: string | null, d: Partial<Eskalationsregel>): Promise<Konfiguration> {
    return firstValueFrom(id ? this.http.put<Konfiguration>(`${BASIS}/konfiguration/regeln/${encodeURIComponent(id)}`, d)
      : this.http.post<Konfiguration>(`${BASIS}/konfiguration/regeln`, d));
  }

  regelLoeschen(id: string): Promise<Konfiguration> {
    return firstValueFrom(this.http.delete<Konfiguration>(`${BASIS}/konfiguration/regeln/${encodeURIComponent(id)}`));
  }
}

/** Darstellung von Frist, Eskalation und Wartezustand – gleich in Arbeitskorb, Detail und Übersicht. */
export function fristText(v: Pick<Vorgangskurz, 'offen' | 'frist' | 'fristPausiert' | 'ueberfaellig' | 'ueberfaelligArbeitstage'>): string {
  if (!v.offen || !v.frist) return '';
  if (v.fristPausiert) return 'ruht (wartet)';
  if (v.ueberfaellig) return v.ueberfaelligArbeitstage ? `überfällig seit ${v.ueberfaelligArbeitstage} Arbeitstag${v.ueberfaelligArbeitstage === 1 ? '' : 'en'}` : 'überfällig';
  return '';
}

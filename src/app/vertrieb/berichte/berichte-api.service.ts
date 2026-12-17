import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/**
 * VitaSale Modul 9: Reporting (/api/berichte). Vertriebscontrolling sieht alle Berichte, Fachrollen ihre. Zellen mit 1–4 Fällen
 * liefert der Server ohne Wert („< 5“); der Drill-down endet beim Aggregat.
 */

export type Einheit = 'ANZAHL' | 'PROZENT' | 'DEZIMAL' | 'EURO' | 'TAGE' | 'SEKUNDEN' | 'STERNE';

export interface Merkmal { code: string; titel: string; organisation: boolean }
export interface Berichtsbeschreibung {
  code: string; titel: string; bereich: string; beschreibung: string; hinweis?: string; maxTage?: number;
  kennzahlen: { code: string; titel: string; einheit: Einheit; mindest?: string }[];
  merkmale: Merkmal[];
}
export interface Katalog {
  berichte: Berichtsbeschreibung[]; zeitraeume: Record<string, string>; rhythmen: Record<string, string>;
  kleinzahl: number; maxTage: number; maxKacheln: number; heute: string; alle: boolean;
}

/** Wert einer Zelle: Zahl oder Grund (KLEINZAHL „< 5“, MINDEST, KEINE_DATEN, NICHT_ANWENDBAR „–“) */
export interface Wert { wert: number | null; grund?: 'KLEINZAHL' | 'MINDEST' | 'KEINE_DATEN' | 'NICHT_ANWENDBAR'; text?: string }
export type Art = 'SUMME' | 'QUOTE' | 'DIFFERENZ' | 'KUMULIERT' | 'TAGESMITTEL';
export interface Kennzahlwert extends Wert { code: string; titel: string; einheit: Einheit; art: Art; vorher: number | null }
/** label: Tag, Kalenderwoche oder Monat; text: Grund ohne Wert (z. B. „< 5“) */
export interface Punkt extends Wert { von: string; bis: string; label: string }
export interface Zeile { wert: string; werte: Record<string, Wert>; anteil?: number; ausgeblendet: boolean }

export interface Auswertung {
  bericht: Berichtsbeschreibung;
  zeitraum: { code: string; titel: string; von: string; bis: string; text: string; vorherVon: string; vorherBis: string; vorherText: string };
  stand: string;
  filter: Record<string, string>;
  filterwerte: Record<string, string[]>;
  kennzahlen: Kennzahlwert[];
  zeitreihe: { kennzahl: string; titel: string; einheit: Einheit; raster: 'TAG' | 'WOCHE' | 'MONAT'; punkte: Punkt[] };
  aufschluesselung?: { merkmal: string; titel: string; weiter?: string; anteilVon?: string; zeilen: Zeile[] };
  hinweise: string[];
}

export interface Abfrage { zeitraum: string; von?: string; bis?: string; filter: Record<string, string>; nach?: string }

export interface Kachel extends Kennzahlwert { bericht: string; berichtTitel: string; kennzahl: string; punkte: Punkt[] }
export interface Dashboard {
  zeitraum: string; zeitraumTitel: string; zeitraumText: string; vorherText: string; standard: boolean; kacheln: Kachel[];
  auswahl: { bericht: string; titel: string; kennzahlen: { code: string; titel: string }[] }[];
}

export interface Abo {
  id: string; bericht: string; berichtTitel: string; rhythmus: string; rhythmusText: string; filter: Record<string, string>;
  angelegt: string; naechsterLauf: string; letzterLauf?: string; aktiv: boolean; angehalten?: string;
}
export interface Stand {
  id: string; aboId: string; bericht: string; berichtTitel: string; rhythmus: string; rhythmusText: string; von: string; bis: string;
  zeitraumText: string; erstellt: string; filter: Record<string, string>; ergebnis?: Auswertung;
}

const B = '/api/berichte';

@Injectable({ providedIn: 'root' })
export class BerichteApi {
  private http = inject(HttpClient);

  private params(a: Abfrage): HttpParams {
    let p = new HttpParams().set('zeitraum', a.zeitraum);
    if (a.zeitraum === 'FREI') p = p.set('von', a.von ?? '').set('bis', a.bis ?? '');
    for (const [k, v] of Object.entries(a.filter)) p = p.append('filter', `${k}:${v}`);
    if (a.nach) p = p.set('nach', a.nach);
    return p;
  }

  katalog(): Promise<Katalog> { return firstValueFrom(this.http.get<Katalog>(B)); }
  auswertung(code: string, a: Abfrage): Promise<Auswertung> { return firstValueFrom(this.http.get<Auswertung>(`${B}/${code}`, { params: this.params(a) })); }
  export(code: string, a: Abfrage): Promise<Blob> { return firstValueFrom(this.http.get(`${B}/${code}/export`, { params: this.params(a), responseType: 'blob' })); }

  dashboard(): Promise<Dashboard> { return firstValueFrom(this.http.get<Dashboard>(`${B}/dashboard`)); }
  dashboardSpeichern(d: { zeitraum: string; kacheln: { bericht: string; kennzahl: string }[] }): Promise<Dashboard> {
    return firstValueFrom(this.http.put<Dashboard>(`${B}/dashboard`, d));
  }
  dashboardZuruecksetzen(): Promise<Dashboard> { return firstValueFrom(this.http.delete<Dashboard>(`${B}/dashboard`)); }

  abos(): Promise<Abo[]> { return firstValueFrom(this.http.get<Abo[]>(`${B}/abos`)); }
  aboAnlegen(d: { bericht: string; rhythmus: string; filter: Record<string, string> }): Promise<Abo> { return firstValueFrom(this.http.post<Abo>(`${B}/abos`, d)); }
  aboLoeschen(id: string): Promise<unknown> { return firstValueFrom(this.http.delete(`${B}/abos/${id}`)); }
  aboJetzt(id: string): Promise<Stand> { return firstValueFrom(this.http.post<Stand>(`${B}/abos/${id}/lauf`, null)); }

  ablage(): Promise<Stand[]> { return firstValueFrom(this.http.get<Stand[]>(`${B}/ablage`)); }
  stand(id: string): Promise<Stand> { return firstValueFrom(this.http.get<Stand>(`${B}/ablage/${id}`)); }
  standExport(id: string): Promise<Blob> { return firstValueFrom(this.http.get(`${B}/ablage/${id}/export`, { responseType: 'blob' })); }
}

const ZAHL = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const DEZ = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const EUR = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

/** Zahl nach Einheit (deutsch), ohne Wert der Grund („< 5“, „–“, „erst ab …“) */
export function wertText(w: Wert | null | undefined, einheit: Einheit): string {
  if (!w) return '–';
  if (w.wert == null) return w.text ?? '–';
  return zahlText(w.wert, einheit);
}

export function zahlText(x: number, einheit: Einheit): string {
  switch (einheit) {
    case 'PROZENT': return DEZ.format(x) + ' %';
    case 'EURO': return EUR.format(x);
    case 'TAGE': return DEZ.format(x) + ' Tage';
    case 'SEKUNDEN': return ZAHL.format(x) + ' s';
    case 'STERNE': return DEZ.format(x) + ' von 5';
    case 'DEZIMAL': return DEZ.format(x);
    default: return ZAHL.format(x);
  }
}

/** Veränderung zum Vorzeitraum: Prozentpunkte bei Quoten, sonst relativ */
export function veraenderung(k: { wert: number | null; vorher: number | null; einheit: Einheit; art?: Art }): { text: string; richtung: 'hoch' | 'runter' | 'gleich' } | null {
  if (k.wert == null || k.vorher == null) return null;
  const d = k.wert - k.vorher;
  const richtung = Math.abs(d) < 1e-9 ? 'gleich' : d > 0 ? 'hoch' : 'runter';
  const vz = d > 0 ? '+' : d < 0 ? '−' : '±';
  if (k.einheit === 'PROZENT') return { text: `${vz}${DEZ.format(Math.abs(d))} Prozentpunkte`, richtung };
  if (k.vorher === 0 || k.art === 'DIFFERENZ') return { text: `${vz}${zahlText(Math.abs(d), k.einheit)}`, richtung };
  return { text: `${vz}${DEZ.format(Math.abs(d / k.vorher) * 100)} %`, richtung };
}

/** Säulen einer Zeitreihe (viewBox-Koordinaten); ausgeblendete Werte als flache Marke */
export function saeulen(punkte: Punkt[], breite: number, hoehe: number, links: number, oben: number, unten: number) {
  const max = Math.max(0, ...punkte.map(p => p.wert ?? 0));
  const skala = schoenesMaximum(max);
  const y = (w: number) => oben + (hoehe - oben - unten) * (1 - w / skala);
  const n = Math.max(1, punkte.length);
  const schritt = (breite - links - 4) / n;
  const w = Math.max(2, Math.min(36, schritt - Math.max(2, schritt * 0.25)));
  const gitter = [0, skala / 2, skala].map(g => ({ wert: g, y: y(g) }));
  const jedes = Math.max(1, Math.ceil(n / 12));
  const s = punkte.map((p, i) => {
    const x = links + 4 + i * schritt + (schritt - w) / 2;
    const v = p.wert ?? 0;
    return { p, x, w, y: y(v), h: Math.max(p.wert == null ? 0 : 1, y(0) - y(v)), leer: p.wert == null, beschriften: i % jedes === 0 };
  });
  return { gitter, saeulen: s, null: y(0) };
}

function schoenesMaximum(m: number): number {
  if (m <= 0) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(m)));
  for (const f of [1, 2, 2.5, 5, 10]) if (m <= f * e) return f * e;
  return 10 * e;
}

/** Achsenbeschriftung kompakt */
export function achsText(x: number, einheit: Einheit): string {
  if (einheit === 'PROZENT') return ZAHL.format(x) + ' %';
  if (einheit === 'EURO') return x >= 1000 ? ZAHL.format(x / 1000) + ' T€' : ZAHL.format(x) + ' €';
  return x >= 10000 ? ZAHL.format(x / 1000) + ' T' : new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(x);
}

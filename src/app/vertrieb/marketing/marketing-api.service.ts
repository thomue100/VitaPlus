import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** VitaSale Modul 5: Marketing Automation und Mitgliederbindung (/api/marketing). Compliance gibt Kampagnen und Strecken frei. */

export type Zweck = 'WERBUNG' | 'INFORMATION' | 'BEFRAGUNG';
export type Kanal = 'EMAIL' | 'PUSH' | 'BRIEF';
export type Kampagnenstatus = 'ENTWURF' | 'EINGEREICHT' | 'ZURUECKGEGEBEN' | 'FREIGEGEBEN' | 'VERSANDT' | 'ABGEBROCHEN';
export type Streckenstatus = 'ENTWURF' | 'EINGEREICHT' | 'ZURUECKGEGEBEN' | 'AKTIV' | 'PAUSIERT';

/** Zielgruppe nur aus zulässigen Stammdaten – andere Kriterien weist der Server ab. */
export interface Zielgruppe {
  personenkreis: 'VERSICHERTE' | 'INTERESSENTEN';
  alterVon?: number; alterBis?: number; neuMitgliedMonate?: number; mitKindern?: boolean;
  beschaeftigung?: string[]; bundeslaender?: string[]; bonus?: 'TEILNEHMER' | 'KEINE_TEILNAHME';
}

export interface Marketingkataloge {
  zwecke: Record<string, string>; kanaele: Record<string, string>; personenkreise: Record<string, string>; beschaeftigung: Record<string, string>;
  bonus: Record<string, string>; bundeslaender: Record<string, string>; zielaktionen: Record<string, string>; linkziele: Record<string, string>;
  status: Record<string, string>; streckenstatus: Record<string, string>; ausloeser: Record<string, string>;
  ausschlussgruende: Record<string, string>; platzhalter: string[];
  zielgruppen: { code: string; name: string; kriterien: Zielgruppe }[];
  maxKontakte: number; kontaktTage: number; minAuswertung: number; minAntworten: number; aufbewahrungMonate: number;
}

export interface Inhalt {
  zweck: Zweck; kanal: Kanal; betreff: string; text: string; linkZiel?: string; linkText?: string; frage?: string;
}

export interface Vorschau { treffer: number; erreichbar: number; ausgeschlossen: Record<string, number> }

export interface Wer { id: string; name: string; am: string }
export interface Verlaufseintrag { am: string; aktion: string; von: string; text?: string }

export interface Auswertung {
  empfaenger: number; mindestens: number; zuWenige?: boolean;
  zugestellt?: number; geklickt?: number; klickquote?: number; abmeldungen?: number; abmeldequote?: number; zielaktionen?: number; zielquote?: number;
  befragung?: { antworten: number; mindestens: number; zuWenige?: boolean; verteilung?: number[]; durchschnitt?: number; texte?: string[] };
}

export interface Kampagne extends Inhalt {
  id: string; name: string; ziel?: string; status: Kampagnenstatus; zielaktion: string; geplantAm?: string; vorlageId?: string;
  zielgruppe: Zielgruppe;
  angelegt: Wer; eingereicht?: Wer; freigabe?: Wer & { text?: string }; rueckgabe?: Wer & { grund: string };
  versand?: { am: string; empfaenger: number; treffer: number; ausgeschlossen: Record<string, number> };
  verlauf: Verlaufseintrag[];
  vorschau?: Vorschau; auswertung?: Auswertung;
}

export interface Vorlage extends Inhalt { id: string; name: string; aktiv: boolean; geaendert: Wer }

export interface Streckenschritt { tag: number; vorlageId: string; vorlageName?: string; kanal?: Kanal; zweck?: Zweck; auswertung?: Auswertung }
export interface Strecke {
  id: string; name: string; ausloeser: string; status: Streckenstatus; aktivSeit?: string; schritte: Streckenschritt[];
  angelegt: Wer; eingereicht?: Wer; freigabe?: Wer & { text?: string }; rueckgabe?: Wer & { grund: string };
  eingereichterInhalt?: (Inhalt & { tag: number; vorlageName: string })[]; freigegebenerInhalt?: (Inhalt & { tag: number; vorlageName: string })[];
  verlauf: Verlaufseintrag[];
}

export interface Einwilligungsuebersicht {
  versicherte: number; mitKonto: number; einwilligungen: Record<string, number>; widersprueche: number;
  interessenten: number; interessentenMitEinwilligung: number; abmeldungen90Tage: Record<string, number>;
}

/** Was hinter einem Kampagnenlink steht (öffentlich, ohne Personenangaben) */
export interface Kampagnenlink {
  name: string; zweck: Zweck; kanal: Kanal; kanalText: string; abgemeldet: boolean; abmeldeText: string; beantwortet: boolean; frage?: string;
}

const BASIS = '/api/marketing';

@Injectable({ providedIn: 'root' })
export class MarketingApi {
  private http = inject(HttpClient);
  private katalogCache?: Promise<Marketingkataloge>;

  kataloge(): Promise<Marketingkataloge> {
    this.katalogCache ??= firstValueFrom(this.http.get<Marketingkataloge>(`${BASIS}/kataloge`)).catch(e => { this.katalogCache = undefined; throw e; });
    return this.katalogCache;
  }
  vorschau(zweck: string, kanal: string, zielgruppe: Zielgruppe) {
    return firstValueFrom(this.http.post<Vorschau>(`${BASIS}/vorschau`, { zweck, kanal, zielgruppe }));
  }
  einwilligungen() { return firstValueFrom(this.http.get<Einwilligungsuebersicht>(`${BASIS}/einwilligungen`)); }

  kampagnen() { return firstValueFrom(this.http.get<Kampagne[]>(`${BASIS}/kampagnen`)); }
  kampagne(id: string) { return firstValueFrom(this.http.get<Kampagne>(`${BASIS}/kampagnen/${encodeURIComponent(id)}`)); }
  anlegen(d: object) { return firstValueFrom(this.http.post<Kampagne>(`${BASIS}/kampagnen`, d)); }
  aendern(id: string, d: object) { return firstValueFrom(this.http.put<Kampagne>(`${BASIS}/kampagnen/${encodeURIComponent(id)}`, d)); }
  aktion(id: string, aktion: 'einreichung' | 'versand' | 'abbruch' | 'freigabe' | 'rueckgabe', body: object | null = null) {
    return firstValueFrom(this.http.post<Kampagne>(`${BASIS}/kampagnen/${encodeURIComponent(id)}/${aktion}`, body));
  }

  vorlagen() { return firstValueFrom(this.http.get<Vorlage[]>(`${BASIS}/vorlagen`)); }
  vorlageSpeichern(id: string | null, d: object) {
    return firstValueFrom(id ? this.http.put<Vorlage>(`${BASIS}/vorlagen/${encodeURIComponent(id)}`, d) : this.http.post<Vorlage>(`${BASIS}/vorlagen`, d));
  }

  strecken() { return firstValueFrom(this.http.get<Strecke[]>(`${BASIS}/strecken`)); }
  streckeSpeichern(id: string | null, d: object) {
    return firstValueFrom(id ? this.http.put<Strecke>(`${BASIS}/strecken/${encodeURIComponent(id)}`, d) : this.http.post<Strecke>(`${BASIS}/strecken`, d));
  }
  streckenaktion(id: string, aktion: 'einreichung' | 'freigabe' | 'rueckgabe' | 'pause' | 'fortsetzung', body: object | null = null) {
    return firstValueFrom(this.http.post<Strecke>(`${BASIS}/strecken/${encodeURIComponent(id)}/${aktion}`, body));
  }

  /** Widerspruch gegen Informationen im Auftrag der Person (Kundenservice) */
  widerspruchSetzen(kundenId: string, widerspruch: boolean) {
    return firstValueFrom(this.http.put<{ widerspruch: boolean }>(`${BASIS}/personen/${encodeURIComponent(kundenId)}/widerspruch`, { widerspruch }));
  }
}

/** Kampagnenlink und eigener Widerspruch (öffentlich bzw. Online-Geschäftsstelle) */
@Injectable({ providedIn: 'root' })
export class KampagnenlinkApi {
  private http = inject(HttpClient);
  link(token: string) { return firstValueFrom(this.http.get<Kampagnenlink>(`/api/oeffentlich/marketing/${encodeURIComponent(token)}`)); }
  klick(token: string) { return firstValueFrom(this.http.post<{ ziel: string }>(`/api/oeffentlich/marketing/${encodeURIComponent(token)}/klick`, null)); }
  abmelden(token: string) { return firstValueFrom(this.http.post<Kampagnenlink>(`/api/oeffentlich/marketing/${encodeURIComponent(token)}/abmeldung`, null)); }
  antworten(token: string, sterne: number, text: string) {
    return firstValueFrom(this.http.post<Kampagnenlink>(`/api/oeffentlich/marketing/${encodeURIComponent(token)}/antwort`, { sterne, text }));
  }
  meinWiderspruch() { return firstValueFrom(this.http.get<{ widerspruch: boolean }>(`${BASIS}/mein-widerspruch`)); }
  meinWiderspruchSetzen(widerspruch: boolean) { return firstValueFrom(this.http.put<{ widerspruch: boolean }>(`${BASIS}/mein-widerspruch`, { widerspruch })); }
}

/** Ausschlussgründe in der Reihenfolge des Katalogs (jsonb ordnet Schlüssel um), nur vorhandene */
export function gruende(m: Record<string, number> | undefined, k: Marketingkataloge | null): [string, number][] {
  if (!m) return [];
  const reihenfolge = Object.keys(k?.ausschlussgruende ?? m);
  return reihenfolge.filter(g => (m[g] ?? 0) > 0).map(g => [k?.ausschlussgruende?.[g] ?? g, m[g]]);
}

/** Kurztext einer Zielgruppe für Listen und Detail */
export function zielgruppeText(z: Zielgruppe, k: Marketingkataloge | null): string {
  const t: string[] = [k?.personenkreise[z.personenkreis] ?? z.personenkreis];
  if (z.alterVon != null || z.alterBis != null) t.push(z.alterVon != null && z.alterBis != null ? `${z.alterVon}–${z.alterBis} Jahre` : z.alterVon != null ? `ab ${z.alterVon} Jahren` : `bis ${z.alterBis} Jahre`);
  if (z.neuMitgliedMonate) t.push(`Mitglied seit höchstens ${z.neuMitgliedMonate} Monaten`);
  if (z.mitKindern) t.push('mit Kindern');
  if (z.beschaeftigung?.length) t.push(z.beschaeftigung.map(b => k?.beschaeftigung[b] ?? b).join(' oder '));
  if (z.bundeslaender?.length) t.push(z.bundeslaender.map(b => k?.bundeslaender[b] ?? b).join(', '));
  if (z.bonus) t.push(k?.bonus[z.bonus] ?? z.bonus);
  return t.join(' · ');
}

export const AKTION_TEXT: Record<string, string> = {
  ANGELEGT: 'Angelegt', GEAENDERT: 'Geändert', EINGEREICHT: 'Zur Freigabe eingereicht', FREIGEGEBEN: 'Freigegeben', ZURUECKGEGEBEN: 'Zurückgegeben',
  VERSANDT: 'Versandt', ABGEBROCHEN: 'Abgebrochen', PAUSIERT: 'Pausiert', FORTGESETZT: 'Fortgesetzt',
};

/** Gemeinsame Stile der Marketingseiten */
export const MARKETING_STIL = `
  .status { display: inline-block; font-size: .75rem; font-weight: 600; border-radius: 999px; padding: .05rem .55rem; border: 1px solid var(--vp-rand); background: var(--vp-hintergrund); white-space: nowrap; }
  .status.EINGEREICHT { background: #fff4d6; border-color: #e3c26b; color: #6b4e00; }
  .status.ZURUECKGEGEBEN { background: #fde8e6; border-color: #e7a59e; color: #8a1f14; }
  .status.FREIGEGEBEN, .status.AKTIV { background: #e3f4ec; border-color: #8cc8a9; color: #1d5a3a; }
  .status.VERSANDT { background: #e5eefb; border-color: #9db8e6; color: #1f3f73; }
  .status.ABGEBROCHEN, .status.PAUSIERT { color: var(--vp-text-leise); }
  .zweck { font-size: .75rem; color: var(--vp-text-leise); }
  .vs-box + .vs-box { margin-top: .75rem; }
  .raster > .vs-box + .vs-box { margin-top: 0; }
`;

import { inject, Injectable } from '@angular/core';
import { apiFehler, FeldFehler } from '../core/api-typen';
import { Api } from '../core/services/api.service';

/** Wer ist angemeldet (GET /api/portal/ich, auch Teil der Startseite) */
export interface PortalIch {
  konto: PortalKonto;
  partner: { id: string; name: string; typ: string; typName: string; status: string; statusText: string };
  vermittler?: { id: string; name: string; status: string; statusText: string };
  /** Unternehmenskonto (sieht alles des Partners) oder Vermittlerkonto (nur Eigenes) */
  unternehmen: boolean;
  /** Partner gesperrt: ansehen ja, übermitteln und ändern nein */
  nurLesen: boolean;
  kannVermitteln: boolean;
  hinweise: string[];
  betreuung: { name?: string; email?: string };
}

export interface PortalStart extends PortalIch {
  vermittlungen: number;
  vermittlungenLaufend: number;
  offeneVerguetung: string;
  offeneRueckfragen: number;
  offeneRichtlinien: number;
  ungelesen: number;
}

export interface PortalKonto {
  id: string;
  name: string;
  email: string;
  rolle: string;
  rolleText: string;
  vermittlerId?: string;
  status: 'AKTIV' | 'GESPERRT' | 'EINGELADEN' | 'NICHT_BESTAETIGT';
  statusText: string;
  zweiFaktor: boolean;
  letzteAnmeldung?: string;
  sperrgrund?: string;
  gesperrtDurch?: string;
}

export interface PortalVermittlung {
  id: string;
  interessent: string;
  uebermitteltAm: string;
  vermittlerId: string;
  vermittlerName: string;
  /** Stufe als Text (z. B. „Kontakt aufgenommen“, „Mitgliedschaft bestätigt“) */
  stand: string;
  /** Stand der Vergütung als Text */
  verguetung: string;
  status: string;
  betrag?: string;
  abrechnungId?: string;
  korrigierbar: boolean;
  korrekturGesperrt?: string;
  maengel?: string[];
  stornoGrund?: string;
  kontakt?: Record<'vorname' | 'nachname' | 'email' | 'telefon' | 'plz' | 'ort', string>;
  einwilligung?: { art: string; am: string; fassung: string };
  verlauf?: { zeitpunkt: string; text: string }[];
  nachweise?: { dateiname: string; art: string; am: string; von: string }[];
}

export interface PortalFormular {
  einwilligungVersion: string;
  einwilligungText: string;
  einwilligungMaxMonate: number;
  einwilligungsarten: Record<string, string>;
  vermittler: { id: string; name: string; zulaessig: boolean; grund?: string }[];
}

export interface PortalPosition { art: string; betrag: string; betragCent: number; periode: string; vermittlungId?: string; interessent?: string; vermittlerName?: string; text?: string }

export interface PortalAbrechnungen {
  inPruefung: { vermittlungId: string; interessent: string; vermittlerName: string; betrag: string }[];
  inPruefungSumme: string;
  offen: PortalPosition[];
  offenSumme: string;
  abrechnungen: { id: string; periode: string; summe: string; positionen: number; status: string; statusText: string; abrechnungsweg: string; erstelltAm: string; bezahltAm: string }[];
  unternehmen: boolean;
}

export interface PortalAbrechnung {
  id: string;
  periode: string;
  summe: string;
  status: string;
  statusText: string;
  abrechnungsweg: string;
  abrechnungswegText: string;
  erstelltAm: string;
  /** Vermittlerkonto: nur die eigenen Positionen */
  auszug: boolean;
  positionen: PortalPosition[];
  rechnung?: { nummer: string; datum: string; betrag: string; dateiname: string; geprueft: boolean };
  gutschrift?: { nummer: string; datum: string; betrag: string };
  zurueckgewiesen?: { nummer: string; grund: string; am: string }[];
  zahlung?: { ibanMaskiert: string; kontoinhaber: string; datum: string };
  rechnungMoeglich?: boolean;
  rechnungAn?: { betrag: string; empfaenger: string; hinweis: string };
}

export interface PortalNachweis { art: string; name: string; status: 'FEHLT' | 'ABGELAUFEN' | 'VORHANDEN'; statusText: string; dateiname?: string; erfasstAm?: string; gueltigBis?: string }

export interface PortalStammdaten {
  id: string;
  name: string;
  rechtsform: string;
  typ: string;
  typName: string;
  status: string;
  statusText: string;
  email: string;
  telefon: string;
  website: string;
  unternehmen: boolean;
  nurLesen: boolean;
  anschrift: { strasse?: string; plz?: string; ort?: string };
  ansprechpartner?: { name: string; funktion?: string; email?: string; telefon?: string }[];
  bank?: { kontoinhaber: string; ibanMaskiert: string; freigabeOffen: boolean };
  rechnung?: { empfaenger?: string; email?: string; ustId?: string };
  verguetung?: boolean;
  nachweise?: PortalNachweis[];
  eingereicht?: string;
  einreichenMoeglich?: boolean;
  vermittler: {
    id: string; name: string; email?: string; telefon?: string; status: string; statusText: string; typText?: string; berechtigungVon?: string; berechtigungBis?: string;
    vermittlungMoeglich?: boolean; vermittlungGesperrtGrund?: string; nachweise: PortalNachweis[]; portalzugang: string; kontoId?: string;
  }[];
  vermittlertypen: Record<string, string>;
}

export interface PortalDokument {
  id: string;
  kategorie: string;
  kategorieText: string;
  titel: string;
  beschreibung?: string;
  version?: string;
  dateiname: string;
  stand: string;
  bestaetigungPflicht?: boolean;
  bestaetigtAm?: string;
  bestaetigungOffen?: boolean;
}

export interface PortalBeitrag { zeitpunkt: string; von: string; seite: 'PORTAL' | 'INTERN'; text: string; dateiId?: string; dateiname?: string }

export interface PortalNachricht {
  id: string;
  partnerId: string;
  partnerName?: string;
  vermittlerId?: string;
  thema: string;
  themaText: string;
  status: string;
  statusText: string;
  betreff: string;
  bezug?: string;
  erstelltAm: string;
  erstelltVon?: string;
  geaendertAm?: string;
  letzteSeite?: string;
  ungelesen: boolean;
  anzahl?: number;
  beitraege?: PortalBeitrag[];
}

export interface PortalBenachrichtigung { id: string; zeitpunkt: string; titel: string; text: string; link?: string; gelesen: boolean }

/** Stufen einer Vermittlung, wie das Backend sie benennt (Begriffe des Pflichtenhefts) */
export const PORTAL_STUFEN = ['Übermittelt', 'Kontakt aufgenommen', 'In Bearbeitung', 'Mitgliedschaftsantrag eingegangen', 'Mitgliedschaft in Prüfung',
  'Mitgliedschaft bestätigt', 'Abgeschlossen', 'Nicht zustande gekommen', 'Storniert'];

/** Farbe der Stufe */
export function stufenKlasse(stand: string): string {
  if (['Mitgliedschaft bestätigt', 'Abgeschlossen'].includes(stand)) return 'gut';
  if (['Nicht zustande gekommen', 'Storniert'].includes(stand)) return 'schlecht';
  return stand === 'Übermittelt' ? '' : 'warn';
}

export const THEMEN: Record<string, string> = { KONTAKT: 'Kontakt', RUECKFRAGE: 'Rückfrage', SUPPORT: 'Support' };

export interface Fehler { text: string; code?: string; felder: Record<string, string>; details?: unknown }

/** Meldung und Feldfehler aus einer Fehlerantwort (Problem Details). */
export function fehlerAus(e: unknown): Fehler {
  const f = apiFehler(e);
  const p = f.error;
  const felder: Record<string, string> = {};
  if (Array.isArray(p?.details)) for (const d of p.details as FeldFehler[]) if (d?.feld && !felder[d.feld]) felder[d.feld] = d.meldung;
  if (p?.feld && p.detail && !felder[p.feld]) felder[p.feld] = p.detail;
  const text = p?.detail ?? (f.status === 0 ? 'Der Dienst ist gerade nicht erreichbar. Bitte versuchen Sie es in einigen Minuten erneut.'
    : 'Das hat nicht geklappt. Bitte versuchen Sie es erneut.');
  return { text, code: p?.code, felder, details: p?.details };
}

const e = encodeURIComponent;

/** REST-Schnittstelle des Partnerportals (/api/portal) und der Gegenstücke in VitaSale. */
@Injectable({ providedIn: 'root' })
export class PortalApi {
  private api = inject(Api);

  // Öffentlich
  typen() { return this.api.get<{ schluessel: string; name: string; beschreibung: string; rechtsformPflicht: boolean; verguetung: boolean }[]>('/api/portal/registrierung/typen'); }
  registrieren(d: unknown) { return this.api.post<{ ok: boolean; meldung: string }>('/api/portal/registrierung', d); }
  aktivieren(token: string) { return this.api.post<{ ok: boolean; kennung: string }>('/api/portal/aktivieren', { token }); }
  einladung(token: string) { return this.api.get<{ vorname: string; nachname: string; email: string; partner: string; rolle: string }>('/api/portal/einladung', { token }); }
  einladungAnnehmen(d: unknown) { return this.api.post<{ ok: boolean; kennung: string }>('/api/portal/einladung', d); }
  passwortVergessen(email: string) { return this.api.post<{ ok: boolean; meldung: string }>('/api/portal/passwort/vergessen', { email }); }
  passwortNeu(token: string, passwort: string) { return this.api.post<{ ok: boolean; kennung: string }>('/api/portal/passwort/neu', { token, passwort }); }

  // Konto
  ich() { return this.api.get<PortalIch>('/api/portal/ich'); }
  passwortAendern(altesPasswort: string, neuesPasswort: string) { return this.api.put<{ ok: boolean }>('/api/portal/konto/passwort', { altesPasswort, neuesPasswort }); }
  konten() { return this.api.get<PortalKonto[]>('/api/portal/konten'); }
  vermittlerEinladen(id: string) { return this.api.post<{ ok: boolean; konto: PortalKonto }>(`/api/portal/vermittler/${e(id)}/einladung`); }
  kontoSperren(id: string, sperren: boolean, grund: string) { return this.api.post<PortalKonto>(`/api/portal/konten/${e(id)}/sperre`, { sperren, grund }); }

  // Startseite, Vermittlungen
  start() { return this.api.get<PortalStart>('/api/portal/start'); }
  vermittlungen() { return this.api.get<PortalVermittlung[]>('/api/portal/vermittlungen'); }
  formular() { return this.api.get<PortalFormular>('/api/portal/vermittlungen/formular'); }
  uebermitteln(d: unknown) { return this.api.post<PortalVermittlung>('/api/portal/vermittlungen', d); }
  vermittlung(id: string) { return this.api.get<PortalVermittlung>(`/api/portal/vermittlungen/${e(id)}`); }
  korrigieren(id: string, d: unknown) { return this.api.put<PortalVermittlung>(`/api/portal/vermittlungen/${e(id)}`, d); }
  vermittlungNachweis(id: string, d: unknown) { return this.api.post<PortalVermittlung>(`/api/portal/vermittlungen/${e(id)}/nachweise`, d); }

  // Abrechnung
  abrechnungen() { return this.api.get<PortalAbrechnungen>('/api/portal/abrechnungen'); }
  abrechnung(id: string) { return this.api.get<PortalAbrechnung>(`/api/portal/abrechnungen/${e(id)}`); }
  beleg(id: string) { return this.api.datei(`/api/portal/abrechnungen/${e(id)}/beleg`); }
  rechnung(id: string, d: unknown) { return this.api.post<PortalAbrechnung>(`/api/portal/abrechnungen/${e(id)}/rechnung`, d); }

  // Unternehmen
  stammdaten() { return this.api.get<PortalStammdaten>('/api/portal/stammdaten'); }
  stammdatenAendern(d: unknown) { return this.api.put<PortalStammdaten>('/api/portal/stammdaten', d); }
  nachweisPartner(d: unknown) { return this.api.post<PortalStammdaten>('/api/portal/nachweise', d); }
  nachweisVermittler(id: string, d: unknown) { return this.api.post<PortalStammdaten>(`/api/portal/vermittler/${e(id)}/nachweise`, d); }
  vermittlerMelden(d: unknown) { return this.api.post<PortalStammdaten>('/api/portal/vermittler', d); }
  einreichen() { return this.api.post<PortalStammdaten>('/api/portal/registrierung/einreichen'); }

  // Dokumente
  dokumente() { return this.api.get<PortalDokument[]>('/api/portal/dokumente'); }
  dokumentInhalt(id: string) { return this.api.datei(`/api/portal/dokumente/${e(id)}/inhalt`); }
  kenntnisnehmen(id: string) { return this.api.post<PortalDokument[]>(`/api/portal/dokumente/${e(id)}/kenntnisnahme`); }

  // Nachrichten
  nachrichten() { return this.api.get<PortalNachricht[]>('/api/portal/nachrichten'); }
  nachricht(id: string) { return this.api.get<PortalNachricht>(`/api/portal/nachrichten/${e(id)}`); }
  nachrichtSenden(d: unknown) { return this.api.post<PortalNachricht>('/api/portal/nachrichten', d); }
  antworten(id: string, d: unknown) { return this.api.post<PortalNachricht>(`/api/portal/nachrichten/${e(id)}/antwort`, d); }
  anhang(id: string, dateiId: string) { return this.api.datei(`/api/portal/nachrichten/${e(id)}/anhang/${e(dateiId)}`); }

  // Benachrichtigungen
  benachrichtigungen(hintergrund = false) {
    return this.api.get<{ ungelesen: number; eintraege: PortalBenachrichtigung[] }>('/api/portal/benachrichtigungen', undefined, { hintergrund });
  }
  gelesen(id: string) { return this.api.put<{ ungelesen: number; eintraege: PortalBenachrichtigung[] }>(`/api/portal/benachrichtigungen/${e(id)}/gelesen`); }

  /** Datei hochladen (eigene Datei des Kontos), danach mit ihrer ID übermitteln */
  hochladen(datei: File) { return this.api.hochladen<{ id: string; name: string }>('/api/dateien', datei); }
}

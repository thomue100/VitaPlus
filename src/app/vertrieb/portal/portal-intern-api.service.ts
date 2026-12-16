import { inject, Injectable } from '@angular/core';
import { Api } from '../../core/services/api.service';

/** Zugang zum Partnerportal, wie VitaSale ihn sieht */
export interface Portalkonto {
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

export interface PortalBeitrag { zeitpunkt: string; von: string; vonId?: string; seite: 'PORTAL' | 'INTERN'; text: string; dateiId?: string; dateiname?: string }

export interface Portalnachricht {
  id: string;
  partnerId: string;
  partnerName?: string;
  vermittlerId?: string;
  thema: string;
  themaText: string;
  status: 'OFFEN' | 'BEANTWORTET' | 'ERLEDIGT';
  statusText: string;
  betreff: string;
  bezug?: string;
  erstelltAm: string;
  erstelltVon?: string;
  geaendertAm?: string;
  letzteSeite?: 'PORTAL' | 'INTERN';
  ungelesen: boolean;
  anzahl?: number;
  beitraege?: PortalBeitrag[];
}

export interface Portaldokument {
  id: string;
  kategorie: string;
  kategorieText: string;
  status: 'AKTIV' | 'ZURUECKGEZOGEN';
  titel: string;
  beschreibung?: string;
  version?: string;
  dateiname: string;
  dateiId?: string;
  partnerId?: string;
  partnerName?: string;
  typen?: string[];
  fuerVermittler?: boolean;
  bestaetigungPflicht?: boolean;
  gueltigAb?: string;
  erstelltVon?: string;
  erstelltAm?: string;
  zurueckgezogenVon?: string;
  zurueckgezogenAm?: string;
  kenntnisnahmen?: { name: string; partner: string; am: string }[];
}

export const PORTAL_THEMEN: Record<string, string> = { KONTAKT: 'Kontakt', RUECKFRAGE: 'Rückfrage', SUPPORT: 'Support' };
export const PORTAL_KATEGORIEN: Record<string, string> = { VERTRAG: 'Vertragsunterlagen', WERBEMATERIAL: 'Werbematerial', INFORMATION: 'Informationsmaterial',
  RICHTLINIE: 'Richtlinien und Verhaltensvorgaben' };

const e = encodeURIComponent;

/** Gegenstücke des Partnerportals in VitaSale: Portalkonten, Nachrichteneingang, Bibliothek. */
@Injectable({ providedIn: 'root' })
export class PortalInternApi {
  private api = inject(Api);

  konten(partnerId: string) { return this.api.get<Portalkonto[]>(`/api/vertrieb/partner/${e(partnerId)}/portalkonten`); }
  einladen(partnerId: string, d: { vorname: string; nachname: string; email: string }) {
    return this.api.post<{ ok: boolean; konto: Portalkonto }>(`/api/vertrieb/partner/${e(partnerId)}/portalkonten`, d);
  }
  sperren(kontoId: string, sperren: boolean, grund: string) { return this.api.post<Portalkonto>(`/api/vertrieb/portalkonten/${e(kontoId)}/sperre`, { sperren, grund }); }

  eingang() { return this.api.get<Portalnachricht[]>('/api/vertrieb/portalnachrichten'); }
  nachricht(id: string) { return this.api.get<Portalnachricht>(`/api/vertrieb/portalnachrichten/${e(id)}`); }
  antworten(id: string, d: { text: string; dateiId?: string; erledigt?: boolean }) { return this.api.post<Portalnachricht>(`/api/vertrieb/portalnachrichten/${e(id)}/antwort`, d); }
  erledigt(id: string) { return this.api.post<Portalnachricht>(`/api/vertrieb/portalnachrichten/${e(id)}/erledigt`); }
  anhang(id: string, dateiId: string) { return this.api.datei(`/api/vertrieb/portalnachrichten/${e(id)}/anhang/${e(dateiId)}`); }
  nachrichtenZumPartner(partnerId: string) { return this.api.get<Portalnachricht[]>(`/api/vertrieb/partner/${e(partnerId)}/portalnachrichten`); }
  anPartner(partnerId: string, d: unknown) { return this.api.post<Portalnachricht>(`/api/vertrieb/partner/${e(partnerId)}/portalnachrichten`, d); }

  bibliothek() { return this.api.get<Portaldokument[]>('/api/vertrieb/portaldokumente'); }
  dokumentAnlegen(d: unknown) { return this.api.post<Portaldokument>('/api/vertrieb/portaldokumente', d); }
  zurueckziehen(id: string) { return this.api.post<Portaldokument>(`/api/vertrieb/portaldokumente/${e(id)}/zurueckziehen`); }

  hochladen(datei: File) { return this.api.hochladen<{ id: string; name: string }>('/api/dateien', datei); }
  datei(id: string) { return this.api.datei(`/api/dateien/${e(id)}/inhalt`); }
}

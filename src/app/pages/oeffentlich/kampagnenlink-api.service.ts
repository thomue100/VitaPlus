import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Was hinter einem Link aus einer Nachricht der VitaPlus steht (öffentlich, ohne Personenangaben) */
export interface Kampagnenlink {
  name: string;
  zweck: 'WERBUNG' | 'INFORMATION' | 'BEFRAGUNG';
  kanal: 'EMAIL' | 'PUSH' | 'BRIEF';
  kanalText: string;
  abgemeldet: boolean;
  abmeldeText: string;
  beantwortet: boolean;
  frage?: string;
}

/** Link aus einer Nachricht: weiterleiten, abmelden, kurze Befragung beantworten (ohne Anmeldung, nur mit dem Token) */
@Injectable({ providedIn: 'root' })
export class KampagnenlinkApi {
  private http = inject(HttpClient);
  link(token: string) { return firstValueFrom(this.http.get<Kampagnenlink>(`/api/oeffentlich/marketing/${encodeURIComponent(token)}`)); }
  klick(token: string) { return firstValueFrom(this.http.post<{ ziel: string }>(`/api/oeffentlich/marketing/${encodeURIComponent(token)}/klick`, null)); }
  abmelden(token: string) { return firstValueFrom(this.http.post<Kampagnenlink>(`/api/oeffentlich/marketing/${encodeURIComponent(token)}/abmeldung`, null)); }
  antworten(token: string, sterne: number, text: string) {
    return firstValueFrom(this.http.post<Kampagnenlink>(`/api/oeffentlich/marketing/${encodeURIComponent(token)}/antwort`, { sterne, text }));
  }
}

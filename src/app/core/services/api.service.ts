import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Problem } from '../api-typen';
import { hintergrund } from './hintergrund';

/** Generischer Zugriff auf die REST-Schnittstelle der Online-Geschäftsstelle. */
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  /** @param optionen.hintergrund selbsttätige Abfrage (z. B. alle 30 s) – verlängert die Sitzung nicht */
  get<T = unknown>(url: string, params?: Record<string, string | number | boolean | undefined | null>, optionen?: { hintergrund?: boolean }) {
    let p = new HttpParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
    });
    return firstValueFrom(this.http.get<T>(url, { params: p, context: optionen?.hintergrund ? hintergrund() : undefined }));
  }
  post<T = unknown>(url: string, body: unknown = {}) {
    return firstValueFrom(this.http.post<T>(url, body));
  }
  put<T = unknown>(url: string, body: unknown = {}) {
    return firstValueFrom(this.http.put<T>(url, body));
  }
  delete<T = unknown>(url: string) {
    return firstValueFrom(this.http.delete<T>(url));
  }
  /** Datei als multipart/form-data hochladen (Feld „datei“) */
  hochladen<T = unknown>(url: string, datei: File) {
    const form = new FormData();
    form.append('datei', datei, datei.name);
    return firstValueFrom(this.http.post<T>(url, form));
  }
  /** Binärinhalt laden; Fehlerantworten (Problem Details) werden aus dem Blob gelesen */
  async datei(url: string): Promise<Blob> {
    try {
      return await firstValueFrom(this.http.get(url, { responseType: 'blob' }));
    } catch (ausnahme) {
      const e = ausnahme as { error?: unknown };
      if (e?.error instanceof Blob) {
        let problem: Problem | undefined;
        try { problem = JSON.parse(await e.error.text()); } catch { /* kein JSON */ }
        if (problem) throw Object.assign(Object.create(Object.getPrototypeOf(e)), e, { error: problem });
      }
      throw ausnahme;
    }
  }
}

@Injectable({ providedIn: 'root' })
export class BenachrichtigungService {
  private api = inject(Api);
  readonly ungelesen = signal(0);

  async aktualisieren() {
    try {
      const r = await this.api.get<{ ungelesen: number }>('/api/benachrichtigungen');
      this.ungelesen.set(r.ungelesen);
      return r;
    } catch {
      return null;
    }
  }
}

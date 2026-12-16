import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { HINTERGRUND } from './hintergrund';
import { SitzungService } from './sitzung.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const sitzung = inject(SitzungService);
  const router = inject(Router);
  const token = sitzung.token;
  const anfrage = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  // Nur Anfragen aus Handlungen der Person verlängern die Sitzung – Hintergrundabfragen (HINTERGRUND) und Demo-Werkzeuge nicht
  const imHintergrund = req.context.get(HINTERGRUND) || req.url.includes('/api/takt') || req.url.includes('/api/demo/');
  if (token && !req.url.includes('/auth/') && !imHintergrund) sitzung.aktivitaet();
  return next(anfrage).pipe(
    catchError((e: HttpErrorResponse) => {
      if (e.status === 401 && e.error?.code === 'SITZUNG_ABGELAUFEN' && sitzung.angemeldet()) {
        const portal = sitzung.istPortal();
        sitzung.lokalBeenden();
        router.navigate([portal ? '/partnerportal/anmelden' : '/anmelden'], { queryParams: { grund: 'timeout' } });
      }
      // Partnerportal: Authenticator-App im Portal einrichten
      if (e.status === 403 && e.error?.code === 'ZWEI_FAKTOR_EINRICHTEN' && sitzung.istPortal()) {
        if (!router.url.startsWith('/partnerportal/einrichtung')) router.navigate(['/partnerportal/einrichtung']);
        return throwError(() => e);
      }
      // Mitarbeitende ohne Authenticator-App: zuerst einrichten (alle anderen Funktionen sind bis dahin gesperrt)
      if (e.status === 403 && e.error?.code === 'ZWEI_FAKTOR_EINRICHTEN' && !router.url.startsWith('/einstellungen/sicherheit')) {
        router.navigate(['/einstellungen/sicherheit']);
      }
      return throwError(() => e);
    }),
  );
};

/** Meldungstext aus einer Fehlerantwort (Problem Details nach RFC 9457: `detail`). */
export function fehlertext(e: unknown, standard = 'Die Aktion konnte nicht ausgeführt werden.'): string {
  const err = e as HttpErrorResponse;
  if (err?.status === 0) return 'Der Dienst ist gerade nicht erreichbar. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es in einigen Minuten erneut.';
  return err?.error?.detail || standard;
}

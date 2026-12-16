import { inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SitzungService } from '../core/services/sitzung.service';
import { dokumentAnzeigen } from '../shared/dokumente/vorschau';
import { fehlerAus } from './portal-api.service';

/** Angemeldet mit einem Konto des Partnerportals; ohne Authenticator-App zuerst zur Einrichtung. */
export const portalGuard: CanActivateFn = (_r, state) => {
  const s = inject(SitzungService);
  const router = inject(Router);
  if (!s.angemeldet()) return router.createUrlTree(['/partnerportal/anmelden'], { queryParams: { ziel: state.url } });
  if (!s.istPortal()) return router.createUrlTree([s.startseite()]);
  if (!s.benutzer()?.zweiFaktorAktiv) return router.createUrlTree(['/partnerportal/einrichtung']);
  return true;
};

/** Einrichtung der Authenticator-App: angemeldet, Portal, App noch nicht eingerichtet */
export const einrichtungGuard: CanActivateFn = () => {
  const s = inject(SitzungService);
  const router = inject(Router);
  if (!s.angemeldet()) return router.createUrlTree(['/partnerportal/anmelden']);
  if (!s.istPortal()) return router.createUrlTree([s.startseite()]);
  return s.benutzer()?.zweiFaktorAktiv ? router.createUrlTree(['/partnerportal']) : true;
};

/** Öffentliche Seiten des Portals nur ohne Anmeldung */
export const portalGastGuard: CanActivateFn = () => {
  const s = inject(SitzungService);
  return s.angemeldet() ? inject(Router).createUrlTree([s.startseite()]) : true;
};

/** Datei hochladen und dabei Fehler als Text liefern */
export async function hochladenMit(hochladen: (f: File) => Promise<{ id: string }>, datei: File | null): Promise<{ id?: string; fehler?: string }> {
  if (!datei) return {};
  try {
    return { id: (await hochladen(datei)).id };
  } catch (e) {
    return { fehler: fehlerAus(e).text };
  }
}

/** Dokument im Dokumentbetrachter der Portal-Shell öffnen */
export async function oeffnen(laden: () => Promise<Blob>, titel: string, dateiname: string): Promise<string | null> {
  try {
    dokumentAnzeigen(titel, await laden(), dateiname);
    return null;
  } catch (e) {
    return fehlerAus(e).text;
  }
}

/** Dateiauswahl aus einem input[type=file] */
export function gewaehlt(ev: Event): File | null {
  return (ev.target as HTMLInputElement).files?.[0] ?? null;
}

/** Gestaltung der Portalseiten: ruhig und luftig, für Menschen ohne Schulung. */
export const PORTAL_STIL = `
  .pp-kopf { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; margin-bottom: 1rem; }
  .pp-kopf h1 { margin: 0; font-size: 1.5rem; }
  .pp-kopf .rechts { margin-left: auto; display: flex; gap: .5rem; flex-wrap: wrap; }
  .pp-box { background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: 1rem 1.15rem; }
  .pp-box > h2 { font-size: 1.1rem; margin: 0 0 .65rem; }
  .pp-box + .pp-box { margin-top: 1rem; }
  .pp-spalten { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
  @media (max-width: 900px) { .pp-spalten { grid-template-columns: 1fr; } }
  .pp-stapel { display: grid; gap: 1rem; align-content: start; }
  .pp-daten { display: grid; grid-template-columns: 12rem 1fr; gap: .3rem .75rem; margin: 0; }
  @media (max-width: 600px) { .pp-daten { grid-template-columns: 1fr; } .pp-daten dt { margin-top: .4rem; } }
  .pp-daten dt { color: var(--vp-text-leise); }
  .pp-daten dd { margin: 0; }
  .pp-formular { display: grid; gap: .75rem; max-width: 46rem; }
  .pp-reihe { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: .75rem; }
  .feldfehler { color: var(--vp-fehler); font-size: .85rem; margin: .1rem 0 0; }
  .pp-plakette { display: inline-block; padding: .1rem .5rem; border-radius: var(--vp-radius-klein); font-size: .8rem; font-weight: 600; border: 1px solid var(--vp-rand);
    background: #f4f6f6; white-space: nowrap; }
  .pp-plakette.gut { background: var(--vp-erfolg-hell); border-color: #b5dcc0; color: #134d25; }
  .pp-plakette.warn { background: var(--vp-warnung-hell); border-color: #ecd193; color: #5c3c00; }
  .pp-plakette.schlecht { background: var(--vp-fehler-hell, #fdecec); border-color: #efbcbc; color: #8a1f1f; }
  .pp-verlauf { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
  .pp-verlauf li { border-left: 3px solid var(--vp-primaer); padding-left: .6rem; }
  .pp-verlauf .wann { color: var(--vp-text-leise); font-size: .82rem; }
  .pp-leer { color: var(--vp-text-leise); font-style: italic; }
  .pp-tabelle a.zeile { font-weight: 600; }
  th.rechts, td.rechts { text-align: right; }
  .pp-aktionen { display: flex; gap: .5rem; flex-wrap: wrap; align-items: center; }
  .check { display: flex; gap: .5rem; align-items: flex-start; }
  .check input { margin-top: .25rem; flex: none; }
`;

/** Zähler ungelesener Benachrichtigungen – Shell und Seiten teilen ihn. */
@Injectable({ providedIn: 'root' })
export class PortalZustand {
  readonly ungelesen = signal(0);
}

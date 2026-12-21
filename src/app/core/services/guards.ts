import { inject } from '@angular/core';
import { CanActivateFn, CanDeactivateFn, Router } from '@angular/router';
import { Rolle } from '../models';
import { SitzungService } from './sitzung.service';

export const angemeldetGuard: CanActivateFn = (_r, state) => {
  const s = inject(SitzungService);
  if (s.angemeldet()) return true;
  return inject(Router).createUrlTree(['/anmelden'], { queryParams: { ziel: state.url } });
};

export const versicherterGuard: CanActivateFn = () => {
  const s = inject(SitzungService);
  if (s.benutzer()?.rolle === 'VERSICHERTER') return true;
  return inject(Router).createUrlTree([s.startseite()]);
};

export const adminGuard: CanActivateFn = () => {
  const s = inject(SitzungService);
  if (s.benutzer()?.rolle === 'ADMIN') return true;
  return inject(Router).createUrlTree([s.startseite()]);
};

export const sachbearbeitungGuard: CanActivateFn = () => {
  const s = inject(SitzungService);
  if (s.istSachbearbeitung()) return true;
  return inject(Router).createUrlTree([s.startseite()]);
};

/**
 * Interner Bereich VitaSale: nur die internen Rollen. Ohne Anmeldung geht es zur eigenen Anmeldung von VitaSale, Konten anderer
 * Anwendungen bleiben auf ihrer Startseite.
 */
export const vertriebGuard: CanActivateFn = (_r, state) => {
  const s = inject(SitzungService);
  if (s.istVitasale()) return true;
  if (s.angemeldet()) return inject(Router).createUrlTree([s.startseite()]);
  return inject(Router).createUrlTree(['/vertrieb/anmelden'], { queryParams: { ziel: state.url } });
};

/** Anmeldung von VitaSale: Angemeldete VitaSale-Konten gehen gleich zu ihrer Startseite. */
export const vertriebGastGuard: CanActivateFn = () => {
  const s = inject(SitzungService);
  if (!s.istVitasale()) return true;
  return inject(Router).createUrlTree([s.startseite()]);
};

/** Innerhalb von VitaSale: nur die genannten Rollen, sonst zur eigenen Startseite */
export const rollenGuard = (...rollen: Rolle[]): CanActivateFn => () => {
  const s = inject(SitzungService);
  if (rollen.includes(s.benutzer()?.rolle as Rolle)) return true;
  return inject(Router).createUrlTree([s.startseite()]);
};

export const gastGuard: CanActivateFn = () => {
  const s = inject(SitzungService);
  if (!s.angemeldet()) return true;
  return inject(Router).createUrlTree([s.startseite()]);
};

export const zweiFaktorGuard: CanActivateFn = () => {
  const s = inject(SitzungService);
  return s.wartetAufZweiFaktor ? true : inject(Router).createUrlTree(['/anmelden']);
};

export interface HatUngespeicherteAenderungen {
  ungespeichert(): boolean;
}

export const ungespeichertGuard: CanDeactivateFn<HatUngespeicherteAenderungen> = c =>
  !c.ungespeichert() || confirm('Sie haben ungespeicherte Änderungen. Möchten Sie die Seite wirklich verlassen?');

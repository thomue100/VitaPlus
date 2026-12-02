import type { ArztSuche, Praxis } from '../services/service-api.service';
import type { Vorgang } from '../models';
import { Anfrage, ApiFehler, Route } from './api-kontext';

/**
 * Funktionen, die nur das echte Backend anbietet. Die Simulation antwortet mit 501, die Oberfläche zeigt sie als
 * „in der Simulation nicht verfügbar“ an. Die Routen stehen hier, damit der API-Vertrag sie beschreibt.
 */

const NICHT_VERFUEGBAR = 'Diese Funktion ist in der Simulation nicht verfügbar. Sie steht mit dem echten Backend zur Verfügung.';
const CODE = 'NUR_ECHTES_BACKEND';

/**
 * Arzt- und Praxissuche mit OpenStreetMap-Daten (© OpenStreetMap-Mitwirkende, ODbL)
 * Query: ort (PLZ, PLZ-Anfang oder Ort; ohne Angabe die PLZ der angemeldeten Person), umkreis (2, 5, 10, 25, 50 km),
 * fachrichtung, q (Name oder Stichwort, z. B. Hausarzt), rollstuhl=true, seite. Sortiert nach Entfernung, 20 je Seite.
 * Ohne geladene Daten: verfuegbar=false.
 */
function arztsuche(_a: Anfrage): ArztSuche {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Gemerkte Praxen (höchstens 10) */
function gemerktePraxen(_a: Anfrage): Praxis[] {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Praxis merken bzw. Merken aufheben */
function praxisMerken(_a: Anfrage): { ok: boolean } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Demo: Arztpraxis übermittelt eine eAU (art ERST oder FOLGE, tage 1–28) */
function demoEau(_a: Anfrage): Vorgang {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Demo: Arbeitgeber übermittelt die Entgeltbescheinigung zum offenen Krankengeldfall */
function demoEntgeltbescheinigung(_a: Anfrage): { vorgangId: string; brutto: number; netto: number } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/**
 * Gesetzliche Feiertage und Servicezeit je Bundesland
 * Query: land (Kürzel wie BY oder Name; ohne Angabe Bundesland der angemeldeten Person bzw. bundesweit), jahr
 */
function feiertage(_a: Anfrage): { land: string; jahr: number; feiertage: { datum: string; name: string }[]; servicezeit: boolean; naechsteServicezeit: string } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

export const NUR_BACKEND_ROUTEN: Route[] = [
  { methode: 'GET', muster: '/api/feiertage', handler: feiertage, oeffentlich: true },
  { methode: 'POST', muster: '/api/demo/eau', handler: demoEau, rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/demo/entgeltbescheinigung', handler: demoEntgeltbescheinigung, rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/aerzte', handler: arztsuche, oeffentlich: true },
  { methode: 'GET', muster: '/api/aerzte/favoriten', handler: gemerktePraxen },
  { methode: 'POST', muster: '/api/aerzte/:id/favorit', handler: praxisMerken },
  { methode: 'DELETE', muster: '/api/aerzte/:id/favorit', handler: praxisMerken },
];

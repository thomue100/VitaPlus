import type { ArztSuche, Praxis } from '../services/service-api.service';
import type { EpaAkte, Vorgang } from '../models';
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

type Testausweis = { id: string; name: string; dokument: string; nummer: string; fehlversuche: number; gesperrt: boolean; pin?: string };
type Anmeldung = { zweiFaktorErforderlich: boolean; token: string; benutzer: unknown; letzterLogin: string | null; ziel: string | null; verfahren: string | null };

/** Demo-Identitätsdienst: Testausweise für das simulierte Lesegerät (ohne PIN) */
function idpAusweise(_a: Anfrage): Testausweis[] {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Demo-Identitätsdienst: Identifizierung starten (zweck ANMELDUNG_EID, ANMELDUNG_GESUNDHEITSID oder GESUNDHEITSID) */
function idpStarten(_a: Anfrage): { id: string; zweck: string; anbieter: string; daten: string[]; gueltigMinuten: number } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Demo-Identitätsdienst: Ausweis aufgelegt (ausweisId) */
function idpAuflegen(_a: Anfrage): { dokument: string; verbleibendeVersuche: number } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Demo-Identitätsdienst: PIN prüfen; drei Fehlversuche sperren den Ausweis; Erfolg liefert einen einmaligen Code */
function idpPin(_a: Anfrage): { code: string; zweck: string } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Demo-Bereich: Testausweise mit PIN */
function demoTestausweise(_a: Anfrage): Testausweis[] {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Demo-Bereich: Testausweis entsperren (wie mit der PUK) */
function demoAusweisEntsperren(_a: Anfrage): { ok: boolean } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Anmeldung mit dem Code des Identitätsdienstes (verfahren EID oder GESUNDHEITSID) */
function anmeldungAusweis(_a: Anfrage): Anmeldung {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Gesperrten Zugang mit dem Code aus dem Brief entsperren (kennung, code; 30 Tage gültig, 5 Versuche) */
function entsperren(_a: Anfrage): { ok: boolean } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** WebAuthn-Optionen (challenge base64url, 5 Minuten gültig) für Registrierung bzw. Anmeldung mit Passkey */
function passkeyOptionen(_a: Anfrage): Record<string, unknown> {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Passkey hinzufügen (credential: Antwort von navigator.credentials.create in base64url, name) */
function passkeyRegistrieren(_a: Anfrage): { id: string; name: string } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Hinterlegte Passkeys */
function passkeyListe(_a: Anfrage): { id: string; name: string; erstellt: string; zuletzt: string | null }[] {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Passkey entfernen */
function passkeyEntfernen(_a: Anfrage): { ok: boolean } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Anmeldung mit Passkey (credential: Antwort von navigator.credentials.get in base64url) */
function passkeyAnmelden(_a: Anfrage): Anmeldung {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** GesundheitsID mit Online-Ausweis einrichten (code, einwilligung) */
function gesundheitsIdEinrichten(_a: Anfrage): EpaAkte {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Einwilligung zur GesundheitsID widerrufen */
function gesundheitsIdWiderrufen(_a: Anfrage): EpaAkte {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/**
 * Beleg einer Kostenerstattung lesen (dateiId): Vorschlag für Betrag, Rechnungsdatum, Rechnungsnummer und Rechnungssteller
 * aus der Textebene von PDFs, Hinweis und Duplikatwarnung (gleiche Datei bzw. gleiche Angaben)
 */
function belegLesen(_a: Anfrage): { lesbar: boolean; vollstaendig: boolean; fehlend: string[]; hinweis: string | null; duplikat: string | null;
  vorschlag: { betrag: number | null; rechnungsdatum: string | null; rechnungsnummer: string | null; leistungserbringer: string | null } } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

type Abwesenheit = { abwesenheit: { von: string; bis?: string; vertretungId: string; vertretungName: string } | null; kollegen: { id: string; name: string; team: string }[]; vertretungFuer: string[] };

/** Vier-Augen-Prinzip: Vorschlag einer Kollegin/eines Kollegen freigeben oder zurückweisen (freigeben, begruendung) */
function sbVierAugen(_a: Anfrage): Vorgang {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Eigene Abwesenheit, Kolleginnen und Kollegen und wen man vertritt */
function sbAbwesenheit(_a: Anfrage): Abwesenheit {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Freiwillig Versicherte: Einkommen laut Steuerbescheid melden (jahreseinkommen, dateiId) */
function beitragEinkommen(_a: Anfrage): Vorgang {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** SEPA-Lastschriftmandat erteilen (iban, kontoinhaber, einwilligung) bzw. widerrufen */
function sepaMandat(_a: Anfrage): { iban: string; kontoinhaber: string; sepaMandat: boolean; mandatsreferenz?: string; mandatErteiltAm?: string } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

/** Demo: Rückstand überweisen bzw. die Bank gibt die letzte Lastschrift zurück */
function beitragskonto(_a: Anfrage): { soll: number; gezahlt: number; offen: number; ueberfaellig: number; mahnstufe: number } {
  throw new ApiFehler(501, NICHT_VERFUEGBAR, undefined, CODE);
}

export const NUR_BACKEND_ROUTEN: Route[] = [
  { methode: 'POST', muster: '/api/beitraege/einkommen', handler: beitragEinkommen, rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/beitraege/sepa-mandat', handler: sepaMandat, rolle: 'VERSICHERTER' },
  { methode: 'DELETE', muster: '/api/beitraege/sepa-mandat', handler: sepaMandat, rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/beitraege/rueckstand/zahlen', handler: beitragskonto, rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/demo/ruecklastschrift', handler: beitragskonto, rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/sb/vorgaenge/:id/vier-augen', handler: sbVierAugen, rolle: 'SACHBEARBEITER' },
  { methode: 'GET', muster: '/api/sb/abwesenheit', handler: sbAbwesenheit, rolle: 'SACHBEARBEITER' },
  { methode: 'PUT', muster: '/api/sb/abwesenheit', handler: sbAbwesenheit, rolle: 'SACHBEARBEITER' },
  { methode: 'DELETE', muster: '/api/sb/abwesenheit', handler: sbAbwesenheit, rolle: 'SACHBEARBEITER' },
  { methode: 'POST', muster: '/api/erstattung/beleg', handler: belegLesen, rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/demo-idp/ausweise', handler: idpAusweise, oeffentlich: true },
  { methode: 'POST', muster: '/api/demo-idp/vorgaenge', handler: idpStarten, oeffentlich: true },
  { methode: 'POST', muster: '/api/demo-idp/vorgaenge/:id/ausweis', handler: idpAuflegen, oeffentlich: true },
  { methode: 'POST', muster: '/api/demo-idp/vorgaenge/:id/pin', handler: idpPin, oeffentlich: true },
  { methode: 'GET', muster: '/api/demo/testausweise', handler: demoTestausweise, oeffentlich: true },
  { methode: 'POST', muster: '/api/demo/testausweise/:id/entsperren', handler: demoAusweisEntsperren, oeffentlich: true },
  { methode: 'POST', muster: '/api/auth/ausweis', handler: anmeldungAusweis, oeffentlich: true },
  { methode: 'POST', muster: '/api/auth/entsperren', handler: entsperren, oeffentlich: true },
  { methode: 'POST', muster: '/api/auth/passkey/optionen', handler: passkeyOptionen, oeffentlich: true },
  { methode: 'POST', muster: '/api/auth/passkey', handler: passkeyAnmelden, oeffentlich: true },
  { methode: 'POST', muster: '/api/konto/passkeys/optionen', handler: passkeyOptionen },
  { methode: 'POST', muster: '/api/konto/passkeys', handler: passkeyRegistrieren },
  { methode: 'GET', muster: '/api/konto/passkeys', handler: passkeyListe },
  { methode: 'DELETE', muster: '/api/konto/passkeys/:id', handler: passkeyEntfernen },
  { methode: 'POST', muster: '/api/epa/gesundheitsid', handler: gesundheitsIdEinrichten, rolle: 'VERSICHERTER' },
  { methode: 'DELETE', muster: '/api/epa/gesundheitsid', handler: gesundheitsIdWiderrufen, rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/feiertage', handler: feiertage, oeffentlich: true },
  { methode: 'POST', muster: '/api/demo/eau', handler: demoEau, rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/demo/entgeltbescheinigung', handler: demoEntgeltbescheinigung, rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/aerzte', handler: arztsuche, oeffentlich: true },
  { methode: 'GET', muster: '/api/aerzte/favoriten', handler: gemerktePraxen },
  { methode: 'POST', muster: '/api/aerzte/:id/favorit', handler: praxisMerken },
  { methode: 'DELETE', muster: '/api/aerzte/:id/favorit', handler: praxisMerken },
];

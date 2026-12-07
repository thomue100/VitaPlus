import type { OffenerFragebogen } from '../api-typen';
import { Anhang, Benutzer, Einmalformular, Store } from '../models';
import { einmalformular as einmalDef, EINMALFORMULARE } from '../formulare/einmal-katalog';
import { FeldDef, FormularDef } from '../formulare/formular-typen';
import { bereinige, pruefeFormular } from '../formulare/formular-pruefung';
import { formatDatum, heuteIso, jetztIso } from '../util/datum';
import { bundesland, istArbeitstag, plusWerktage, POSTLAUFZEIT_WERKTAGE } from '../util/kalender';
import { Anfrage, ApiFehler, eingangErfassen, Route, statusSetzen, versenden, voller } from './api-kontext';
import { neueId, persistieren } from './db';
import { protokollieren } from './fachlogik';
import { formularKontext } from './handler-familie-karten';
import { neuerVorgang } from './handler-vorgaenge';
import { laufzeit } from '../laufzeit';
import { formularBeschreibung, kontextFuer } from './formularservice';
import { absendenAuswerten, folgeAuswerten } from './einmal-auswertung';

/**
 * Einmalformulare in der Simulation – gleiche Regeln wie im Backend (de.vitaplus.einmal): PIN nur als PBKDF2-Hash,
 * neutrale Fehlermeldung, Sperre nach fünf Fehlversuchen, Zugang nur für genau diesen Fragebogen (Kopf X-VP-Einmal).
 */

export const GUELTIG_TAGE = 30;
export const ERINNERUNG_TAGE = 14;
export const MAX_FEHLVERSUCHE = 5;
export const ZUGANG_MINUTEN = 60;
const MAX_DATEN_ZEICHEN = 100_000;
export const OFFEN = ['VERSENDET', 'GEOEFFNET', 'ZWISCHENGESPEICHERT'];
export const UNGUELTIG = 'Versichertennummer oder PIN stimmen nicht. Bitte prüfen Sie Ihre Eingaben.';
export const PIN_ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ITERATIONEN = 60_000;

// ------------------------------------------------------------------ PIN und Hashes

function zufall(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

function zufallsText(n: number): string {
  const b = zufall(n);
  let s = '';
  for (const x of b) s += PIN_ZEICHEN[x % PIN_ZEICHEN.length];
  return s;
}

export function neuePin(): string {
  return zufallsText(8);
}

export function pinNormalisieren(eingabe: string | null | undefined): string {
  return (eingabe ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const ausB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function ableiten(pin: string, salt: Uint8Array, iterationen: number): Promise<Uint8Array> {
  const schluessel = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iterationen }, schluessel, 256);
  return new Uint8Array(bits);
}

export async function pinHash(pin: string): Promise<string> {
  const salt = zufall(16);
  return `pbkdf2$${ITERATIONEN}$${b64(salt)}$${b64(await ableiten(pinNormalisieren(pin), salt, ITERATIONEN))}`;
}

/** Vergleich in konstanter Zeit */
function gleich(a: Uint8Array, b: Uint8Array): boolean {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return d === 0;
}

export async function pinPruefen(pin: string, gespeichert: string | null | undefined): Promise<boolean> {
  const t = (gespeichert ?? '').split('$');
  if (t.length !== 4 || t[0] !== 'pbkdf2') return false;
  return gleich(ausB64(t[3]), await ableiten(pinNormalisieren(pin), ausB64(t[2]), Number(t[1])));
}

async function sha256(s: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(h, x => x.toString(16).padStart(2, '0')).join('');
}

// ------------------------------------------------------------------ Bestand

function liste(s: Store): Einmalformular[] {
  return (s.einmalformulare ??= []);
}

function zugaenge(s: Store) {
  return (s.einmalZugaenge ??= []);
}

export function definition(typ: string): FormularDef {
  const d = einmalDef(typ);
  if (!d) throw new ApiFehler(400, 'Unbekannter Fragebogen.', 'typ');
  return d;
}

export function folgeText(def: FormularDef): string {
  return (def as any).folgeHinweis ?? 'Ohne Ihre Antwort entscheiden wir nach Aktenlage.';
}

function neueKennung(): string {
  const z = zufallsText(8);
  return `FB-${z.slice(0, 4)}-${z.slice(4)}`;
}

function anrede(b: Benutzer): string {
  if (b.anrede === 'FRAU') return `Sehr geehrte Frau ${b.nachname}`;
  if (b.anrede === 'HERR') return `Sehr geehrter Herr ${b.nachname}`;
  return `Guten Tag ${b.vorname} ${b.nachname}`;
}

function anschrift(b: Benutzer): string {
  const a = b.adresse;
  return a ? `${voller(b)}, ${a.strasse ?? ''} ${a.hausnummer ?? ''}, ${a.plz ?? ''} ${a.ort ?? ''}` : voller(b);
}

function brief(b: Benutzer, def: FormularDef, kennung: string, anlass: string, pin: string, gueltig: string, erinnerung: boolean) {
  const text = `${anrede(b)},\n\n`
    + (erinnerung ? 'wir haben Ihnen vor einigen Tagen einen Fragebogen geschickt und noch keine Antwort erhalten. Mit diesem Brief erhalten Sie eine neue PIN; '
      + 'die PIN aus dem ersten Brief gilt nicht mehr.\n\n' : '')
    + `Anlass: ${anlass}\n\n`
    + `Bitte beantworten Sie den Fragebogen „${def.titel}“ bis zum ${formatDatum(gueltig)}.\n\n`
    + 'So geht es online – ohne Benutzerkonto:\n'
    + '1. Öffnen Sie den Link oder scannen Sie den QR-Code. Sie finden den Fragebogen auch auf unserer Website unter „Fragebogen mit Brief-PIN beantworten“.\n'
    + '2. Geben Sie Ihre Versichertennummer und die Einmal-PIN ein.\n\n'
    + `Vorgangskennung: ${kennung}\n`
    + `Versichertennummer: ${b.versichertennummer}\n`
    + `Einmal-PIN: ${pin}\n\n`
    + `Die PIN gilt einmal und nur für diesen Fragebogen bis zum ${formatDatum(gueltig)}. Sie können Ihre Angaben zwischenspeichern und später `
    + 'mit derselben PIN weitermachen. Geben Sie die PIN nicht weiter; wir fragen sie nie telefonisch oder per E-Mail ab.\n\n'
    + 'Sie möchten nicht online antworten? Rufen Sie uns an, dann schicken wir Ihnen den Fragebogen auf Papier.\n\n'
    + `Wenn wir keine Antwort erhalten: ${folgeText(def)}\n\n`
    + 'Mit freundlichen Grüßen\nIhre VitaPlus';
  versenden('BRIEF', anschrift(b), (erinnerung ? 'Erinnerung: ' : '') + def.titel, text,
    { text: 'Fragebogen online beantworten', ziel: `/fragebogen?kennung=${kennung}` }, { id: b.id, ohneAnmeldung: true });
}

// ------------------------------------------------------------------ Anstoßen, neue PIN, Fristen

export async function anstossen(s: Store, b: Benutzer, typ: string, anlass: string | undefined, von: string, festePin?: string,
  vorbelegung?: Record<string, any>): Promise<Einmalformular> {
  if (b.rolle !== 'VERSICHERTER') throw new ApiFehler(400, 'Fragebögen gehen nur an Versicherte.');
  const def = definition(typ);
  let text = anlass?.trim() || def.hinweis || def.titel;
  if (text.length > 300) text = text.slice(0, 300);
  if (liste(s).some(e => e.benutzerId === b.id && e.typ === typ && OFFEN.includes(e.status))) {
    throw new ApiFehler(409, 'Zu diesem Fragebogen ist bereits ein Brief unterwegs. Erzeugen Sie bei Bedarf einen neuen Brief.', undefined, 'BEREITS_OFFEN');
  }
  const heute = heuteIso();
  const zustellung = plusWerktage(heute, POSTLAUFZEIT_WERKTAGE, bundesland(b));
  const gueltigBis = plusTageIso(zustellung, GUELTIG_TAGE);
  const pin = festePin ?? neuePin();
  const e: Einmalformular = {
    id: neueId('ef'), kennung: neueKennung(), benutzerId: b.id, typ, anlass: text, status: 'VERSENDET', pinHash: await pinHash(pin), fehlversuche: 0,
    versendet: heute, zustellung, gueltigBis, erinnert: null, daten: null, kontext: vorbelegung ?? null, von, erstellt: jetztIso(),
  };
  liste(s).unshift(e);
  brief(b, def, e.kennung, text, pin, gueltigBis, false);
  protokollieren({ benutzerId: b.id, ereignis: 'EINMALFORMULAR_VERSANDT', details: `${def.kurz} ${e.kennung} per Brief versandt` });
  return e;
}

function plusTageIso(tag: string, n: number): string {
  const d = new Date(Number(tag.slice(0, 4)), Number(tag.slice(5, 7)) - 1, Number(tag.slice(8, 10)) + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function pinErneuern(s: Store, e: Einmalformular, erinnerung: boolean, festePin?: string): Promise<string> {
  const b = s.benutzer.find(x => x.id === e.benutzerId)!;
  const def = definition(e.typ);
  const heute = heuteIso();
  const zustellung = plusWerktage(heute, POSTLAUFZEIT_WERKTAGE, bundesland(b));
  const gueltig = plusTageIso(zustellung, GUELTIG_TAGE);
  const pin = festePin ?? neuePin();
  Object.assign(e, { pinHash: await pinHash(pin), fehlversuche: 0, status: e.daten ? 'ZWISCHENGESPEICHERT' : 'VERSENDET', versendet: heute, zustellung, gueltigBis: gueltig,
    briefe: (e.briefe ?? 1) + 1 });
  if (erinnerung) e.erinnert = heute;
  s.einmalZugaenge = zugaenge(s).filter(z => z.einmalformularId !== e.id);
  brief(b, def, e.kennung, e.anlass, pin, gueltig, erinnerung);
  protokollieren({ benutzerId: b.id, ereignis: erinnerung ? 'EINMALFORMULAR_ERINNERT' : 'EINMALFORMULAR_NEUER_BRIEF',
    details: `${def.kurz} ${e.kennung}${erinnerung ? ': Erinnerung mit neuer PIN' : ': neuer Brief mit neuer PIN'}` });
  return gueltig;
}

/**
 * Fälliges der Person nachholen (ohne Timer, bei Anfragen): 14 Tage nach Zustellung ohne Antwort eine Erinnerung mit neuer PIN
 * (einmal), nach Ablauf der Frist die fachliche Folge als Brief und Vorgang.
 */
export async function nachholen(s: Store, benutzerId: string) {
  const heute = heuteIso();
  for (const e of liste(s).filter(x => x.benutzerId === benutzerId && OFFEN.includes(x.status))) {
    if (heute > e.gueltigBis) {
      e.status = 'ABGELAUFEN';
      e.pinHash = null;
      s.einmalZugaenge = zugaenge(s).filter(z => z.einmalformularId !== e.id);
      protokollieren({ benutzerId, ereignis: 'EINMALFORMULAR_ABGELAUFEN', details: `${e.kennung} ohne Antwort abgelaufen` });
      folge(s, e);
    } else if (!e.erinnert && heute >= plusTageIso(e.zustellung, ERINNERUNG_TAGE)) {
      await pinErneuern(s, e, true);
    }
  }
  persistieren();
}

/** Für alle Personen mit offenen Einmalformularen (Sachbearbeitung, Demo-Datum) */
export async function nachholenAlle(s: Store) {
  for (const id of new Set(liste(s).filter(e => OFFEN.includes(e.status)).map(e => e.benutzerId))) await nachholen(s, id);
}

/** Fachliche Wirkung je Fragebogen; liefert den Text für den Folgebrief */
export function folgeFachlich(_s: Store, _e: Einmalformular, _b: Benutzer, def: FormularDef, _daten: Record<string, any>): string {
  return `Wir entscheiden deshalb nach Aktenlage. ${folgeText(def)}`;
}

/** Fachliche Folge bei Nichtbeantwortung: Brief an die Person und Vorgang für das zuständige Team */
function folge(s: Store, e: Einmalformular) {
  const b = s.benutzer.find(x => x.id === e.benutzerId)!;
  const def = definition(e.typ);
  const daten: Record<string, any> = { einmalformular: e.kennung, ergebnis: 'NICHT_BEANTWORTET' };
  const v = neuerVorgang(b, e.typ as any, `${def.kurz} – nicht beantwortet`, daten, []);
  v.zustaendig = def.zustaendig;
  statusSetzen(v, 'EINGEREICHT', 'Frist abgelaufen, Fragebogen nicht beantwortet', 'Fristenüberwachung');
  eingangErfassen(s, v);
  // Fachliche Folge je Fragebogen (z. B. Ende der Familienversicherung, Höchstbeitrag, Anschlussversicherung)
  const fachlich = folgeAuswerten(s, b, e.typ, v);
  const text = fachlich ?? folgeFachlich(s, e, b, def, daten);
  if (fachlich) statusSetzen(v, 'GENEHMIGT', 'Folge bei Nichtbeantwortung umgesetzt', 'Fristenüberwachung');
  // Die Folge entscheidet das Team selbst – keine automatische Entscheidung
  if (v.verarbeitung) v.verarbeitung.manuell = true;
  e.vorgangId = v.id;
  versenden('BRIEF', anschrift(b), `Fragebogen nicht beantwortet: ${def.titel}`,
    `${anrede(b)},\n\nleider haben wir auf unseren Fragebogen „${def.titel}“ (Vorgangskennung ${e.kennung}) bis zum ${formatDatum(e.gueltigBis)} keine Antwort erhalten.\n\n`
    + `${text}\n\nSie können die Angaben jederzeit nachreichen – rufen Sie uns an oder schreiben Sie uns.\n\nMit freundlichen Grüßen\nIhre VitaPlus`,
    undefined, { id: b.id, ohneAnmeldung: true });
}

const MAX_BRIEFE = 4;

/** Neuen Brief anfordern (öffentliches Kontaktformular) – Antwort immer gleich */
export async function neuerBrief(a: Anfrage) {
  begrenzen('neuer-brief', 5);
  const vnr = String(a.body?.versichertennummer ?? '').trim().toUpperCase();
  const geb = String(a.body?.geburtsdatum ?? '').trim();
  const kennung = String(a.body?.kennung ?? '').trim().toUpperCase();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(geb)) throw new ApiFehler(400, 'Bitte geben Sie Ihr Geburtsdatum an.', 'geburtsdatum');
  if (!vnr) throw new ApiFehler(400, 'Bitte geben Sie Ihre Versichertennummer an.', 'versichertennummer');
  const b = a.store.benutzer.find(x => x.rolle === 'VERSICHERTER' && (x.versichertennummer ?? '').toUpperCase() === vnr && x.geburtsdatum === geb);
  if (b) {
    await nachholen(a.store, b.id);
    for (const e of liste(a.store).filter(x => x.benutzerId === b.id)) {
      const passt = (OFFEN.includes(e.status) || e.status === 'GESPERRT') && (!kennung || kennung === e.kennung);
      if (passt && (e.briefe ?? 1) < MAX_BRIEFE) {
        await pinErneuern(a.store, e, false);
        protokollieren({ benutzerId: b.id, ereignis: 'EINMALFORMULAR_BRIEF_ANGEFORDERT', details: `${e.kennung}: neuer Brief über das Kontaktformular angefordert` });
      }
    }
  }
  return { ok: true, hinweis: 'Wenn Ihre Angaben zu einem offenen Fragebogen passen, schicken wir Ihnen einen neuen Brief mit neuer PIN. Die bisherige PIN gilt dann nicht mehr.' };
}

// ------------------------------------------------------------------ Freischaltung und Zugang

/** Einfache Begrenzung im Speicher (wie die Drosselung je Client-Adresse im Backend) */
const versuche = new Map<string, number[]>();
function begrenzen(bereich: string, max: number) {
  const jetzt = Date.now();
  const l = versuche.get(bereich) ?? [];
  while (l.length && l[0] < jetzt - 60_000) l.shift();
  if (l.length >= max) throw new ApiFehler(429, 'Zu viele Anfragen. Bitte warten Sie einen Moment.', undefined, 'ZU_VIELE_ANFRAGEN');
  l.push(jetzt);
  versuche.set(bereich, l);
}

export async function freischalten(a: Anfrage) {
  begrenzen('freischalten', 10);
  const ungueltig = new ApiFehler(400, UNGUELTIG, undefined, 'EINMAL_UNGUELTIG');
  const vnr = String(a.body?.versichertennummer ?? '').trim().toUpperCase();
  const pin = pinNormalisieren(a.body?.pin);
  const kennung = String(a.body?.kennung ?? '').trim().toUpperCase();
  if (!vnr || !pin) throw ungueltig;
  const b = a.store.benutzer.find(x => x.rolle === 'VERSICHERTER' && (x.versichertennummer ?? '').toUpperCase() === vnr);
  if (!b) {
    await pinPruefen(pin, await pinHash('XXXXXXXX'));
    throw ungueltig;
  }
  await nachholen(a.store, b.id);
  const kandidaten = liste(a.store).filter(e => e.benutzerId === b.id && OFFEN.includes(e.status) && e.pinHash && (!kennung || e.kennung === kennung));
  for (const e of kandidaten) {
    if (await pinPruefen(pin, e.pinHash)) {
      if (e.status === 'VERSENDET') e.status = 'GEOEFFNET';
      e.fehlversuche = 0;
      protokollieren({ benutzerId: b.id, ereignis: 'EINMALFORMULAR_GEOEFFNET', details: `${e.kennung} mit Brief-PIN geöffnet` });
      return { token: await zugangErstellen(a.store, e.id), kennung: e.kennung, minuten: ZUGANG_MINUTEN };
    }
  }
  for (const e of kandidaten) {
    e.fehlversuche++;
    if (e.fehlversuche >= MAX_FEHLVERSUCHE) {
      e.status = 'GESPERRT';
      e.pinHash = null;
      a.store.einmalZugaenge = zugaenge(a.store).filter(z => z.einmalformularId !== e.id);
      protokollieren({ benutzerId: b.id, ereignis: 'EINMALFORMULAR_GESPERRT', details: `${e.kennung}: PIN nach ${e.fehlversuche} Fehlversuchen gesperrt`, stufe: 'WARNUNG' });
    }
  }
  if (kandidaten.length) protokollieren({ benutzerId: b.id, ereignis: 'EINMALFORMULAR_PIN_FALSCH', details: 'Falsche Brief-PIN', stufe: 'WARNUNG' });
  throw ungueltig;
}

async function zugangErstellen(s: Store, einmalformularId: string): Promise<string> {
  const token = b64(zufall(32)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  s.einmalZugaenge = zugaenge(s).filter(z => z.ablauf > Date.now());
  s.einmalZugaenge.push({ tokenHash: await sha256(token), einmalformularId, ablauf: Date.now() + ZUGANG_MINUTEN * 60_000 });
  return token;
}

/** Zugang prüfen und verlängern; liefert das offene Einmalformular */
export async function zugang(a: Anfrage): Promise<Einmalformular> {
  const abgelaufen = new ApiFehler(401, 'Ihr Zugang zum Fragebogen ist abgelaufen. Bitte geben Sie Versichertennummer und PIN erneut ein.', undefined,
    'EINMAL_ZUGANG_ABGELAUFEN');
  const token = (a.einmalToken ?? '').trim();
  if (!token || token.length > 100) throw abgelaufen;
  const hash = await sha256(token);
  const z = zugaenge(a.store).find(x => x.tokenHash === hash && x.ablauf > Date.now());
  if (!z) throw abgelaufen;
  const e = liste(a.store).find(x => x.id === z.einmalformularId);
  if (!e) throw abgelaufen;
  await nachholen(a.store, e.benutzerId);
  if (!OFFEN.includes(e.status)) {
    a.store.einmalZugaenge = zugaenge(a.store).filter(x => x !== z);
    throw abgelaufen;
  }
  z.ablauf = Date.now() + ZUGANG_MINUTEN * 60_000;
  return e;
}

// ------------------------------------------------------------------ Ansicht, Zwischenspeichern, Absenden

/** Startwerte, solange nichts gespeichert ist: Vorbelegung beim Anstoßen, bei der Bestandsprüfung die familienversicherten Angehörigen */
function vorbelegungVon(a: Anfrage, e: Einmalformular, b: Benutzer): Record<string, any> {
  const d: Record<string, any> = { ...(e.kontext ?? {}) };
  if (e.typ === 'BESTANDSPRUEFUNG_FAMILIE' && !d['angehoerige']) {
    d['angehoerige'] = a.store.familie.filter(f => f.hauptversicherterId === b.id && f.status === 'AKTIV').map(f => ({ angehoeriger: f.id }));
  }
  return d;
}

export function ansichtVon(a: Anfrage, e: Einmalformular) {
  const b = a.store.benutzer.find(x => x.id === e.benutzerId)!;
  const def = definition(e.typ);
  return {
    kennung: e.kennung, typ: e.typ, titel: def.titel, anlass: e.anlass, frist: e.gueltigBis, status: e.status, folge: folgeText(def), name: voller(b),
    daten: e.daten ?? vorbelegungVon(a, e, b), kontext: formularKontext(a, b), hatKonto: b.konto === 'AKTIV',
  };
}

export async function ansicht(a: Anfrage) {
  begrenzen('ansicht', 120);
  return ansichtVon(a, await zugang(a));
}

/** Formularbeschreibung für den Assistenten – nur mit Angaben der Person selbst (keine Vorgänge) */
export function beschreibungVon(a: Anfrage, e: Einmalformular) {
  const b = a.store.benutzer.find(x => x.id === e.benutzerId)!;
  const k = kontextFuer(a, b);
  const adr = b.adresse;
  // Für die Eingangsbestätigung: nur Angaben, die ohnehin im Brief stehen
  const antragsteller = { name: voller(b), versichertennummer: b.versichertennummer, anschrift: adr ? `${adr.strasse} ${adr.hausnummer}, ${adr.plz} ${adr.ort}` : '',
    geburtsdatum: '', vorgangskennung: e.kennung };
  return { ...formularBeschreibung(definition(e.typ), { ...k, vorgaenge: [] }), entwurfErlaubt: false, antragsteller };
}

export function pruefungVon(a: Anfrage, e: Einmalformular) {
  const b = a.store.benutzer.find(x => x.id === e.benutzerId)!;
  const def = definition(e.typ);
  const daten: Record<string, any> = a.body?.daten || {};
  const letzter = def.schritte.length - 1;
  const schritt = typeof a.body?.schritt === 'number' ? Math.max(0, Math.min(a.body.schritt, letzter)) : letzter;
  const kontext = formularKontext(a, b);
  const fehler = def.schritte.slice(0, schritt + 1).flatMap((_, i) => pruefeFormular(def, daten, i, kontext));
  return { gueltig: !fehler.length, fehler, hinweise: [] };
}

export async function beschreibung(a: Anfrage) {
  begrenzen('ansicht', 120);
  return beschreibungVon(a, await zugang(a));
}

export async function pruefung(a: Anfrage) {
  begrenzen('ansicht', 120);
  return pruefungVon(a, await zugang(a));
}

export function zwischenspeichernFuer(e: Einmalformular, daten: any) {
  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) throw new ApiFehler(400, 'Keine Angaben übermittelt.');
  if (JSON.stringify(daten).length > MAX_DATEN_ZEICHEN) throw new ApiFehler(413, 'Die Angaben sind zu umfangreich.');
  e.daten = daten;
  e.status = 'ZWISCHENGESPEICHERT';
}

export async function zwischenspeichern(a: Anfrage) {
  zwischenspeichernFuer(await zugang(a), a.body?.daten);
  return { ok: true };
}

/** Personenfelder (auch in Listen) dürfen nur die Person selbst oder ihre eigenen familienversicherten Angehörigen nennen */
function personenPruefen(felder: FeldDef[], daten: Record<string, any>, erlaubt: Set<string>) {
  for (const feld of felder) {
    const wert = daten?.[feld.name];
    if ((feld.typ === 'person' || feld.typ === 'kind') && typeof wert === 'string' && wert) {
      if (!erlaubt.has(wert) || (feld.typ === 'kind' && wert === 'SELBST')) throw new ApiFehler(400, 'Bitte wählen Sie eine Person aus der Liste.', feld.name, 'VALIDIERUNG');
    }
    if (feld.typ === 'liste' && Array.isArray(wert)) for (const eintrag of wert) personenPruefen(feld.unterfelder ?? [], eintrag, erlaubt);
    if (feld.typ === 'gruppe' && wert && typeof wert === 'object') personenPruefen(feld.unterfelder ?? [], wert, erlaubt);
  }
}

/** Dateien der Dateifelder übernehmen: nur ohne Eigentümer (Upload ohne Konto) oder der Person selbst – nie Dateien anderer */
function dateienUebernehmen(a: Anfrage, def: FormularDef, daten: Record<string, any>, b: Benutzer): Anhang[] {
  const alle: Anhang[] = [];
  for (const feld of def.schritte.flatMap(x => x.felder).filter(x => x.typ === 'datei')) {
    for (const d of daten[feld.name] || []) {
      const datei = (a.store.dateien || []).find(x => x.id === d?.id);
      if (!datei || (datei.benutzerId && datei.benutzerId !== b.id)) throw new ApiFehler(400, 'Eine Datei liegt uns nicht vor. Bitte laden Sie sie erneut hoch.', feld.name, 'DATEI_UNBEKANNT');
      if (!datei.benutzerId) datei.benutzerId = b.id;
      alle.push({ id: datei.id, name: datei.name, groesseBytes: datei.groesseBytes, mimeType: datei.mimeType, hochgeladenAm: datei.hochgeladenAm, feld: feld.name } as any);
    }
  }
  return alle;
}

export function absendenFuer(a: Anfrage, e: Einmalformular, roh: any, weg: 'BRIEF' | 'KONTO') {
  const b = a.store.benutzer.find(x => x.id === e.benutzerId)!;
  const def = definition(e.typ);
  const daten: Record<string, any> = roh && typeof roh === 'object' ? roh : {};
  const kontext = formularKontext(a, b);
  const fehler = pruefeFormular(def, daten, undefined, kontext);
  if (fehler.length) throw new ApiFehler(400, fehler[0].meldung, fehler[0].feld, 'VALIDIERUNG', fehler);
  const bereinigt: Record<string, any> = { ...bereinige(def, daten, kontext), einmalformular: e.kennung };
  const erlaubt = new Set(['SELBST', ...a.store.familie.filter(f => f.hauptversicherterId === b.id && f.status === 'AKTIV').map(f => f.id)]);
  for (const schritt of def.schritte) personenPruefen(schritt.felder, bereinigt, erlaubt);
  const anhaenge = dateienUebernehmen(a, def, bereinigt, b);
  const v = neuerVorgang(b, e.typ as any, def.kurz, bereinigt, anhaenge);
  v.zustaendig = def.zustaendig;
  statusSetzen(v, 'EINGEREICHT', weg === 'BRIEF' ? 'Fragebogen mit Brief-PIN beantwortet' : 'Fragebogen im Online-Konto beantwortet', voller(b));
  eingangErfassen(a.store, v);
  // Fachliche Auswertung: sofort erledigt oder Prüfung durch das Team (keine automatische Entscheidung)
  const aw = absendenAuswerten(a, b, e.typ, bereinigt, v);
  v.daten['auswertung'] = aw.ergebnis;
  if (v.verarbeitung) v.verarbeitung.manuell = true;
  if (aw.status) {
    statusSetzen(v, aw.status, aw.statusText!, 'Automatische Prüfung');
    (v as any).bescheidAm = heuteIso();
  }
  versenden('BRIEF', anschrift(b), `Ihre Antwort: ${def.titel}`, `${anrede(b)},\n\n${aw.brief}\n\nVorgangsnummer: ${v.vorgangsnummer}\n\nMit freundlichen Grüßen\nIhre VitaPlus`,
    undefined, { id: b.id, ohneAnmeldung: true });
  Object.assign(e, { status: 'ABGESENDET', pinHash: null, daten: bereinigt, vorgangId: v.id, abgesendet: jetztIso(), weg });
  a.store.einmalZugaenge = zugaenge(a.store).filter(z => z.einmalformularId !== e.id);
  protokollieren({ benutzerId: b.id, ereignis: 'EINMALFORMULAR_ABGESENDET', details: `${e.kennung} beantwortet (${weg === 'BRIEF' ? 'Brief-PIN' : 'Online-Konto'})` });
  // Anschlussversicherung: Beitrag nach den Einnahmen – Einkommensanfrage gleich mitschicken
  if (e.typ === 'STATUSKLAERUNG' && aw.ergebnis['ergebnis'] === 'ANSCHLUSSVERSICHERUNG') {
    void anstossen(a.store, b, 'EINKOMMENSANFRAGE', 'Ihre Versicherung setzt sich als freiwillige Mitgliedschaft fort. Bitte teilen Sie uns Ihre Einnahmen mit.',
      'Mitgliedschaft & Beiträge').then(() => persistieren()).catch(() => undefined);
  }
  return { vorgangId: v.id, vorgangsnummer: v.vorgangsnummer, eingang: jetztIso(), titel: def.titel, daten: bereinigt };
}

export async function absenden(a: Anfrage) {
  begrenzen('absenden', 20);
  return absendenFuer(a, await zugang(a), a.body?.daten, 'BRIEF');
}

export async function abmelden(a: Anfrage) {
  const token = (a.einmalToken ?? '').trim();
  if (token) {
    const hash = await sha256(token);
    a.store.einmalZugaenge = zugaenge(a.store).filter(z => z.tokenHash !== hash);
  }
  return { ok: true };
}

/** Demo: Fragebogen an eine Person anstoßen */
export async function demoAnstossen(a: Anfrage) {
  if (!laufzeit.demo) throw new ApiFehler(404, 'Die angeforderte Ressource wurde nicht gefunden.');
  const vnr = String(a.body?.versichertennummer ?? '').trim().toUpperCase();
  const b = a.benutzer?.rolle === 'VERSICHERTER' ? a.benutzer : a.store.benutzer.find(x => (x.versichertennummer ?? '').toUpperCase() === vnr);
  if (!b) throw new ApiFehler(404, 'Versicherte Person nicht gefunden.', 'versichertennummer');
  const vorbelegung = a.body?.typ === 'STATUSKLAERUNG' ? { endeDatum: plusTageIso(heuteIso(), -1) } : undefined;
  const e = await anstossen(a.store, b, a.body?.typ, a.body?.anlass, 'Demo', undefined, vorbelegung);
  return { id: e.id, kennung: e.kennung, gueltigBis: e.gueltigBis };
}

// ------------------------------------------------------------------ Online-Konto (derselbe Fragebogen als Aufgabe)

async function eigenes(a: Anfrage): Promise<Einmalformular> {
  const b = a.benutzer!;
  await nachholen(a.store, b.id);
  const kennung = String(a.params['kennung'] ?? '').toUpperCase();
  const e = liste(a.store).find(x => x.kennung === kennung && x.benutzerId === b.id && OFFEN.includes(x.status));
  if (!e) throw new ApiFehler(404, 'Dieser Fragebogen ist nicht (mehr) offen.');
  return e;
}

export async function kontoListe(a: Anfrage): Promise<OffenerFragebogen[]> {
  const b = a.benutzer!;
  await nachholen(a.store, b.id);
  return liste(a.store).filter(e => e.benutzerId === b.id && OFFEN.includes(e.status))
    .map(e => ({ kennung: e.kennung, typ: e.typ, titel: definition(e.typ).titel, anlass: e.anlass, frist: e.gueltigBis, status: e.status }));
}

export async function kontoAnsicht(a: Anfrage) {
  return ansichtVon(a, await eigenes(a));
}

export async function kontoDefinition(a: Anfrage) {
  return beschreibungVon(a, await eigenes(a));
}

export async function kontoPruefung(a: Anfrage) {
  return pruefungVon(a, await eigenes(a));
}

export async function kontoZwischenstand(a: Anfrage) {
  zwischenspeichernFuer(await eigenes(a), a.body?.daten);
  return { ok: true };
}

export async function kontoAbsenden(a: Anfrage) {
  return absendenFuer(a, await eigenes(a), a.body?.daten, 'KONTO');
}

// ------------------------------------------------------------------ Sachbearbeitung

const GELB_ARBEITSTAGE = 3;

function ampel(e: Einmalformular, b: Benutzer | undefined): string | null {
  if (!OFFEN.includes(e.status)) return null;
  const heute = heuteIso();
  if (heute > e.gueltigBis) return 'ROT';
  const land = b ? bundesland(b) : undefined;
  let tage = 0;
  for (let d = plusTageIso(heute, 1); d <= e.gueltigBis && tage <= GELB_ARBEITSTAGE; d = plusTageIso(d, 1)) if (istArbeitstag(d, land)) tage++;
  return tage <= GELB_ARBEITSTAGE ? 'GELB' : 'GRUEN';
}

export async function sbListe(a: Anfrage) {
  await nachholenAlle(a.store);
  const status = a.query.get('status') || '';
  const typ = a.query.get('typ') || '';
  const q = (a.query.get('q') || '').trim().toLowerCase();
  const eintraege = liste(a.store).filter(e => !status || (status === 'OFFEN' ? OFFEN.includes(e.status) : e.status === status))
    .filter(e => !typ || e.typ === typ)
    .map(e => ({ e, b: a.store.benutzer.find(x => x.id === e.benutzerId) }))
    .filter(({ e, b }) => !q || [b ? voller(b) : '', b?.versichertennummer ?? '', e.kennung].some(t => t.toLowerCase().includes(q)))
    .map(({ e, b }) => ({
      id: e.id, kennung: e.kennung, typ: e.typ, titel: definition(e.typ).kurz, name: b ? voller(b) : '', versichertennummer: b?.versichertennummer ?? '',
      onlineKonto: b?.konto === 'AKTIV', anlass: e.anlass, status: e.status, versendet: e.versendet, frist: e.gueltigBis, erinnert: e.erinnert ?? null,
      fehlversuche: e.fehlversuche, weg: e.weg ?? null, vorgangId: e.vorgangId ?? null, von: e.von ?? null, ampel: ampel(e, b),
    }));
  return { eintraege, typen: EINMALFORMULARE.map(d => ({ code: d.code, titel: d.titel })) };
}

export async function sbAnstossen(a: Anfrage) {
  const vnr = String(a.body?.versichertennummer ?? '').trim().toUpperCase();
  if (!vnr) throw new ApiFehler(400, 'Bitte geben Sie die Versichertennummer an.', 'versichertennummer');
  const b = a.store.benutzer.find(x => x.rolle === 'VERSICHERTER' && (x.versichertennummer ?? '').toUpperCase() === vnr);
  if (!b) throw new ApiFehler(404, 'Zu dieser Versichertennummer gibt es keine versicherte Person.', 'versichertennummer');
  const typ = String(a.body?.typ ?? '').trim();
  if (!typ) throw new ApiFehler(400, 'Bitte wählen Sie einen Fragebogen.', 'typ');
  const anlass = String(a.body?.anlass ?? '').trim();
  if (anlass.length < 5) throw new ApiFehler(400, 'Bitte geben Sie den Anlass an (wird im Brief genannt).', 'anlass');
  const e = await anstossen(a.store, b, typ, anlass, voller(a.benutzer!));
  return { id: e.id, kennung: e.kennung, gueltigBis: e.gueltigBis };
}

function sbEintrag(a: Anfrage): Einmalformular {
  const e = liste(a.store).find(x => x.id === a.params['id']);
  if (!e) throw new ApiFehler(404, 'Fragebogen nicht gefunden.');
  return e;
}

export async function sbSperren(a: Anfrage) {
  const e = sbEintrag(a);
  const art = a.body?.art ?? 'GESPERRT';
  if (art !== 'GESPERRT' && art !== 'WIDERRUFEN') throw new ApiFehler(400, 'Unbekannte Aktion.', 'art');
  if (!OFFEN.includes(e.status)) throw new ApiFehler(409, 'Dieser Fragebogen ist nicht mehr offen.');
  e.status = art;
  e.pinHash = null;
  a.store.einmalZugaenge = zugaenge(a.store).filter(z => z.einmalformularId !== e.id);
  protokollieren({ benutzerId: e.benutzerId, ereignis: art === 'GESPERRT' ? 'EINMALFORMULAR_GESPERRT' : 'EINMALFORMULAR_WIDERRUFEN',
    details: `${e.kennung} ${art === 'GESPERRT' ? 'gesperrt' : 'widerrufen'} durch ${voller(a.benutzer!)}` });
  return { ok: true };
}

export async function sbNeuerBrief(a: Anfrage) {
  const e = sbEintrag(a);
  if (!OFFEN.includes(e.status) && e.status !== 'GESPERRT') {
    throw new ApiFehler(409, 'Für einen abgesendeten, abgelaufenen oder widerrufenen Fragebogen gibt es keinen neuen Brief. Stoßen Sie ihn neu an.');
  }
  return { ok: true, gueltigBis: await pinErneuern(a.store, e, false) };
}

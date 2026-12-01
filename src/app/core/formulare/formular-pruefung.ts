import { grenzwerte } from '../grenzwerte';
import { addTage, alterAm, heute, parseIso, toIso } from '../util/datum';
import { istEmailGueltig, istIbanGueltig, istTelefonGueltig } from '../util/pruefungen';
import { Bedingung, Berechnung, FeldDef, FormularDef, Option, SchrittDef, Vergleich } from './formular-typen';

export interface FeldFehler {
  /** Pfad des Feldes, z. B. „vorname“, „einkommen.minijob“ oder „personen[1].geburtsdatum“ */
  feld: string;
  meldung: string;
}

// ---------------------------------------------------------------- Werte und Bedingungen

/** Wert unter einem Punktpfad (z. B. „einkommen.minijob“) */
export function wertAn(daten: any, pfad: string): any {
  let w = daten;
  for (const teil of pfad.split('.')) {
    if (w === undefined || w === null || typeof w !== 'object') return undefined;
    w = w[teil];
  }
  return w;
}

export function leer(w: any): boolean {
  return w === undefined || w === null || w === '' || (Array.isArray(w) && w.length === 0) || w === false;
}

function zahl(w: any): number | null {
  if (w === undefined || w === null || w === '' || typeof w === 'boolean') return null;
  const n = Number(w);
  return Number.isNaN(n) ? null : n;
}

function gleich(a: any, b: any): boolean {
  return a === b || (typeof a === 'number' && typeof b === 'number' && a === b);
}

function vergleichErfuellt(b: Vergleich, daten: any): boolean {
  const w = wertAn(daten, b.feld);
  if (b.gesetzt !== undefined) return b.gesetzt ? !leer(w) : leer(w);
  if (b.gleich !== undefined) return gleich(w, b.gleich);
  if (b.ungleich !== undefined) return !gleich(w, b.ungleich);
  if (b.in) return b.in.some(x => gleich(w, x));
  if (b.nichtIn) return !b.nichtIn.some(x => gleich(w, x));
  const n = zahl(w);
  if (b.groesser !== undefined) return n !== null && n > b.groesser;
  if (b.kleiner !== undefined) return n !== null && n < b.kleiner;
  if (b.mindestens !== undefined) return n !== null && n >= b.mindestens;
  if (b.hoechstens !== undefined) return n !== null && n <= b.hoechstens;
  return true;
}

/** Bedingung auf den Daten einer Ebene (Formular bzw. Listeneintrag) auswerten */
export function bedingungErfuellt(b: Bedingung, daten: any): boolean {
  if ('alle' in b) return b.alle.every(x => bedingungErfuellt(x, daten));
  if ('eine' in b) return b.eine.some(x => bedingungErfuellt(x, daten));
  if ('nicht' in b) return !bedingungErfuellt(b.nicht, daten);
  return vergleichErfuellt(b, daten);
}

/** sichtbarWenn als eine Bedingung (Liste = alle) */
export function sichtbarkeit(b: Bedingung | Bedingung[] | undefined): Bedingung | undefined {
  if (!b) return undefined;
  return Array.isArray(b) ? (b.length === 1 ? b[0] : { alle: b }) : b;
}

export function istSichtbar(feld: FeldDef | SchrittDef, daten: any): boolean {
  const b = sichtbarkeit(feld.sichtbarWenn);
  return !b || bedingungErfuellt(b, daten);
}

/** Pflichtfeld bei den aktuellen Angaben (sichtbar vorausgesetzt) */
export function istPflicht(feld: FeldDef, daten: any): boolean {
  if (feld.pflichtWenn) return bedingungErfuellt(feld.pflichtWenn, daten);
  return !!feld.pflicht;
}

// ---------------------------------------------------------------- Berechnete Werte

/** Wert für eine Berechnung: „/pfad“ = Formular, „_kontext.…“ = Kontextdaten, sonst relativ zur Ebene */
function operand(pfad: string | number, ebene: any, wurzel: any): any {
  if (typeof pfad === 'number') return pfad;
  if (pfad.startsWith('/')) return wertAn(wurzel, pfad.slice(1));
  if (pfad.startsWith('_kontext.')) return wertAn(wurzel, pfad);
  return wertAn(ebene, pfad);
}

function datumOder(w: any, ersatz: Date): Date {
  return typeof w === 'string' && /^\d{4}-\d{2}-\d{2}/.test(w) ? parseIso(w) : ersatz;
}

function berechne(b: Berechnung, ebene: any, wurzel: any): any {
  switch (b.art) {
    case 'alter': {
      const g = operand(b.geburtsdatum, ebene, wurzel);
      if (typeof g !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(g)) return undefined;
      return alterAm(g, datumOder(b.stichtag ? operand(b.stichtag, ebene, wurzel) : undefined, heute()));
    }
    case 'summe': {
      let s = 0;
      for (const t of b.teile) s += Math.max(0, (zahl(operand(t.feld, ebene, wurzel)) ?? 0) - (t.abzug ?? 0)) * (t.faktor ?? 1);
      return Math.floor(s * 100 + 0.5) / 100;
    }
    case 'grenzwert':
      return grenzwerte(datumOder(b.stichtag ? operand(b.stichtag, ebene, wurzel) : undefined, heute()))[b.wert];
    case 'vergleich': {
      const l = zahl(operand(b.links, ebene, wurzel)), r = zahl(operand(b.rechts, ebene, wurzel));
      if (l === null || r === null) return false;
      return b.op === '>' ? l > r : b.op === '>=' ? l >= r : b.op === '<' ? l < r : b.op === '<=' ? l <= r : l === r;
    }
    case 'anzahl': {
      const liste = operand(b.liste, ebene, wurzel);
      return Array.isArray(liste) ? liste.filter(e => !b.bedingung || bedingungErfuellt(b.bedingung, e ?? {})).length : 0;
    }
    case 'kopie':
      return operand(b.quelle, ebene, wurzel);
  }
}

/** Was zu berechnen ist: Formularwerte und je Liste (Pfad über Gruppen, z. B. „familie“) die Werte der Einträge */
export interface Berechnungsplan {
  wurzel: Berechnung[];
  listen: { pfad: string; berechnet: Berechnung[] }[];
}

export function berechnungsplan(def: FormularDef): Berechnungsplan {
  const listen: Berechnungsplan['listen'] = [];
  const sammeln = (felder: FeldDef[], praefix: string) => {
    for (const f of felder) {
      if (f.typ === 'gruppe') sammeln(f.unterfelder || [], `${praefix}${f.name}.`);
      else if (f.typ === 'liste' && f.berechnet?.length) listen.push({ pfad: `${praefix}${f.name}`, berechnet: f.berechnet });
    }
  };
  sammeln(def.schritte.flatMap(s => s.felder), '');
  return { wurzel: def.berechnet || [], listen };
}

function listenAnwenden(plan: Berechnungsplan, wurzel: Record<string, any>) {
  for (const l of plan.listen) {
    const teile = l.pfad.split('.');
    let eltern: any = wurzel;
    for (const t of teile.slice(0, -1)) {
      if (!eltern[t] || typeof eltern[t] !== 'object') { eltern = null; break; }
      eltern[t] = { ...eltern[t] };
      eltern = eltern[t];
    }
    const name = teile[teile.length - 1];
    if (!eltern || !Array.isArray(eltern[name])) continue;
    eltern[name] = eltern[name].map((e: any) => {
      const eintrag = { ...(e && typeof e === 'object' ? e : {}) };
      for (const b of l.berechnet) eintrag[b.name] = berechne(b, eintrag, wurzel);
      return eintrag;
    });
  }
}

/** Kontext und berechnete Werte in die Daten rechnen (Listen vor und nach den Formularwerten). */
export function planAnwenden(plan: Berechnungsplan, daten: Record<string, any>, kontext?: Record<string, any>): Record<string, any> {
  const wurzel: Record<string, any> = { ...daten };
  if (kontext) wurzel['_kontext'] = kontext;
  listenAnwenden(plan, wurzel);
  for (const b of plan.wurzel) wurzel[b.name] = berechne(b, wurzel, wurzel);
  listenAnwenden(plan, wurzel);
  return wurzel;
}

/**
 * Daten mit Kontext und berechneten Werten (Formular und Listeneinträge). Grundlage für Sichtbarkeit und Prüfung;
 * die Werte mit „_“ werden beim Bereinigen wieder entfernt.
 */
export function mitBerechnung(def: FormularDef, daten: Record<string, any>, kontext?: Record<string, any>): Record<string, any> {
  return planAnwenden(berechnungsplan(def), daten, kontext);
}

/** Werte mit „_“ (berechnet, Kontext) auf allen Ebenen entfernen */
export function ohneBerechnung(w: any): any {
  if (Array.isArray(w)) return w.map(ohneBerechnung);
  if (w && typeof w === 'object') return Object.fromEntries(Object.entries(w).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, ohneBerechnung(v)]));
  return w;
}

// ---------------------------------------------------------------- Optionen

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Liefert die Auswahlwerte eines Feldes – feste Optionen oder zur Laufzeit ermittelte; optional nach Kontextdaten gefiltert. */
export function optionenVon(feld: FeldDef, kontext?: Record<string, any>): Option[] {
  if (feld.optionenQuelle === 'MONATSERSTE') {
    const h = heute();
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(h.getFullYear(), h.getMonth() + 1 + i, 1);
      return { wert: toIso(d), text: `1. ${MONATE[d.getMonth()]} ${d.getFullYear()}` };
    });
  }
  return (feld.optionen || []).filter(o => !o.sichtbarWenn || bedingungErfuellt(o.sichtbarWenn, { _kontext: kontext ?? {} }))
    .map(({ wert, text }) => ({ wert, text }));
}

// ---------------------------------------------------------------- Prüfung

/** Formale Prüfung eines einzelnen Wertes (ohne Unterfelder) */
export function pruefeWert(feld: FeldDef, wert: any, kontext?: Record<string, any>): string | null {
  switch (feld.typ) {
    case 'text':
    case 'textarea': {
      const s = String(wert).trim();
      if (feld.minLaenge && s.length < feld.minLaenge) return `Bitte geben Sie mindestens ${feld.minLaenge} Zeichen ein.`;
      if (feld.maxLaenge && s.length > feld.maxLaenge) return `Höchstens ${feld.maxLaenge} Zeichen erlaubt.`;
      if (feld.muster && !new RegExp(feld.muster).test(s)) return feld.musterText || 'Ungültiges Format.';
      return null;
    }
    case 'zahl':
    case 'betrag': {
      const n = Number(String(wert).replace(',', '.'));
      if (isNaN(n)) return 'Bitte geben Sie eine Zahl ein.';
      if (feld.typ === 'zahl' && !Number.isInteger(n)) return 'Bitte geben Sie eine ganze Zahl ein.';
      if (feld.min !== undefined && n < feld.min) return `Der Wert muss mindestens ${feld.min.toLocaleString('de-DE')} betragen.`;
      if (feld.max !== undefined && n > feld.max) return `Der Wert darf höchstens ${feld.max.toLocaleString('de-DE')} betragen.`;
      return null;
    }
    case 'datum': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(wert)) return 'Bitte geben Sie ein gültiges Datum ein.';
      const d = parseIso(wert);
      if (feld.nichtZukunft && d > heute()) return 'Das Datum darf nicht in der Zukunft liegen.';
      if (feld.nichtVergangenheit && d < heute()) return 'Das Datum darf nicht in der Vergangenheit liegen.';
      if (feld.maxTageZurueck !== undefined && d < addTage(heute(), -feld.maxTageZurueck)) return 'Das Datum liegt zu weit in der Vergangenheit.';
      if (feld.maxTageVoraus !== undefined && d > addTage(heute(), feld.maxTageVoraus)) return 'Das Datum liegt zu weit in der Zukunft.';
      return null;
    }
    case 'auswahl':
    case 'radio': {
      const optionen = optionenVon(feld, kontext);
      return optionen.length && !optionen.some(o => o.wert === String(wert)) ? 'Bitte wählen Sie eine gültige Option.' : null;
    }
    case 'liste': {
      if (!Array.isArray(wert)) return 'Ungültige Angabe.';
      if (feld.minEintraege && wert.length < feld.minEintraege) return `Bitte erfassen Sie mindestens ${feld.minEintraege} ${feld.eintragBezeichnung || 'Eintrag'}.`;
      if (feld.maxEintraege && wert.length > feld.maxEintraege) return `Höchstens ${feld.maxEintraege} Einträge möglich.`;
      return null;
    }
    case 'gruppe':
      return typeof wert === 'object' && !Array.isArray(wert) ? null : 'Ungültige Angabe.';
    case 'mehrfach':
      return !Array.isArray(wert) || wert.some(w => !feld.optionen?.some(o => o.wert === w)) ? 'Bitte wählen Sie gültige Optionen.' : null;
    case 'email':
      return istEmailGueltig(wert) ? null : 'Bitte geben Sie eine gültige E-Mail-Adresse ein.';
    case 'telefon':
      return istTelefonGueltig(wert) ? null : 'Bitte prüfen Sie die Telefonnummer.';
    case 'iban':
      return istIbanGueltig(wert) ? null : 'Die IBAN ist ungültig.';
    case 'datei':
      if (!Array.isArray(wert)) return 'Ungültige Dateiangabe.';
      if (feld.maxDateien && wert.length > feld.maxDateien) return `Höchstens ${feld.maxDateien} Dateien erlaubt.`;
      return null;
    default:
      return null;
  }
}

/**
 * Felder einer Ebene prüfen. Bedingungen gelten relativ zur Ebene; Gruppen sind Namensräume derselben Ebene
 * (ihre Unterfelder heißen „gruppe.feld“), Listeneinträge bilden eine neue Ebene.
 */
function pruefeFelder(felder: FeldDef[], ebene: any, objekt: any, praefix: string, gruppenPraefix: string, kontext?: Record<string, any>): FeldFehler[] {
  const fehler: FeldFehler[] = [];
  for (const feld of felder) {
    if (feld.typ === 'info' || feld.typ === 'anzeige' || !istSichtbar(feld, ebene)) continue;
    const pfad = `${praefix}${gruppenPraefix}${feld.name}`;
    const wert = objekt?.[feld.name];
    if (leer(wert) && feld.typ !== 'gruppe') {
      if (istPflicht(feld, ebene)) fehler.push({ feld: pfad, meldung: feld.typ === 'checkbox' ? 'Bitte bestätigen Sie diese Angabe.' : 'Bitte füllen Sie dieses Feld aus.' });
      continue;
    }
    const m = wert === undefined ? null : pruefeWert(feld, wert, kontext);
    if (m) {
      fehler.push({ feld: pfad, meldung: m });
      continue;
    }
    if (feld.typ === 'gruppe') {
      fehler.push(...pruefeFelder(feld.unterfelder || [], ebene, wert ?? {}, praefix, `${gruppenPraefix}${feld.name}.`, kontext));
    } else if (feld.typ === 'liste') {
      (wert as any[]).forEach((e, i) => {
        const eintrag = e && typeof e === 'object' ? e : {};
        fehler.push(...pruefeFelder(feld.unterfelder || [], eintrag, eintrag, `${pfad}[${i}].`, '', kontext));
      });
    }
  }
  return fehler;
}

/** Felder eines Schritts bzw. des ganzen Formulars prüfen; ausgeblendete Schritte entfallen. */
export function pruefeFormular(def: FormularDef, daten: Record<string, any>, nurSchritt?: number, kontext?: Record<string, any>): FeldFehler[] {
  const voll = mitBerechnung(def, daten, kontext);
  const fehler: FeldFehler[] = [];
  def.schritte.forEach((s, i) => {
    if (nurSchritt !== undefined && i !== nurSchritt) return;
    if (!istSichtbar(s, voll)) return;
    fehler.push(...pruefeFelder(s.felder, voll, voll, '', '', kontext));
  });
  return fehler;
}

/** Einzelnes Feld der obersten Ebene prüfen (erste Meldung); für Aufrufer, die nur ein Feld betrachten. */
export function pruefeFeld(feld: FeldDef, wert: any, daten: Record<string, any>): string | null {
  return pruefeFelder([feld], daten, { ...daten, [feld.name]: wert }, '', '')[0]?.meldung ?? null;
}

// ---------------------------------------------------------------- Bereinigen

function bereinigeFelder(felder: FeldDef[], ebene: any, objekt: any): Record<string, any> {
  const r: Record<string, any> = {};
  for (const feld of felder) {
    if (feld.typ === 'info' || feld.typ === 'anzeige' || feld.typ === 'datei') continue;
    if (!istSichtbar(feld, ebene)) continue;
    const w = objekt?.[feld.name];
    if (w === undefined) continue;
    if (feld.typ === 'gruppe') {
      r[feld.name] = bereinigeFelder(feld.unterfelder || [], ebene, w && typeof w === 'object' ? w : {});
    } else if (feld.typ === 'liste' && Array.isArray(w)) {
      r[feld.name] = w.map(e => {
        const eintrag = e && typeof e === 'object' ? e : {};
        return bereinigeFelder(feld.unterfelder || [], eintrag, eintrag);
      });
    } else {
      r[feld.name] = w;
    }
  }
  return r;
}

/**
 * Entfernt Werte ausgeblendeter Felder und Schritte, berechnete Werte, Kontextdaten und Dateien, damit keine
 * unnötigen Daten gespeichert werden – auch in Gruppen und Listeneinträgen.
 */
export function bereinige(def: FormularDef, daten: Record<string, any>, kontext?: Record<string, any>): Record<string, any> {
  const voll = mitBerechnung(def, daten, kontext);
  const r: Record<string, any> = {};
  for (const s of def.schritte) {
    if (!istSichtbar(s, voll)) continue;
    Object.assign(r, bereinigeFelder(s.felder, voll, voll));
  }
  return r;
}

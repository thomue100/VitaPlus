import { grenzwerte } from '../grenzwerte';
import { alterAm, heute, parseIso, toIso } from '../util/datum';
import { Bedingung, Berechnung, FeldDef, FormularDef, Option, Vergleich } from './formular-typen';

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
    case 'eintrag': {
      const liste = operand(b.liste, ebene, wurzel), gesucht = operand(b.wert, ebene, wurzel);
      if (!Array.isArray(liste) || gesucht === undefined || gesucht === null || gesucht === '') return undefined;
      return liste.find(e => e && e[b.schluessel] === gesucht)?.[b.feld];
    }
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

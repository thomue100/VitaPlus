import { Benutzer, Store } from '../models';
import { heuteIso } from '../util/datum';
import faelle from './familienfaelle.json';
import { plusMonate, plusTage } from './familienregeln';
import { mitStandard } from './seed-erweiterung';

/**
 * Testfälle zur Familienversicherung aus familienfaelle.json (dieselbe Datei lädt das Backend). Datumsangaben sind
 * relativ zum Tag des Ladens, damit „kurz vor 25“ auch in einem Jahr noch kurz vor 25 ist.
 */

const RELATIV = /^@heute((?:[+-]\d+[JMT])*)(?: (\d{2}:\d{2}))?$/;

/** „@heute-24J-10M+5T“ (optional „ 10:15“) zum Datum relativ zu heute */
export function relativesDatum(wert: string, heute: string): string {
  const m = RELATIV.exec(wert);
  if (!m) return wert;
  let d = heute;
  for (const [, vz, zahl, einheit] of m[1].matchAll(/([+-])(\d+)([JMT])/g)) {
    const n = Number(zahl) * (vz === '-' ? -1 : 1);
    d = einheit === 'J' ? plusMonate(d, 12 * n) : einheit === 'M' ? plusMonate(d, n) : plusTage(d, n);
  }
  return m[2] ? `${d}T${m[2]}:00` : d;
}

function aufloesen(w: any, heute: string): any {
  if (typeof w === 'string') return w.startsWith('@heute') ? relativesDatum(w, heute) : w;
  if (Array.isArray(w)) return w.map(x => aufloesen(x, heute));
  if (w && typeof w === 'object') return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, aufloesen(v, heute)]));
  return w;
}

export function familienfaelleEinspielen(s: Store, heute = heuteIso()): Store {
  const f = aufloesen(faelle, heute) as Record<string, any[]>;
  for (const b of f['benutzer']) s.benutzer.push(mitStandard(b as Partial<Benutzer>));
  for (const a of f['familieAendern']) {
    const p = s.familie.find(x => x.id === a['id']);
    if (p) Object.assign(p, a);
  }
  s.familie.push(...(f['familie'] as any[]));
  s.karten.push(...(f['karten'] as any[]));
  s.vorgaenge.push(...(f['vorgaenge'] as any[]));
  s.nachrichten.push(...(f['nachrichten'] as any[]));
  return s;
}

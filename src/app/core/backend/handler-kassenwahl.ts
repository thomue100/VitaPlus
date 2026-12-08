import { grenzwerte } from '../grenzwerte';
import * as F from '../kassenwahlfristen';
import { Benutzer } from '../models';
import { heuteIso } from '../util/datum';
import { bundesland, OHNE_LAND } from '../util/kalender';
import { Anfrage, ApiFehler, Route } from './api-kontext';
import { beitritt, bescheinigung, Kontext, kuendigung } from './kassenwahlregeln';

const isoOderNull = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

/** Freiwilliges Mitglied: so versichert, selbstständig oder als Beschäftigter über der Jahresarbeitsentgeltgrenze */
export function freiwilligesMitglied(b: Benutzer): boolean {
  return b.versicherungsart === 'FREIWILLIG' || b.beschaeftigung === 'SELBSTSTAENDIG'
    || (b.beschaeftigung === 'ANGESTELLT' && (Number(b.bruttoMonat) || 0) * 12 > grenzwerte(heuteIso()).jahresarbeitsentgeltgrenze);
}

/** Kontext eines Mitglieds der VitaPlus (Kündigung, Bescheinigung) – wie Kassenwahlkontext.mitglied */
export function kassenwahlKontext(b: Benutzer): Kontext {
  return {
    heute: heuteIso(), bundesland: bundesland(b as any), geburtsdatum: isoOderNull(b.geburtsdatum), versicherungsart: (b.versicherungsart as string) ?? null,
    freiwillig: freiwilligesMitglied(b), mitgliedSeit: isoOderNull(b.mitgliedSeit), mitgliedBis: isoOderNull(b.mitgliedBis), zusatzbeitraege: F.verlauf([]),
  };
}

/** Kontext des öffentlichen Wechselrechners aus den Angaben der Person – wie Kassenwahlkontext.rechner */
function rechnerKontext(k: Record<string, any> | undefined, beitrittSicht: boolean): Kontext {
  const verlauf: F.Zusatzbeitrag[] = [];
  for (const z of Array.isArray(k?.['zusatzbeitraege']) ? k!['zusatzbeitraege'] : []) {
    const ab = isoOderNull(z?.ab);
    if (ab) verlauf.push({ ab, satz: Number(z.satz) || 0, bekanntgabe: isoOderNull(z.bekanntgabe) });
  }
  verlauf.sort((a, b) => (a.ab < b.ab ? -1 : a.ab > b.ab ? 1 : 0));
  return {
    heute: heuteIso(), bundesland: k?.['bundesland'] || OHNE_LAND, geburtsdatum: isoOderNull(k?.['geburtsdatum']), versicherungsart: k?.['versicherungsart'] ?? '',
    freiwillig: k?.['freiwillig'] === true, mitgliedSeit: isoOderNull(k?.['mitgliedSeit']), mitgliedBis: null,
    zusatzbeitraege: beitrittSicht ? verlauf : F.verlauf([]),
  };
}

function fristen() {
  return {
    bindungMonate: F.BINDUNG_MONATE, kuendigungMonate: F.KUENDIGUNG_MONATE, rueckmeldungTage: F.RUECKMELDUNG_TAGE, wahlPflichtTage: F.WAHL_PFLICHT_TAGE,
    beitrittMonate: F.BEITRITT_MONATE, wahlrechtAbJahre: F.WAHLRECHT_AB_JAHRE, vorausMonate: F.VORAUS_MONATE,
    zusatzbeitraege: F.ZUSATZBEITRAEGE, zusatzbeitragAktuell: F.zusatzbeitragAm(F.ZUSATZBEITRAEGE, heuteIso()),
  };
}

function rechner(a: Anfrage) {
  const b = a.body || {};
  const angaben = b.angaben && typeof b.angaben === 'object' ? b.angaben : {};
  switch (b.sicht) {
    case 'BEITRITT': return { ergebnis: beitritt(angaben, rechnerKontext(b.kontext, true)) };
    case 'KUENDIGUNG': return { ergebnis: kuendigung(angaben, rechnerKontext(b.kontext, false)) };
    default: throw new ApiFehler(400, 'Unbekannte Sicht.', 'sicht');
  }
}

function vorpruefung(a: Anfrage) {
  const k = kassenwahlKontext(a.benutzer!);
  switch (a.params['sicht']) {
    case 'kuendigung': return { ergebnis: kuendigung(a.body || {}, k) };
    case 'bescheinigung': return { ergebnis: bescheinigung(a.body || {}, k) };
    default: throw new ApiFehler(404, 'Unbekannte Vorprüfung.', 'sicht');
  }
}

export const KASSENWAHL_ROUTEN: Route[] = [
  { methode: 'GET', muster: '/api/kassenwahl/fristen', handler: fristen, oeffentlich: true },
  { methode: 'POST', muster: '/api/kassenwahl/rechner', handler: rechner, oeffentlich: true },
  { methode: 'POST', muster: '/api/kassenwahl/vorpruefung/:sicht', handler: vorpruefung, rolle: 'VERSICHERTER' },
];

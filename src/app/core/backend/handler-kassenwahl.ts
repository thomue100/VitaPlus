import { grenzwerte } from '../grenzwerte';
import * as F from '../kassenwahlfristen';
import { Benutzer, Kassenwahlmeldung, KassenwahlStatus, Store } from '../models';
import { heuteIso } from '../util/datum';
import { bundesland, OHNE_LAND } from '../util/kalender';
import { Anfrage, ApiFehler, anrede, postfachNachricht, Route, versenden, voller } from './api-kontext';
import { db, neueId } from './db';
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
    freiwillig: freiwilligesMitglied(b), mitgliedSeit: isoOderNull(b.mitgliedSeit), mitgliedBis: isoOderNull(b.mitgliedBis), zusatzbeitraege: verlaufVitaPlus(),
  };
}

/** Kontext eines Beitritts über den Mitgliedsantrag – wie Kassenwahlkontext.beitritt (ohne Verlauf der bisherigen Kasse) */
export function beitrittKontext(): Kontext {
  return { heute: heuteIso(), bundesland: OHNE_LAND, geburtsdatum: null, versicherungsart: null, freiwillig: false, mitgliedSeit: null, mitgliedBis: null, zusatzbeitraege: [] };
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
    zusatzbeitraege: beitrittSicht ? verlauf : verlaufVitaPlus(),
  };
}

function fristen() {
  return {
    bindungMonate: F.BINDUNG_MONATE, kuendigungMonate: F.KUENDIGUNG_MONATE, rueckmeldungTage: F.RUECKMELDUNG_TAGE, wahlPflichtTage: F.WAHL_PFLICHT_TAGE,
    beitrittMonate: F.BEITRITT_MONATE, wahlrechtAbJahre: F.WAHLRECHT_AB_JAHRE, vorausMonate: F.VORAUS_MONATE,
    zusatzbeitraege: verlaufVitaPlus(), zusatzbeitragAktuell: F.zusatzbeitragAm(verlaufVitaPlus(), heuteIso()),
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

// ------------------------------------------------------------------ Meldeverfahren (wie Meldeverfahren.java)

const DEMO = ' (Demo)';
/** Erhöhung des Zusatzbeitrags durch das Demo-Werkzeug, in Prozentpunkten */
export const DEMO_ERHOEHUNG = 0.3;

const datumText = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const prozent = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
function plusTage(iso: string, tage: number): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + tage));
  return d.toISOString().slice(0, 10);
}
function naechsterMonatserster(iso: string): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7), 1));
  return d.toISOString().slice(0, 10);
}
function monatsende(iso: string): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7), 0));
  return d.toISOString().slice(0, 10);
}

function meldungen(s: Store = db()): Kassenwahlmeldung[] {
  return (s.kassenwahlmeldungen ??= []);
}

function aenderungen(s: Store = db()) {
  return (s.zusatzbeitragsaenderungen ??= []);
}

/** Zusatzbeitragsverlauf der VitaPlus einschließlich der Änderungen im Testbestand – wie Kassenwahlkontext.verlauf */
export function verlaufVitaPlus(): F.Zusatzbeitrag[] {
  return F.verlauf(aenderungen().map(z => ({ ab: z.ab, satz: z.satz, bekanntgabe: z.bekanntgabe })));
}

function schritt(m: Kassenwahlmeldung, status: KassenwahlStatus | null, von: string, text: string) {
  if (status) m.status = status;
  m.verlauf.push({ datum: heuteIso(), status: status ?? m.status, von, text });
}

const offenerStatus = (m: Kassenwahlmeldung) => m.status === 'GEMELDET' || m.status === 'BESTAETIGT';
const offeneZuerst = (l: Kassenwahlmeldung[]) => [...l].sort((a, b) => (offenerStatus(a) ? 0 : 1) - (offenerStatus(b) ? 0 : 1));

function anschrift(b: Benutzer): string {
  const a = b.adresse;
  return a ? `${voller(b)}, ${a.strasse ?? ''} ${a.hausnummer ?? ''}, ${a.plz ?? ''} ${a.ort ?? ''}` : voller(b);
}

/** Wechsel eines Mitglieds weg von der VitaPlus: Termine nach den Kassenwahlregeln, Eingang der Wahlerklärung heute. */
/** Läuft für das Mitglied schon ein Wechsel (gemeldet oder bestätigt)? */
export function laufenderWechsel(benutzerId: string): boolean {
  return meldungen().some(m => m.benutzerId === benutzerId && offenerStatus(m));
}

export function abgang(b: Benutzer, angaben: Record<string, unknown>, vorgangId?: string): Kassenwahlmeldung {
  if (laufenderWechsel(b.id)) {
    throw new ApiFehler(409, 'Es läuft bereits ein Kassenwechsel. Warten Sie die Antwort der anderen Krankenkasse ab.', 'neueKasse');
  }
  const a: Record<string, unknown> = { ...(angaben && typeof angaben === 'object' ? angaben : {}), wahlerklaerungAm: heuteIso() };
  const e = kuendigung(a, kassenwahlKontext(b));
  if (e.einstufung === 'NICHT_MOEGLICH' || e.einstufung === 'PRUEFUNG') {
    const g = e.gruende.find(x => x.art === e.einstufung) ?? { text: e.ergebnisText, feld: undefined as unknown as string };
    throw new ApiFehler(400, g.text, g.feld ?? undefined);
  }
  if (!e.meldung || !e.endeBisher || !e.beginnNeu) {
    throw new ApiFehler(400, 'Ohne Wechsel zu einer anderen gesetzlichen Krankenkasse gibt es kein Meldeverfahren. Bitte nutzen Sie dafür die Kündigung.', 'grund');
  }
  const kasse = String(a['neueKasse'] ?? '').trim();
  const m: Kassenwahlmeldung = {
    id: neueId('kw'), richtung: 'ABGANG', status: 'GEMELDET', art: e.art!, andereKasse: kasse, demo: true,
    eingang: e.eingang!, rueckmeldungBis: e.rueckmeldungBis ?? plusTage(e.eingang!, F.RUECKMELDUNG_TAGE), endeBisher: e.endeBisher, beginnNeu: e.beginnNeu,
    ergebnisText: e.ergebnisText, verlauf: [], benutzerId: b.id, ...(vorgangId ? { vorgangId } : {}), name: voller(b), grund: String(a['grund'] ?? '').trim(),
  };
  schritt(m, null, voller(b), `Wechsel zur ${kasse}${DEMO} gewählt (Wahlerklärung vom ${datumText(e.eingang!)}).`);
  schritt(m, 'GEMELDET', 'VitaPlus', `Wechsel erfasst – ${e.ergebnisText} Sobald die ${kasse}${DEMO}`
    + ` die Aufnahme meldet, bestätigt die VitaPlus das Ende der Mitgliedschaft zum ${datumText(e.endeBisher)}.`);
  meldungen().unshift(m);
  return m;
}

/** Wechsel zur VitaPlus: Meldung an die bisherige Kasse (Mitgliedsantrag über die Website) */
export function zugang(vorgangId: string, name: string, email: string | undefined, bisherigeKasse: string, beginn: string): Kassenwahlmeldung {
  const heute = heuteIso();
  const m: Kassenwahlmeldung = {
    id: neueId('kw'), richtung: 'ZUGANG', status: 'GEMELDET', art: 'ORDENTLICH', andereKasse: bisherigeKasse, demo: true, vorgangId, name,
    ...(email ? { email } : {}), eingang: heute, rueckmeldungBis: plusTage(heute, F.RUECKMELDUNG_TAGE), endeBisher: plusTage(beginn, -1), beginnNeu: beginn, verlauf: [],
  };
  schritt(m, 'GEMELDET', 'VitaPlus', `Mitgliedschaft ab ${datumText(beginn)} elektronisch an die ${bisherigeKasse}${DEMO}`
    + ` gemeldet. Die Rückmeldung ist bis ${datumText(plusTage(heute, F.RUECKMELDUNG_TAGE))} fällig.`);
  meldungen().unshift(m);
  return m;
}

function bestaetigt(m: Kassenwahlmeldung, automatisch: boolean) {
  const kasse = m.andereKasse;
  const von = kasse + DEMO + (automatisch ? ', automatisch nach Ablauf der Rückmeldefrist' : '');
  const ende = datumText(m.endeBisher), beginn = datumText(m.beginnNeu);
  if (m.richtung === 'ZUGANG') {
    schritt(m, null, von, `Kündigungsbestätigung: Die Mitgliedschaft bei der ${kasse} endet am ${ende}.`);
    schritt(m, 'BESTAETIGT', 'VitaPlus', `Wechsel bestätigt – die Mitgliedschaft bei der VitaPlus beginnt am ${beginn}.`
      + ' Der Arbeitgeber ruft die Mitgliedsbescheinigung elektronisch ab.');
    if (m.email) {
      versenden('EMAIL', m.email, 'Ihr Wechsel zur VitaPlus ist bestätigt',
        `Guten Tag ${m.name},\n\nIhre bisherige Krankenkasse (${kasse}${DEMO}) hat das Ende Ihrer Mitgliedschaft zum ${ende} bestätigt.`
        + ` Ihre Mitgliedschaft bei der VitaPlus beginnt am ${beginn}.\n\n`
        + 'Sie müssen nichts weiter tun: Ihr Arbeitgeber ruft die Mitgliedsbescheinigung elektronisch bei uns ab.\n\nIhre VitaPlus');
    }
    return;
  }
  schritt(m, null, von, `Aufnahme zum ${beginn} bestätigt.`);
  schritt(m, 'BESTAETIGT', 'VitaPlus', `Ende der Mitgliedschaft zum ${ende} an die ${kasse}${DEMO} zurückgemeldet.`);
  const b = db().benutzer.find(x => x.id === m.benutzerId);
  if (!b) return;
  b.mitgliedBis = m.endeBisher;
  const text = `${anrede(b)},\n\nIhre neue Krankenkasse, die ${kasse}${DEMO}, hat Ihre Aufnahme zum ${beginn}`
    + ` gemeldet. Wir bestätigen das Ende Ihrer Mitgliedschaft bei der VitaPlus zum ${ende}.\n\n`
    + `Ihr Arbeitgeber ruft die Mitgliedsbescheinigung Ihrer neuen Kasse elektronisch ab. Ihre Gesundheitskarte der VitaPlus gilt bis zum ${ende}`
    + '.\n\nMit freundlichen Grüßen\nIhre VitaPlus';
  postfachNachricht(b.id, `Kündigungsbestätigung zum ${ende}`, text, { kategorie: 'MITGLIEDSCHAFT', absender: 'VitaPlus Mitgliedschaft' });
  versenden('BRIEF', anschrift(b), `Kündigungsbestätigung zum ${ende}`, text, undefined, { id: b.id });
}

function abgelehnt(m: Kassenwahlmeldung) {
  const kasse = m.andereKasse;
  if (m.richtung === 'ZUGANG') {
    m.ablehnungsgrund = `Bei der ${kasse} ist unter diesen Angaben keine Mitgliedschaft bekannt.`;
    schritt(m, 'ABGELEHNT', kasse + DEMO, m.ablehnungsgrund + ' Die VitaPlus klärt die Angaben zur bisherigen Versicherung.');
    return;
  }
  m.ablehnungsgrund = `Die ${kasse} konnte die Aufnahme nicht bestätigen.`;
  schritt(m, 'ABGELEHNT', kasse + DEMO, m.ablehnungsgrund + ' Die Mitgliedschaft bei der VitaPlus besteht fort.');
  const b = db().benutzer.find(x => x.id === m.benutzerId);
  if (b) {
    postfachNachricht(b.id, 'Ihr Kassenwechsel kam nicht zustande',
      `${anrede(b)},\n\ndie ${kasse}${DEMO} konnte Ihre Aufnahme nicht bestätigen. Ihre Mitgliedschaft bei der VitaPlus besteht unverändert fort. `
      + `Bitte wenden Sie sich an die ${kasse}.\n\nMit freundlichen Grüßen\nIhre VitaPlus`, { kategorie: 'MITGLIEDSCHAFT', absender: 'VitaPlus Mitgliedschaft' });
  }
}

/** Fälliges nachholen: Antwort nach Ablauf der Rückmeldefrist, Wirksamkeit zum Termin */
export function meldungenNachholen() {
  const heute = heuteIso();
  for (const m of meldungen()) {
    if (m.status === 'GEMELDET' && heute > m.rueckmeldungBis) bestaetigt(m, true);
    if (m.status === 'BESTAETIGT' && heute >= m.beginnNeu) {
      schritt(m, 'WIRKSAM', 'VitaPlus', m.richtung === 'ZUGANG'
        ? `Wechsel wirksam: Mitglied der VitaPlus seit ${datumText(m.beginnNeu)}.`
        : `Wechsel wirksam: Mitglied der ${m.andereKasse}${DEMO} seit ${datumText(m.beginnNeu)}.`);
    }
  }
}

/** Eigenes Mitglied am Stichtag: nicht familienversichert, Mitgliedschaft nicht beendet */
function mitglied(b: Benutzer, heute: string) {
  if ((b.versicherungsart as string) === 'FAMILIENVERSICHERT') return false;
  const bis = isoOderNull(b.mitgliedBis);
  return !bis || bis >= heute;
}

/** Demo: Die VitaPlus erhöht den Zusatzbeitrag zum nächsten Monatsersten; Hinweisbriefe auf das Sonderkündigungsrecht. */
function zusatzbeitragErhoehen() {
  const heute = heuteIso();
  const ab = naechsterMonatserster(heute);
  for (const z of aenderungen()) {
    if (z.ab >= ab) throw new ApiFehler(409, `Zum ${datumText(z.ab)} ist bereits eine Erhöhung angekündigt.`);
  }
  const alt = F.zusatzbeitragAm(verlaufVitaPlus(), ab);
  const neu = Math.round((alt + DEMO_ERHOEHUNG) * 100) / 100;
  aenderungen().push({ ab, satz: neu, bekanntgabe: heute });
  const fensterEnde = monatsende(ab);
  let briefe = 0;
  for (const b of db().benutzer.filter(x => x.rolle === 'VERSICHERTER')) {
    if (!mitglied(b, heute)) continue;
    const text = `${anrede(b)},\n\nzum ${datumText(ab)} erhöht die VitaPlus ihren Zusatzbeitrag von ${prozent(alt)} auf ${prozent(neu)} (Demo, simuliert).\n\n`
      + `Sie haben ein Sonderkündigungsrecht: Bis zum ${datumText(fensterEnde)} können Sie zu einer anderen gesetzlichen Krankenkasse wechseln – `
      + 'auch wenn Sie noch keine zwölf Monate bei uns versichert sind. Die Kündigungsfrist von zwei Monaten zum Monatsende gilt weiter; '
      + 'bis zum Wechsel zahlen Sie den erhöhten Zusatzbeitrag.\n\n'
      + 'Wenn Sie bleiben möchten, müssen Sie nichts tun.\n\nMit freundlichen Grüßen\nIhre VitaPlus';
    postfachNachricht(b.id, `Ihr Zusatzbeitrag ab ${datumText(ab)}`, text, { kategorie: 'MITGLIEDSCHAFT', absender: 'VitaPlus Mitgliedschaft' });
    versenden('BRIEF', anschrift(b), `Ihr Zusatzbeitrag ab ${datumText(ab)}`, text, undefined, { id: b.id });
    briefe++;
  }
  return { ab, satzAlt: alt, satzNeu: neu, bekanntgabe: heute, sonderkuendigungBis: fensterEnde, briefe };
}

function meineMeldungen(a: Anfrage) {
  meldungenNachholen();
  return offeneZuerst(meldungen(a.store).filter(m => m.benutzerId === a.benutzer!.id));
}

function wechselMelden(a: Anfrage) {
  return abgang(a.benutzer!, a.body || {});
}

function demoUebersicht() {
  meldungenNachholen();
  return { meldungen: offeneZuerst(meldungen()), zusatzbeitrag: F.zusatzbeitragAm(verlaufVitaPlus(), heuteIso()) };
}

function demoAntwort(a: Anfrage) {
  const antwort = a.body?.antwort;
  if (antwort !== 'BESTAETIGEN' && antwort !== 'ABLEHNEN') throw new ApiFehler(400, 'Antwort ist BESTAETIGEN oder ABLEHNEN.', 'antwort');
  const m = meldungen().find(x => x.id === a.params['id']);
  if (!m) throw new ApiFehler(404, 'Diese Meldung gibt es nicht.', 'id');
  if (m.status !== 'GEMELDET') throw new ApiFehler(409, `Die ${m.andereKasse}${DEMO} hat bereits geantwortet.`, 'id');
  if (antwort === 'BESTAETIGEN') bestaetigt(m, false);
  else abgelehnt(m);
  return m;
}

export const KASSENWAHL_ROUTEN: Route[] = [
  { methode: 'GET', muster: '/api/kassenwahl/fristen', handler: fristen, oeffentlich: true },
  { methode: 'POST', muster: '/api/kassenwahl/rechner', handler: rechner, oeffentlich: true },
  { methode: 'POST', muster: '/api/kassenwahl/vorpruefung/:sicht', handler: vorpruefung, rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/kassenwahl/meldungen', handler: meineMeldungen, rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/kassenwahl/meldungen', handler: wechselMelden, rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/demo/kassenwahl', handler: demoUebersicht, oeffentlich: true },
  { methode: 'POST', muster: '/api/demo/kassenwahl/:id/antwort', handler: demoAntwort, oeffentlich: true },
  { methode: 'POST', muster: '/api/demo/zusatzbeitrag', handler: zusatzbeitragErhoehen, oeffentlich: true },
];

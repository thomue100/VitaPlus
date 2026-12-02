import { persistieren } from './db';
import { Benutzer, Familienmitglied, Store, Vorgang } from '../models';
import { formatDatum, heuteIso } from '../util/datum';
import { anrede, postfachNachricht, statusSetzen, versenden } from './api-kontext';
import { neuerVorgang } from './handler-vorgaenge';
import { PARTNER, plusMonate, plusTage, vollendung } from './familienregeln';
import { bundesland, fristende } from '../util/kalender';

/**
 * Fristen der Familienversicherung ohne Zeitsteuerung (wie Familienfristen.java): Bei Anfragen des Mitglieds wird
 * nachgeholt, was fällig ist – Anfrage nach Nachweisen vor Altersgrenze oder Ausbildungsende, Ende ohne Nachweis mit
 * Brief, jährlicher Fragebogen zur Bestandsprüfung.
 */

const VORLAUF_TAGE = 56;
const ANTWORT_TAGE = 28;
const VERLAENGERUNG_MAX_TAGE = 365;

type Person = Familienmitglied & Record<string, any>;

const tageZwischen = (von: string, bis: string) => Math.round((Date.UTC(+bis.slice(0, 4), +bis.slice(5, 7) - 1, +bis.slice(8, 10))
  - Date.UTC(+von.slice(0, 4), +von.slice(5, 7) - 1, +von.slice(8, 10))) / 86_400_000);

/** Voraussichtliches Ende und sein Anlass; null, wenn keine Altersgrenze gilt (Partner, Behinderung). */
export function ende(f: Person): { datum: string; grund: string } | null {
  if (PARTNER.includes(f.beziehung) || f['behinderung'] || !f.geburtsdatum) return null;
  const b18 = vollendung(f.geburtsdatum, 18), b23 = vollendung(f.geburtsdatum, 23);
  const b25 = plusTage(vollendung(f.geburtsdatum, 25), Math.min(Number(f['dienstTage']) || 0, VERLAENGERUNG_MAX_TAGE));
  if (f.inAusbildung) {
    const a = f['ausbildungEnde'];
    const e = a && a < b25 ? a : b25;
    if (e < b18) return { datum: b18, grund: 'des 18. Geburtstags' };
    return { datum: e, grund: e === b25 ? 'der Altersgrenze von 25 Jahren' : 'des Endes der Schul- oder Berufsausbildung bzw. des Studiums' };
  }
  if (f['taetigkeit'] === 'NICHT_ERWERBSTAETIG') return { datum: b23, grund: 'des 23. Geburtstags' };
  return { datum: b18, grund: 'des 18. Geburtstags' };
}

function anfragen(s: Store, b: Benutzer, f: Person, anlass: 'ENDE' | 'BESTANDSPRUEFUNG', frist: string, text: string): Vorgang {
  const name = `${f.vorname} ${f.nachname}`;
  const v = neuerVorgang(b, 'FAMILIE_FRAGEBOGEN', (anlass === 'ENDE' ? 'Nachweis zur Familienversicherung – ' : 'Bestandsprüfung Familienversicherung – ') + name,
    { familienmitgliedId: f.id, anlass }, []);
  v.zustaendig = 'Mitgliedschaft & Beiträge';
  v.rueckfrage = text.charAt(0).toUpperCase() + text.slice(1);
  v.rueckfrageFrist = frist;
  statusSetzen(v, 'RUECKFRAGE', anlass === 'ENDE' ? 'Nachweis angefordert' : 'Fragebogen zur Bestandsprüfung angefordert', 'Mitgliedschaft & Beiträge');
  s.vorgaenge.push(v);
  postfachNachricht(b.id, anlass === 'ENDE' ? `Nachweis für die Familienversicherung von ${f.vorname}` : 'Fragebogen zur Familienversicherung',
    `${anrede(b)},\n\n${text}\n\nDen Fragebogen finden Sie unter Anträge → „Fragebogen zur Familienversicherung“.\n\nIhre VitaPlus`,
    { kategorie: 'MITGLIEDSCHAFT', absender: 'Mitgliedschaft & Beiträge', vorgangId: v.id, wichtig: true } as any);
  return v;
}

function beenden(s: Store, b: Benutzer, f: Person, e: string, grund: string, vorgangId: string) {
  f.status = 'BEENDET';
  f.abgemeldetAm = e;
  f['endeGrund'] = `Ende wegen ${grund}`;
  kartenSperren(s, f.id, e);
  const v = s.vorgaenge.find(x => x.id === vorgangId);
  if (v && v.status === 'RUECKFRAGE') {
    statusSetzen(v, 'ABGELEHNT', 'Kein Nachweis eingegangen – Familienversicherung beendet', 'Mitgliedschaft & Beiträge');
    v.bescheidAm = heuteIso();
  }
  const name = `${f.vorname} ${f.nachname}`;
  const text = `${anrede(b)},\n\ndie Familienversicherung von ${name} endet am ${formatDatum(e)} wegen ${grund} (§ 10 SGB V). Ein Nachweis über einen weiteren Anspruch `
    + `liegt uns nicht vor. Die Gesundheitskarte ist ab dem Folgetag gesperrt; die Pflegeversicherung endet zum selben Tag.\n\nWie geht es weiter?\n- Ist ${f.vorname} `
    + 'nicht anderweitig versichert, setzt sich der Schutz als freiwillige Mitgliedschaft fort (obligatorische Anschlussversicherung, § 188 Abs. 4 SGB V). '
    + 'Die Beiträge richten sich nach dem Einkommen.\n- Mit Beginn einer Ausbildung oder Beschäftigung besteht eine eigene Pflichtversicherung, für Studierende '
    + 'die studentische Krankenversicherung.\n- Besteht doch ein weiterer Anspruch, reichen Sie den Nachweis bitte nach.\n\nRechtsbehelfsbelehrung: Gegen diesen Bescheid kann '
    + 'innerhalb eines Monats nach Bekanntgabe Widerspruch erhoben werden – schriftlich, zur Niederschrift oder online über Ihren Vorgang bei der VitaPlus.\n\nIhre VitaPlus';
  postfachNachricht(b.id, `Ende der Familienversicherung von ${f.vorname}`, text,
    { kategorie: 'MITGLIEDSCHAFT', absender: 'Mitgliedschaft & Beiträge', vorgangId: vorgangId || undefined, wichtig: true } as any);
  versenden('BRIEF', `${b.vorname} ${b.nachname}, ${b.adresse.strasse} ${b.adresse.hausnummer}, ${b.adresse.plz} ${b.adresse.ort}`,
    `Ende der Familienversicherung von ${name}`, text, undefined, { id: b.id });
}

/** Karten einer Person sperren, deren Familienversicherung endet (keine Ersatzkarte). */
export function kartenSperren(s: Store, familienmitgliedId: string, gesperrtAm: string) {
  for (const k of s.karten) {
    if (k.familienmitgliedId === familienmitgliedId && k.status !== 'GESPERRT') Object.assign(k, { status: 'GESPERRT', gesperrtAm, sperrgrund: 'VERSICHERUNGSENDE' });
  }
}

/** Holt Fälliges für die Angehörigen eines Mitglieds nach. */
export function fristenNachholen(s: Store, b: Benutzer | undefined) {
  if (!b || b.rolle !== 'VERSICHERTER') return;
  const heute = heuteIso();
  const land = bundesland(b);
  for (const f of s.familie.filter(x => x.hauptversicherterId === b.id && x.status === 'AKTIV') as Person[]) {
    const e = ende(f);
    const anfrage = f['nachweisAnfrage'];
    if (e) {
      const gefragt = anfrage?.fuer === e.datum;
      if (gefragt && heute > e.datum && heute >= (anfrage.frist ?? e.datum)) {
        beenden(s, b, f, e.datum, e.grund, anfrage.vorgangId ?? '');
        continue;
      }
      if (!gefragt && tageZwischen(heute, e.datum) <= VORLAUF_TAGE) {
        const fruehestens = plusTage(heute, ANTWORT_TAGE);
        // Fristende nach § 26 SGB X auf den nächsten Arbeitstag im Bundesland verschoben
        const frist = fristende(e.datum > fruehestens ? e.datum : fruehestens, land);
        const v = anfragen(s, b, f, 'ENDE', frist, `die Familienversicherung von ${f.vorname} endet voraussichtlich am ${formatDatum(e.datum)} wegen ${e.grund}. `
          + 'Besteht weiterhin Anspruch – etwa wegen Schule, Ausbildung, Studium, Freiwilligendienst oder einer Behinderung –, beantworten Sie bitte bis '
          + `${formatDatum(frist)} den Fragebogen und reichen Sie einen Nachweis ein. Ohne Nachweis endet die Familienversicherung.`);
        f['nachweisAnfrage'] = { fuer: e.datum, frist, vorgangId: v.id };
        continue;
      }
    }
    // Ohne bisherige Prüfung beginnt die Jahresfrist mit dem ersten Abruf
    if (!f['letzteBestandspruefung']) {
      f['letzteBestandspruefung'] = heute;
      continue;
    }
    const offen = s.vorgaenge.some(v => v.benutzerId === b.id && v.typ === 'FAMILIE_FRAGEBOGEN' && v.status === 'RUECKFRAGE' && v.daten['familienmitgliedId'] === f.id);
    if (plusMonate(f['letzteBestandspruefung'], 12) <= heute && !offen && b.konto !== 'AKTIV') {
      // Ohne Online-Konto erreicht die Person das Postfach nicht: ein Fragebogen mit Brief-PIN für alle Angehörigen
      void import('./handler-einmalformulare').then(m => m.anstossen(s, b, 'BESTANDSPRUEFUNG_FAMILIE', 'Jährliche Bestandsprüfung der Familienversicherung',
        'Mitgliedschaft & Beiträge')).then(() => persistieren()).catch(() => undefined);
      f['letzteBestandspruefung'] = heute;
    } else if (plusMonate(f['letzteBestandspruefung'], 12) <= heute && !offen) {
      const frist = fristende(plusTage(heute, ANTWORT_TAGE), land);
      anfragen(s, b, f, 'BESTANDSPRUEFUNG', frist, `einmal im Jahr prüfen wir, ob die Voraussetzungen der Familienversicherung weiter vorliegen. Bitte beantworten Sie bis `
        + `${formatDatum(frist)} den Fragebogen für ${f.vorname} ${f.nachname} (Einkommen, Ausbildung, eigene Versicherung, Wohnsitz).`);
      f['letzteBestandspruefung'] = heute;
    }
  }
}

/** Vom Mitglied gemeldete Angaben (Fragebogen) in die gespeicherte Person übernehmen. */
export function uebernehmen(f: Person, antwort: Record<string, any>) {
  const status = antwort['status'];
  f.inAusbildung = status === 'AUSBILDUNG';
  if (status === 'AUSBILDUNG' && /^\d{4}-\d{2}-\d{2}/.test(antwort['ausbildungEnde'] || '')) f['ausbildungEnde'] = antwort['ausbildungEnde'];
  f['taetigkeit'] = status === 'AUSBILDUNG' ? 'AUSBILDUNG' : status === 'BESCHAEFTIGT' || status === 'SELBSTSTAENDIG' ? 'ERWERBSTAETIG' : 'NICHT_ERWERBSTAETIG';
  f.einkommenMonat = Number(antwort['einkommen']) || 0;
  f['letzteBestandspruefung'] = heuteIso();
}

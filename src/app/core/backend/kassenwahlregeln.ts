import { grenzwerte } from '../grenzwerte';
import {
  BEITRITT_MONATE, BINDUNG_MONATE, KUENDIGUNG_MONATE, PRIVAT_ALTERSGRENZE, RUECKMELDUNG_TAGE, SONDER_HINWEIS_MONATE, STUDENT_ALTERSGRENZE, VORAUS_MONATE,
  VORVERSICHERUNG_FUENF_JAHRE_MONATE, VORVERSICHERUNG_UNMITTELBAR_MONATE, WAHL_PFLICHT_TAGE, WAHLRECHT_AB_JAHRE, Zusatzbeitrag,
} from '../kassenwahlfristen';
import { fristende } from '../util/kalender';

/**
 * Krankenkassenwahl (§§ 173–175 SGB V): Mitgliedsbescheinigung, Beitritt bzw. Wechsel zur VitaPlus und Kündigung bzw.
 * Wechsel weg von der VitaPlus – wie Kassenwahlregeln.java des Backends. Rein rechnerisch, alles aus Konto und Bestand
 * kommt über den Kontext.
 */

/** Status, mit denen eine eigene Mitgliedschaft in der gesetzlichen Krankenversicherung besteht */
export const MITGLIED_GKV = ['PFLICHT_ARBEITGEBER', 'FREIWILLIG', 'ALG', 'BUERGERGELD', 'RENTNER', 'STUDENT', 'SELBSTSTAENDIG'];
/** Künftige Status ohne Versicherungspflicht (Beitritt nach § 9) */
export const FREIWILLIG_KUENFTIG = ['FREIWILLIG', 'SELBSTSTAENDIG'];

export type Einstufung = 'MOEGLICH' | 'SPAETER' | 'PRUEFUNG' | 'NICHT_MOEGLICH';
export type Art = 'ORDENTLICH' | 'SONDERKUENDIGUNG' | 'SOFORT' | 'OHNE_NEUE_MITGLIEDSCHAFT' | 'ORDENTLICH_OHNE_BINDUNG' | 'BESCHEINIGUNG';

export interface Grund {
  art: Einstufung;
  text: string;
  feld: string;
}

export interface Kontext {
  /** ISO-Datum (Zeitraffer) */
  heute: string;
  /** für das Fristende nach § 26 Abs. 3 SGB X */
  bundesland: string;
  geburtsdatum: string | null;
  versicherungsart: string | null;
  /** freiwilliges Mitglied (auch versicherungsfreie Beschäftigte und Selbstständige) */
  freiwillig: boolean;
  /** Beginn der Mitgliedschaft bei der abzuwählenden Kasse (bzw. der letzten Wahl) */
  mitgliedSeit: string | null;
  /** bereits feststehendes Ende der Mitgliedschaft */
  mitgliedBis: string | null;
  /** Verlauf des Zusatzbeitrags der abzuwählenden Kasse */
  zusatzbeitraege: Zusatzbeitrag[];
}

export interface Ergebnis {
  einstufung: Einstufung;
  art: Art | null;
  gruende: Grund[];
  hinweise: string[];
  ergebnisText: string;
  eingang: string | null;
  kuendigungstermin: string | null;
  bindungsfristEnde: string | null;
  endeBisher: string | null;
  beginnNeu: string | null;
  nachweisBis: string | null;
  rueckmeldungBis: string | null;
  sonderkuendigungBis: string | null;
  meldung: boolean;
  nachweise: string[];
}

export interface Fenster {
  ab: string;
  satzAlt: number;
  satzNeu: number;
  beginn: string;
  ende: string;
  kuendigungsmonat: string;
}

// ---------------------------------------------------------------- Datum (ISO, ohne Zeitzone, wie LocalDate)

function teile(iso: string): [number, number, number] {
  return [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))];
}

function iso(j: number, m: number, t: number): string {
  return `${String(j).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
}

function monatsTage(j: number, m: number): number {
  return new Date(Date.UTC(j, m, 0)).getUTCDate();
}

/** wie LocalDate.plusMonths: ein nicht vorhandener Tag wird auf den Monatsletzten gekürzt */
function plusMonate(d: string, n: number): string {
  const [j, m, t] = teile(d);
  const gesamt = j * 12 + (m - 1) + n;
  const nj = Math.floor(gesamt / 12), nm = (gesamt % 12) + 1;
  return iso(nj, nm, Math.min(t, monatsTage(nj, nm)));
}

function plusTage(d: string, n: number): string {
  const [j, m, t] = teile(d);
  const x = new Date(Date.UTC(j, m - 1, t + n));
  return iso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
}

export function monatsende(d: string): string {
  const [j, m] = teile(d);
  return iso(j, m, monatsTage(j, m));
}

const monatsanfang = (d: string) => d.slice(0, 8) + '01';
const tag = (d: string) => Number(d.slice(8, 10));
const spaeter = (a: string, b: string) => (a > b ? a : b);
const datumText = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const prozent = (n: number) => (n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %').replace(',00 %', ' %');

function alterAm(geburt: string | null, stichtag: string): number {
  if (!geburt) return 99;
  const [gj, gm, gt] = teile(geburt), [sj, sm, st] = teile(stichtag);
  let alter = sj - gj;
  if (sm < gm || (sm === gm && st < gt)) alter--;
  return alter;
}

/** Letzter Tag der Bindungsfrist: zwölf zusammenhängende Monate ab Beginn der Mitgliedschaft */
export function bindungsfristEnde(mitgliedSeit: string): string {
  return plusTage(plusMonate(mitgliedSeit, BINDUNG_MONATE), -1);
}

/** Ablauf des übernächsten Kalendermonats nach dem Monat der Erklärung */
export function kuendigungstermin(erklaerung: string): string {
  return monatsende(plusMonate(monatsanfang(erklaerung), KUENDIGUNG_MONATE));
}

// ---------------------------------------------------------------- Angaben lesen

type Angaben = Record<string, any>;

function text(p: Angaben | undefined, feld: string): string {
  const v = p?.[feld];
  return v === undefined || v === null ? '' : String(v).trim();
}

function ja(p: Angaben | undefined, feld: string): boolean {
  const v = p?.[feld];
  return v === true || v === 'JA';
}

function betrag(p: Angaben | undefined, feld: string): number {
  const v = p?.[feld];
  const n = v === undefined || v === null || v === '' ? 0 : Number(v);
  return Number.isNaN(n) || n < 0 ? 0 : n;
}

function datum(p: Angaben | undefined, feld: string): string | null {
  const s = text(p, feld);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

// ---------------------------------------------------------------- Sonderkündigungsrecht

/** Alle Fenster: erstmalige Erhebung (Satz > 0 nach 0) oder Erhöhung gegenüber dem vorherigen Satz */
export function fenster(k: Kontext): Fenster[] {
  const l: Fenster[] = [];
  let vorher = 0;
  for (const z of k.zusatzbeitraege) {
    if (z.satz > vorher) {
      const beginn = z.bekanntgabe ?? plusMonate(z.ab, -1);
      const ende = monatsende(z.ab);
      l.push({ ab: z.ab, satzAlt: vorher, satzNeu: z.satz, beginn, ende: fristende(ende, k.bundesland), kuendigungsmonat: ende });
    }
    vorher = z.satz;
  }
  return l;
}

/** Fenster, in das der Eingang fällt; wer erst nach der Erhöhung Mitglied wurde, hat kein Sonderkündigungsrecht */
export function sonderkuendigung(k: Kontext, seit: string | null, eingang: string): Fenster | null {
  let treffer: Fenster | null = null;
  for (const f of fenster(k)) {
    const berechtigt = seit === null || seit <= spaeter(f.ab, f.beginn);
    if (berechtigt && eingang >= f.beginn && eingang <= f.ende) treffer = f;
  }
  if (!treffer) return null;
  return { ...treffer, kuendigungsmonat: eingang > treffer.kuendigungsmonat ? treffer.kuendigungsmonat : eingang };
}

/** Zuletzt abgelaufenes Fenster (für den Hinweis „knapp abgelaufen“) */
function abgelaufen(k: Kontext, seit: string | null, eingang: string): Fenster | null {
  let letztes: Fenster | null = null;
  for (const f of fenster(k)) {
    const berechtigt = seit === null || seit <= spaeter(f.ab, f.beginn);
    if (berechtigt && eingang > f.ende) letztes = f;
  }
  return letztes;
}

// ---------------------------------------------------------------- gemeinsamer Ablauf

class Pruefung {
  gruende: Grund[] = [];
  hinweise: string[] = [];
  nachweise = new Set<string>();
  art: Art | null = null;
  eingang: string | null = null;
  kuendigungstermin: string | null = null;
  bindungsfristEnde: string | null = null;
  endeBisher: string | null = null;
  beginnNeu: string | null = null;
  nachweisBis: string | null = null;
  rueckmeldungBis: string | null = null;
  sonderkuendigungBis: string | null = null;
  meldung = false;
  spaeter = false;
  text = '';

  nicht(t: string, feld: string) {
    this.gruende.push({ art: 'NICHT_MOEGLICH', text: t, feld });
  }

  pruefung(t: string, feld: string) {
    this.gruende.push({ art: 'PRUEFUNG', text: t, feld });
  }

  ergebnis(): Ergebnis {
    const e: Einstufung = this.gruende.some(g => g.art === 'NICHT_MOEGLICH') ? 'NICHT_MOEGLICH'
      : this.gruende.some(g => g.art === 'PRUEFUNG') ? 'PRUEFUNG' : this.spaeter ? 'SPAETER' : 'MOEGLICH';
    const t = e === 'NICHT_MOEGLICH' ? 'Nicht möglich: ' + this.gruende.find(g => g.art === 'NICHT_MOEGLICH')!.text
      : e === 'PRUEFUNG' ? this.text + ' Einzelheiten prüfen wir persönlich.' : this.text;
    return {
      einstufung: e, art: this.art, gruende: [...this.gruende], hinweise: [...this.hinweise], ergebnisText: t, eingang: this.eingang,
      kuendigungstermin: this.kuendigungstermin, bindungsfristEnde: this.bindungsfristEnde, endeBisher: this.endeBisher, beginnNeu: this.beginnNeu,
      nachweisBis: this.nachweisBis, rueckmeldungBis: this.rueckmeldungBis, sonderkuendigungBis: this.sonderkuendigungBis, meldung: this.meldung,
      nachweise: [...this.nachweise],
    };
  }
}

/**
 * Wechsel im Kündigungsverfahren: frühestens zum Kündigungstermin, bei laufender Bindungsfrist zum Ende des Monats, in dem
 * sie abläuft; mit offenem Sonderkündigungsfenster ohne Bindungsfrist.
 */
function kuendigungsverfahren(r: Pruefung, k: Kontext, seit: string | null, mitBindung: boolean, sonder: boolean, a: Angaben, neueKasseFeld: string) {
  const eingang = r.eingang!;
  r.kuendigungstermin = kuendigungstermin(eingang);
  let ende = r.kuendigungstermin;
  const f = seit === null ? null : sonderkuendigung(k, seit, eingang);
  if (sonder) {
    if (!f) {
      const alt = abgelaufen(k, seit, eingang);
      r.nicht(alt === null ? 'Ein Sonderkündigungsrecht besteht nicht: Der Zusatzbeitrag wurde nicht erstmals erhoben oder erhöht.'
        : `Das Sonderkündigungsrecht wegen der Erhöhung zum ${datumText(alt.ab)} bestand nur bis ${datumText(alt.ende)}.`, 'grund');
    } else {
      r.art = 'SONDERKUENDIGUNG';
      r.sonderkuendigungBis = f.ende;
      r.kuendigungstermin = kuendigungstermin(f.kuendigungsmonat);
      ende = r.kuendigungstermin;
      r.hinweise.push(`Bis zum Ende der Mitgliedschaft gilt der Zusatzbeitrag von ${prozent(f.satzNeu)}.`);
    }
  } else {
    r.art = mitBindung ? 'ORDENTLICH' : 'ORDENTLICH_OHNE_BINDUNG';
    if (mitBindung && seit !== null) {
      const bindung = bindungsfristEnde(seit);
      if (bindung > ende) {
        r.bindungsfristEnde = bindung;
        ende = monatsende(bindung);
      }
    }
  }
  // Wunschtermin: immer zum Monatsersten; früher als möglich wird zum nächstmöglichen Termin umgedeutet
  let wunsch = datum(a, 'wunschBeginn');
  const moeglich = plusTage(ende, 1);
  if (wunsch !== null) {
    if (tag(wunsch) !== 1) {
      wunsch = plusMonate(monatsanfang(wunsch), 1);
      r.hinweise.push(`Ein Wechsel ist nur zum Monatsersten möglich – gewünscht ist damit der ${datumText(wunsch)}.`);
    }
    if (wunsch > plusMonate(k.heute, VORAUS_MONATE)) {
      r.nicht(`Der Wechsel kann höchstens ${VORAUS_MONATE} Monate im Voraus beantragt werden.`, 'wunschBeginn');
    }
    if (wunsch < moeglich) {
      r.spaeter = true;
      r.hinweise.push(`Zum gewünschten ${datumText(wunsch)} ist der Wechsel nicht möglich, frühestens zum ${datumText(moeglich)}.`);
    } else {
      ende = plusTage(wunsch, -1);
    }
  }
  if (r.bindungsfristEnde !== null && r.bindungsfristEnde > ende) r.bindungsfristEnde = null;
  if (r.bindungsfristEnde !== null) r.spaeter = true;
  r.endeBisher = ende;
  r.beginnNeu = plusTage(ende, 1);
  r.meldung = true;
  r.rueckmeldungBis = plusTage(eingang, RUECKMELDUNG_TAGE);
  if (r.art === 'SONDERKUENDIGUNG') {
    r.text = `Wechsel mit Sonderkündigungsrecht zum ${datumText(r.beginnNeu)} möglich (Kündigung bis ${datumText(r.sonderkuendigungBis!)}).`;
  } else if (r.bindungsfristEnde !== null) {
    r.text = `Wechsel erst zum ${datumText(r.beginnNeu)} möglich (Bindungsfrist bis ${datumText(r.bindungsfristEnde)}).`;
    if (f) {
      const mitSonder = plusTage(kuendigungstermin(f.kuendigungsmonat), 1);
      r.hinweise.push(`Mit dem Sonderkündigungsrecht wegen der Erhöhung des Zusatzbeitrags wäre der Wechsel schon zum ${datumText(mitSonder)}`
        + ` möglich – nur mit Sonderkündigungsrecht bis ${datumText(f.ende)}.`);
    } else {
      const alt = seit === null ? null : abgelaufen(k, seit, eingang);
      if (alt !== null && alt.ende >= plusMonate(eingang, -SONDER_HINWEIS_MONATE)) {
        r.hinweise.push(`Das Sonderkündigungsrecht wegen der Erhöhung des Zusatzbeitrags zum ${datumText(alt.ab)} bestand nur bis ${datumText(alt.ende)}.`);
      }
    }
  } else {
    r.text = r.spaeter ? `Wechsel erst zum ${datumText(r.beginnNeu)} möglich (Kündigungsfrist bis ${datumText(r.kuendigungstermin!)}).`
      : `Wechsel zum ${datumText(r.beginnNeu)} möglich.`;
  }
  if (text(a, neueKasseFeld) === '') r.nicht('Bitte geben Sie die Krankenkasse an.', neueKasseFeld);
}

// ---------------------------------------------------------------- (C) Kündigung bzw. Wechsel weg

/** Kündigung oder Wechsel eines Mitglieds weg von der VitaPlus */
export function kuendigung(a: Angaben, k: Kontext): Ergebnis {
  const r = new Pruefung();
  const grund = text(a, 'grund');
  const erklaerung = datum(a, 'wahlerklaerungAm');
  r.eingang = erklaerung === null || !['GKV_WECHSEL', 'SONDERKUENDIGUNG', 'BESCHAEFTIGUNG'].includes(grund) ? k.heute : erklaerung;
  if (erklaerung !== null && erklaerung > k.heute) {
    r.nicht('Die Wahlerklärung bei der neuen Kasse kann nicht in der Zukunft liegen.', 'wahlerklaerungAm');
    r.eingang = k.heute;
  }
  if (k.versicherungsart === 'FAMILIENVERSICHERT') {
    r.nicht('Sie sind familienversichert und haben keine eigene Mitgliedschaft. Ihre Krankenkasse richtet sich nach dem Mitglied, über das Sie versichert sind.', 'grund');
  } else if (k.mitgliedBis !== null) {
    r.nicht(`Ihre Mitgliedschaft endet bereits am ${datumText(k.mitgliedBis)}.`, 'grund');
  }
  if (alterAm(k.geburtsdatum, k.heute) < WAHLRECHT_AB_JAHRE) {
    r.nicht(`Das Wahlrecht besteht ab dem ${WAHLRECHT_AB_JAHRE}. Geburtstag.`, 'grund');
  }
  switch (grund) {
    case 'GKV_WECHSEL': kuendigungsverfahren(r, k, k.mitgliedSeit, true, false, a, 'neueKasse'); break;
    case 'SONDERKUENDIGUNG': kuendigungsverfahren(r, k, k.mitgliedSeit, false, true, a, 'neueKasse'); break;
    case 'BESCHAEFTIGUNG': sofort(r, k, a); break;
    case 'FAMILIENVERSICHERUNG': case 'PKV': case 'AUSLAND': ohneNeueMitgliedschaft(r, k, grund); break;
    default:
      r.nicht('Bitte wählen Sie einen Grund.', 'grund');
      r.text = '';
  }
  return r.ergebnis();
}

/** Beginn einer versicherungspflichtigen Beschäftigung bzw. Eintritt der Versicherungspflicht: sofortiges Wahlrecht */
function sofort(r: Pruefung, k: Kontext, a: Angaben) {
  const ereignis = datum(a, 'ereignisAm');
  if (ereignis === null) {
    r.nicht('Bitte geben Sie an, wann die neue Beschäftigung bzw. Versicherungspflicht beginnt.', 'ereignisAm');
    r.eingang = k.heute;
    kuendigungsverfahren(r, k, k.mitgliedSeit, true, false, a, 'neueKasse');
    return;
  }
  if (!ja(a, 'bisherigeEndet') || ja(a, 'mehrfachbeschaeftigung')) {
    r.hinweise.push(ja(a, 'mehrfachbeschaeftigung')
      ? 'Bei einer weiteren Beschäftigung neben der bisherigen besteht kein sofortiges Wahlrecht.'
      : 'Ein sofortiges Wahlrecht besteht nur, wenn die bisherige Mitgliedschaft kraft Gesetzes endet (z. B. Ende der bisherigen Beschäftigung).');
    kuendigungsverfahren(r, k, k.mitgliedSeit, true, false, a, 'neueKasse');
    return;
  }
  const frist = fristende(plusTage(ereignis, WAHL_PFLICHT_TAGE), k.bundesland);
  if (r.eingang! > frist) {
    r.hinweise.push(`Die Frist für das sofortige Wahlrecht endete am ${datumText(frist)}. Ein Wechsel ist im Kündigungsverfahren ohne Bindungsfrist möglich.`);
    kuendigungsverfahren(r, k, null, false, false, a, 'neueKasse');
    return;
  }
  r.art = 'SOFORT';
  r.endeBisher = plusTage(ereignis, -1);
  r.beginnNeu = ereignis;
  r.meldung = true;
  r.rueckmeldungBis = plusTage(r.eingang!, RUECKMELDUNG_TAGE);
  const wunsch = datum(a, 'wunschBeginn');
  if (wunsch !== null && wunsch !== ereignis) r.hinweise.push(`Die neue Mitgliedschaft beginnt kraft Gesetzes mit der Versicherungspflicht am ${datumText(ereignis)}.`);
  r.hinweise.push(`Teilen Sie Ihrem Arbeitgeber die neue Krankenkasse bis ${datumText(frist)} mit.`);
  r.text = `Wechsel zum ${datumText(r.beginnNeu)} möglich (sofortiges Wahlrecht ohne Bindungsfrist).`;
  if (text(a, 'neueKasse') === '') r.nicht('Bitte geben Sie die Krankenkasse an.', 'neueKasse');
}

/** Kündigung, weil keine neue gesetzliche Mitgliedschaft begründet werden soll: keine Bindungsfrist, wirksam nur mit Nachweis */
function ohneNeueMitgliedschaft(r: Pruefung, k: Kontext, grund: string) {
  r.art = 'OHNE_NEUE_MITGLIEDSCHAFT';
  r.kuendigungstermin = kuendigungstermin(r.eingang!);
  r.endeBisher = r.kuendigungstermin;
  r.beginnNeu = plusTage(r.endeBisher, 1);
  r.nachweisBis = r.endeBisher;
  r.rueckmeldungBis = plusTage(r.eingang!, RUECKMELDUNG_TAGE);
  switch (grund) {
    case 'FAMILIENVERSICHERUNG':
      if (!k.freiwillig) r.nicht('Als versicherungspflichtiges Mitglied können Sie nicht familienversichert werden (§ 10 Abs. 1 S. 1 Nr. 2 SGB V).', 'grund');
      r.nachweise.add('Bestätigung der Familienversicherung');
      break;
    case 'PKV':
      if (!k.freiwillig) r.nicht('Sie sind versicherungspflichtig. Ein Wechsel in die private Krankenversicherung ist nicht möglich.', 'grund');
      r.nachweise.add('Versicherungsbescheinigung der privaten Krankenversicherung');
      break;
    default:
      if (!k.freiwillig) r.pruefung('Ob Ihre Versicherungspflicht mit dem Wegzug endet (z. B. bei einer Entsendung), klären wir mit Ihnen.', 'grund');
      r.nachweise.add('Nachweis über den Wegzug und die Absicherung im Krankheitsfall');
  }
  r.hinweise.push(`Wir bestätigen die Kündigung spätestens bis ${datumText(r.rueckmeldungBis)}.`);
  r.hinweise.push(`Die Kündigung wird nur wirksam, wenn Sie uns bis ${datumText(r.nachweisBis)} die anderweitige Absicherung nachweisen. Sonst bleibt die Mitgliedschaft bestehen.`);
  r.text = `Kündigung zum ${datumText(r.endeBisher)} möglich – wirksam nur mit Nachweis bis ${datumText(r.nachweisBis)}.`;
}

// ---------------------------------------------------------------- (B) Beitritt bzw. Wechsel zur VitaPlus

/** Beitritt bzw. Wechsel zur VitaPlus; der Kontext beschreibt die bisherige Kasse (Zusatzbeitrag) und heute */
export function beitritt(a: Angaben, k: Kontext): Ergebnis {
  const r = new Pruefung();
  r.eingang = k.heute;
  const bisher = text(a, 'statusBisher'), wechselart = text(a, 'wechselart');
  const geburt = datum(a, 'geburtsdatum');
  if (geburt === null) r.nicht('Bitte geben Sie Ihr Geburtsdatum an.', 'geburtsdatum');
  else if (alterAm(geburt, k.heute) < WAHLRECHT_AB_JAHRE) r.nicht(`Das Wahlrecht besteht ab dem ${WAHLRECHT_AB_JAHRE}. Geburtstag.`, 'geburtsdatum');
  if (bisher === '') r.nicht('Bitte geben Sie an, wie Sie bisher versichert sind.', 'statusBisher');
  if (wechselart === 'KASSENWECHSEL') {
    if (bisher === 'FAMILIENVERSICHERT') {
      r.nicht('Familienversicherte haben kein eigenes Wahlrecht; die Kasse richtet sich nach dem Mitglied (§ 173 Abs. 6 SGB V). Werden Sie selbst versicherungspflichtig, wählen Sie „Neue Versicherung“.', 'wechselart');
    } else if (['PRIVAT', 'KEINE'].includes(bisher)) {
      r.nicht('Ohne bisherige gesetzliche Mitgliedschaft ist ein Beitritt nur mit Beginn einer Versicherungspflicht oder -berechtigung möglich.', 'wechselart');
    }
    const seit = datum(a, 'bisherigeKasseSeit');
    if (MITGLIED_GKV.includes(bisher) && seit === null) r.nicht('Bitte geben Sie an, seit wann Sie bei Ihrer bisherigen Kasse versichert sind.', 'bisherigeKasseSeit');
    kuendigungsverfahren(r, k, seit, true, false, a, 'bisherigeKasse');
    if (seit !== null && sonderkuendigung(k, seit, r.eingang!) !== null && r.bindungsfristEnde !== null) {
      // Bei Erhöhung durch die bisherige Kasse: sofort mit Sonderkündigungsrecht statt erst nach der Bindungsfrist
      const s = new Pruefung();
      s.eingang = r.eingang;
      kuendigungsverfahren(s, k, seit, false, true, a, 'bisherigeKasse');
      s.gruende.push(...r.gruende.filter(g => g.feld !== 'bisherigeKasse'));
      return s.ergebnis();
    }
    return r.ergebnis();
  }
  if (wechselart !== 'NEUER_STATUS') {
    r.nicht('Bitte wählen Sie, ob Sie die Kasse wechseln oder neu versichert werden.', 'wechselart');
    r.text = '';
    return r.ergebnis();
  }
  neuerStatus(r, k, a, bisher, geburt);
  return r.ergebnis();
}

/** Eintritt einer Versicherungspflicht oder -berechtigung: sofortiges Wahlrecht, Beginn kraft Gesetzes */
function neuerStatus(r: Pruefung, k: Kontext, a: Angaben, bisher: string, geburt: string | null) {
  const kuenftig = text(a, 'statusKuenftig');
  const ereignis = datum(a, 'ereignisAm');
  if (kuenftig === '') r.nicht('Bitte geben Sie an, wie Sie künftig versichert sein werden.', 'statusKuenftig');
  if (ereignis === null) {
    r.nicht('Bitte geben Sie an, ab wann die neue Versicherung beginnt.', 'ereignisAm');
    r.text = '';
    return;
  }
  const gw = grenzwerte(ereignis);
  const ueberJaeg = kuenftig === 'BESCHAEFTIGT' && betrag(a, 'bruttoMonat') * 12 > gw.jahresarbeitsentgeltgrenze;
  const freiwillig = FREIWILLIG_KUENFTIG.includes(kuenftig) || ueberJaeg;
  const alter = alterAm(geburt, ereignis);
  const gkvBisher = MITGLIED_GKV.includes(bisher) || bisher === 'FAMILIENVERSICHERT';
  if (ueberJaeg) r.hinweise.push(`Mit einem Entgelt über der Jahresarbeitsentgeltgrenze (${gw.jahr}: `
    + `${gw.jahresarbeitsentgeltgrenze.toLocaleString('de-DE', { maximumFractionDigits: 0 })} €) sind Sie versicherungsfrei und können freiwillig Mitglied werden.`);

  // Zugang zur gesetzlichen Krankenversicherung
  if (freiwillig) {
    if (!gkvBisher) {
      r.nicht('Eine freiwillige Versicherung setzt eine Vorversicherungszeit in der gesetzlichen Krankenversicherung voraus (§ 9 Abs. 1 S. 1 Nr. 1 SGB V).', 'statusBisher');
    } else if (!ja(a, 'vorversicherung12') && !ja(a, 'vorversicherung24')) {
      r.nicht(`Die Vorversicherungszeit ist nicht erfüllt: ${VORVERSICHERUNG_UNMITTELBAR_MONATE} Monate unmittelbar vorher oder `
        + `${VORVERSICHERUNG_FUENF_JAHRE_MONATE} Monate in den letzten fünf Jahren.`, 'vorversicherung12');
    }
  } else if (bisher === 'PRIVAT' && alter >= PRIVAT_ALTERSGRENZE && !ja(a, 'gkvLetzteFuenfJahre')) {
    r.nicht(`Wer ab ${PRIVAT_ALTERSGRENZE} Jahren bisher privat versichert war und in den letzten fünf Jahren nicht gesetzlich versichert war, bleibt versicherungsfrei (§ 6 Abs. 3a SGB V).`, 'gkvLetzteFuenfJahre');
  }
  if (kuenftig === 'STUDENT' && alter >= STUDENT_ALTERSGRENZE) {
    r.pruefung(`Als Student sind Sie nach dem ${STUDENT_ALTERSGRENZE}. Geburtstag nur in Ausnahmefällen versicherungspflichtig.`, 'geburtsdatum');
  }
  if (kuenftig === 'RENTNER' && !gkvBisher) {
    r.pruefung('Ob die Vorversicherungszeit für die Krankenversicherung der Rentner erfüllt ist, prüfen wir anhand Ihres Versicherungsverlaufs.', 'statusBisher');
  }

  // Frist für die Wahl
  const frist = freiwillig ? fristende(plusMonate(ereignis, BEITRITT_MONATE), k.bundesland) : fristende(plusTage(ereignis, WAHL_PFLICHT_TAGE), k.bundesland);
  if (r.eingang! > frist) {
    if (freiwillig) {
      r.nicht(`Der Beitritt ist nur innerhalb von ${BEITRITT_MONATE} Monaten möglich; die Frist endete am ${datumText(frist)} (§ 9 Abs. 2 SGB V).`, 'ereignisAm');
      r.text = '';
      return;
    }
    r.hinweise.push(`Die Frist für die Wahl endete am ${datumText(frist)}. Ihr Arbeitgeber bzw. die Meldestelle hat Sie bei der bisherigen bzw. einer gewählten Kasse angemeldet; ein Wechsel ist im Kündigungsverfahren ohne Bindungsfrist möglich.`);
    kuendigungsverfahren(r, k, null, false, false, a, 'bisherigeKasse');
    return;
  }
  r.art = 'SOFORT';
  r.beginnNeu = ereignis;
  r.endeBisher = gkvBisher ? plusTage(ereignis, -1) : null;
  r.meldung = gkvBisher;
  if (gkvBisher) {
    r.rueckmeldungBis = plusTage(r.eingang!, RUECKMELDUNG_TAGE);
    if (text(a, 'bisherigeKasse') === '') r.nicht('Bitte geben Sie Ihre bisherige Krankenkasse an.', 'bisherigeKasse');
  }
  const wunsch = datum(a, 'wunschBeginn');
  if (wunsch !== null && wunsch !== ereignis) r.hinweise.push(`Die Mitgliedschaft beginnt kraft Gesetzes am ${datumText(ereignis)} – lückenlos an die bisherige Versicherung.`);
  if (!freiwillig) r.hinweise.push(`Teilen Sie Ihrem Arbeitgeber bzw. der Meldestelle die VitaPlus bis ${datumText(frist)} mit.`);

  switch (kuenftig) {
    case 'BESCHAEFTIGT': r.nachweise.add('Bescheinigung des Arbeitgebers über den Beginn der Beschäftigung'); break;
    case 'RENTNER': r.nachweise.add('Rentenbescheid oder Rentenantrag'); break;
    case 'STUDENT': r.nachweise.add('Immatrikulationsbescheinigung'); break;
    case 'ALG': r.nachweise.add('Bewilligungsbescheid der Agentur für Arbeit'); break;
    case 'BUERGERGELD': r.nachweise.add('Bewilligungsbescheid des Jobcenters'); break;
    case 'SELBSTSTAENDIG': r.nachweise.add('Gewerbeanmeldung oder Nachweis der selbstständigen Tätigkeit'); break;
  }
  if (freiwillig && gkvBisher) r.nachweise.add('Vorversicherungsnachweis der bisherigen Krankenkasse');
  if (bisher === 'PRIVAT' && !freiwillig) r.nachweise.add('Bescheinigung über das Ende der privaten Krankenversicherung');
  r.text = `${freiwillig ? 'Freiwillige Mitgliedschaft' : 'Mitgliedschaft'} ab ${datumText(ereignis)} möglich`
    + (gkvBisher ? ' (sofortiges Wahlrecht, nahtlos an die bisherige Versicherung).' : '.');
}

// ---------------------------------------------------------------- (A) Mitgliedsbescheinigung

/** Mitgliedsbescheinigung für ein bestehendes Mitglied */
export function bescheinigung(a: Angaben, k: Kontext): Ergebnis {
  const r = new Pruefung();
  r.art = 'BESCHEINIGUNG';
  r.eingang = k.heute;
  const zweck = text(a, 'zweck');
  if (k.versicherungsart === 'FAMILIENVERSICHERT') {
    r.nicht('Sie sind familienversichert und haben keine eigene Mitgliedschaft. Den Nachweis Ihrer Familienversicherung finden Sie unter Dokumente.', 'zweck');
  }
  if (zweck === '') r.nicht('Bitte wählen Sie, wofür Sie die Bescheinigung benötigen.', 'zweck');
  if (zweck === 'ARBEITGEBER') {
    r.hinweise.push('Ihr Arbeitgeber erhält die Mitgliedsbescheinigung elektronisch, sobald er Sie bei uns anmeldet. Eine Bescheinigung auf Papier braucht er nicht.');
  }
  r.beginnNeu = k.mitgliedSeit;
  r.endeBisher = k.mitgliedBis;
  r.text = `Mitglied der VitaPlus seit ${k.mitgliedSeit === null ? '–' : datumText(k.mitgliedSeit)}`
    + (k.mitgliedBis === null ? '.' : `, Mitgliedschaft endet am ${datumText(k.mitgliedBis)}.`);
  return r.ergebnis();
}

/**
 * Vorprüfung in Klartext für die Zusammenfassung eines Formulars: Ergebnis, Gründe zur persönlichen Prüfung, Hinweise
 * und einzureichende Nachweise. Bei „nicht möglich“ nur das Ergebnis (das Formular meldet den Grund am Feld). Wie Ergebnis.klartext.
 */
export function klartext(e: Ergebnis): string[] {
  const l: string[] = [];
  if (e.ergebnisText) l.push(e.ergebnisText);
  if (e.einstufung === 'NICHT_MOEGLICH') return l;
  for (const g of e.gruende) if (g.art === 'PRUEFUNG' && !l.includes(g.text)) l.push(g.text);
  for (const h of e.hinweise) if (!l.includes(h)) l.push(h);
  if (e.nachweise.length) l.push(`Bitte reichen Sie ein: ${e.nachweise.join(', ')}${e.nachweisBis ? ` – spätestens bis ${datumText(e.nachweisBis)}.` : '.'}`);
  return l;
}

/** Erster Grund, der den Antrag ausschließt */
export function ausschluss(e: Ergebnis): Grund | undefined {
  return e.gruende.find(g => g.art === 'NICHT_MOEGLICH');
}

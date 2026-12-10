import { grenzwerte, fortgeschrieben, Jahreswerte } from '../grenzwerte';

/**
 * Voraussetzungen der Familienversicherung (§ 10 SGB V) für eine anzumeldende Person – wie Familienregeln.java des
 * Backends. Rein rechnerisch: vorhandene Angehörige und Einkommen des Mitglieds kommen über den Kontext.
 */

export const PARTNER = ['EHEPARTNER', 'LEBENSPARTNER'];
export const KINDER = ['KIND', 'STIEFKIND', 'ENKELKIND', 'PFLEGEKIND', 'ADOPTIONSPFLEGE'];
const LEIBLICH_ODER_STIEF = ['KIND', 'STIEFKIND', 'ADOPTIONSPFLEGE'];
export const AUSBILDUNG = ['SCHULE', 'AUSBILDUNG', 'STUDIUM', 'FREIWILLIGES_JAHR'];
/** Dienste, die die Altersgrenze von 25 Jahren verlängern (Wehrdienst, Freiwilligendienst, Entwicklungsdienst) */
export const DIENSTARTEN = ['WEHRDIENST', 'FREIWILLIGENDIENST', 'ENTWICKLUNGSDIENST'];

const VERLAENGERUNG_MAX_TAGE = 365;
const SPARER_PAUSCHBETRAG = 1000;
const RUECKWIRKEND_MONATE = 12;
const VORAUS_MONATE = 6;

export type Einstufung = 'MOEGLICH' | 'PRUEFUNG' | 'NICHT_MOEGLICH';

export interface Grund {
  art: Einstufung;
  text: string;
  /** relativ zum Personeneintrag, z. B. „einkommen.minijob“ */
  feld: string;
}

export interface Kontext {
  /** ISO-Datum (Zeitraffer) */
  heute: string;
  mitgliedEinkommenMonat: number;
  mitgliedFamilienversichert: boolean;
  partnerVorhanden: boolean;
}

export interface Ergebnis {
  einstufung: Einstufung;
  gruende: Grund[];
  hinweise: string[];
  beginn: string;
  alterBeiBeginn: number;
  gesamteinkommen: number;
  grenze: number;
  endeVoraussichtlich: string | null;
  nachweise: string[];
  grenzwerteJahr: number;
  grenzwerteEndgueltig: boolean;
}

// ---------------------------------------------------------------- Datum (ISO, ohne Zeitzone)

function teile(iso: string): [number, number, number] {
  return [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))];
}

function iso(j: number, m: number, t: number): string {
  return `${String(j).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
}

function monatsTage(j: number, m: number): number {
  return new Date(Date.UTC(j, m, 0)).getUTCDate();
}

/** Monate addieren; ein nicht vorhandener Tag wird auf den Monatsletzten gekürzt (wie LocalDate.plusMonths). */
export function plusMonate(d: string, n: number): string {
  const [j, m, t] = teile(d);
  const gesamt = j * 12 + (m - 1) + n;
  const nj = Math.floor(gesamt / 12), nm = (gesamt % 12) + 1;
  return iso(nj, nm, Math.min(t, monatsTage(nj, nm)));
}

export function plusTage(d: string, n: number): string {
  const [j, m, t] = teile(d);
  const x = new Date(Date.UTC(j, m - 1, t + n));
  return iso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
}

function tageZwischen(von: string, bis: string): number {
  const [a, b, c] = teile(von), [x, y, z] = teile(bis);
  return Math.round((Date.UTC(x, y - 1, z) - Date.UTC(a, b - 1, c)) / 86_400_000);
}

export function alterAm(geburt: string, stichtag: string): number {
  const [gj, gm, gt] = teile(geburt), [sj, sm, st] = teile(stichtag);
  let alter = sj - gj;
  if (sm < gm || (sm === gm && st < gt)) alter--;
  return alter;
}

/** Letzter Tag vor dem n-ten Geburtstag – mit ihm ist das n-te Lebensjahr vollendet. */
export function vollendung(geburt: string, jahre: number): string {
  return plusTage(plusMonate(geburt, jahre * 12), -1);
}

const spaeter = (a: string | null, b: string | null) => (a === null ? b : b === null ? a : a > b ? a : b);
const frueher = (a: string | null, b: string | null) => (a === null ? b : b === null ? a : a < b ? a : b);
const datumText = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const r2 = (n: number) => Math.floor(n * 100 + 0.5) / 100;
const euro = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

// ---------------------------------------------------------------- Angaben lesen

type Angaben = Record<string, any>;

function ja(p: Angaben | undefined, feld: string): boolean {
  const v = p?.[feld];
  return v === true || v === 'JA';
}

function text(p: Angaben | undefined, feld: string): string {
  const v = p?.[feld];
  return v === undefined || v === null ? '' : String(v).trim();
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

// ---------------------------------------------------------------- Einkommen

export function abfindungsanteil(e: Angaben | undefined, stichtag: string): number {
  const abfindung = betrag(e, 'abfindung'), entgelt = betrag(e, 'abfindungLetztesEntgelt');
  const ende = datum(e, 'abfindungBeschaeftigungsende');
  if (abfindung <= 0 || entgelt <= 0 || ende === null) return 0;
  const monate = Math.floor(abfindung / entgelt);
  return stichtag > ende && stichtag <= plusMonate(ende, monate) ? entgelt : 0;
}

/** Regelmäßiges monatliches Gesamteinkommen aus den Angaben unter „einkommen“. */
export function gesamteinkommen(p: Angaben, stichtag: string): number {
  const e = p['einkommen'];
  return r2(betrag(e, 'arbeitsentgelt') + betrag(e, 'einmalzahlungenJahr') / 12 + betrag(e, 'minijob') + betrag(e, 'gewinnJahr') / 12
    + betrag(e, 'vermietungJahr') / 12 + Math.max(0, betrag(e, 'kapitalertraegeJahr') - SPARER_PAUSCHBETRAG) / 12 + betrag(e, 'rente')
    + abfindungsanteil(e, stichtag));
}

/** Bei einem Minijob gilt für das gesamte Einkommen die Geringfügigkeitsgrenze. */
export function mitMinijob(p: Angaben): boolean {
  return betrag(p['einkommen'], 'minijob') > 0;
}

/** Kalendertage der Dienste unter „dienste“; es zählen nur die Dienstarten nach DIENSTARTEN. */
export function dienstTage(p: Angaben): number {
  let tage = 0;
  for (const dienst of Array.isArray(p['dienste']) ? p['dienste'] : []) {
    if (!DIENSTARTEN.includes(text(dienst, 'art'))) continue;
    const von = datum(dienst, 'von'), bis = datum(dienst, 'bis');
    if (von !== null && bis !== null && bis >= von) tage += tageZwischen(von, bis) + 1;
  }
  return tage;
}

// ---------------------------------------------------------------- Prüfung

/** Beginn: Wunschtermin, frühestens nach dem Ende der Vorversicherung, ab Geburt bzw. ab Aufnahme in Adoptionspflege. */
export function beginn(p: Angaben): string | null {
  let b = datum(p, 'beginn');
  const vorEnde = datum(p, 'vorversicherungEnde');
  if (vorEnde !== null && ['GESETZLICH', 'PRIVAT', 'FAMILIENVERSICHERT'].includes(text(p, 'vorversicherung'))) b = spaeter(b, plusTage(vorEnde, 1));
  b = spaeter(b, datum(p, 'geburtsdatum'));
  if (text(p, 'beziehung') === 'ADOPTIONSPFLEGE') b = spaeter(b, datum(p, 'adoptionAufnahmedatum'));
  return b;
}

function altersgrund(alter: number, taetigkeit: string, ende: string, geburt: string): string {
  if (alter >= 25 || AUSBILDUNG.includes(taetigkeit)) {
    return 'Kinder in Schule, Ausbildung, Studium oder Freiwilligendienst sind höchstens bis zum 25. Geburtstag mitversichert (verlängert um Dienstzeiten). '
      + `Nach Ihren Angaben endet die Familienversicherung am ${datumText(ende)}.`;
  }
  if (taetigkeit === 'NICHT_ERWERBSTAETIG' || alter >= 23) {
    return 'Kinder, die nicht erwerbstätig sind, sind bis zum 23. Geburtstag mitversichert – ein Minijob zählt dabei nicht als Erwerbstätigkeit.';
  }
  return `Erwerbstätige Kinder sind nur bis zum 18. Geburtstag (${datumText(plusTage(vollendung(geburt, 18), 1))}) mitversichert. Danach ist eine eigene Versicherung nötig.`;
}

export function pruefen(p: Angaben, k: Kontext): Ergebnis {
  const gruende: Grund[] = [];
  const hinweise: string[] = [];
  const nachweise = new Set<string>();
  const nicht = (t: string, feld: string) => gruende.push({ art: 'NICHT_MOEGLICH', text: t, feld });
  const pruefung = (t: string, feld: string) => gruende.push({ art: 'PRUEFUNG', text: t, feld });
  const beziehung = text(p, 'beziehung');
  const partner = PARTNER.includes(beziehung), kind = KINDER.includes(beziehung);
  const geburt = datum(p, 'geburtsdatum');
  const wunsch = datum(p, 'beginn');
  const start = beginn(p) ?? k.heute;
  const gw: Jahreswerte = grenzwerte(start);
  const alter = geburt === null ? 0 : alterAm(geburt, start);
  const einkommen = gesamteinkommen(p, start);
  const grenze = mitMinijob(p) ? gw.minijob : gw.gesamteinkommen;
  let ende: string | null = null;

  if (k.mitgliedFamilienversichert) nicht('Sie sind selbst familienversichert. Angehörige kann nur anmelden, wer selbst Mitglied ist.', 'beziehung');
  if (!partner && !kind) nicht('Mitversichert werden können nur Ehe- oder Lebenspartner und Kinder.', 'beziehung');

  if (wunsch !== null) {
    if (wunsch < plusMonate(k.heute, -RUECKWIRKEND_MONATE)) {
      pruefung(`Der Beginn liegt mehr als ${RUECKWIRKEND_MONATE} Monate zurück. Ob die Familienversicherung so weit rückwirkend besteht, prüfen wir persönlich.`, 'beginn');
    }
    if (wunsch > plusMonate(k.heute, VORAUS_MONATE)) nicht(`Eine Anmeldung ist höchstens ${VORAUS_MONATE} Monate im Voraus möglich.`, 'beginn');
    if (start !== wunsch) hinweise.push(`Die Familienversicherung kann frühestens am ${datumText(start)} beginnen.`);
  }

  if (!ja(p, 'wohnsitzDeutschland')) nicht('Familienversichert werden kann nur, wer in Deutschland wohnt oder sich gewöhnlich hier aufhält.', 'wohnsitzDeutschland');
  const vorversicherung = text(p, 'vorversicherung');
  if (['GESETZLICH', 'PRIVAT'].includes(vorversicherung) && datum(p, 'vorversicherungEnde') === null) {
    nicht(`Solange eine eigene ${vorversicherung === 'PRIVAT' ? 'private' : 'gesetzliche'} Versicherung besteht, ist eine Familienversicherung nicht möglich. Bitte geben Sie an, wann sie endet.`, 'vorversicherungEnde');
  }
  if (ja(p, 'versicherungsfreiOderBefreit')) {
    nicht('Wer versicherungsfrei ist (z. B. als Beamtin oder Beamter) oder sich von der Versicherungspflicht hat befreien lassen, kann nicht familienversichert werden.', 'versicherungsfreiOderBefreit');
  }
  if (ja(p, 'selbststaendig')) {
    const stunden = betrag(p, 'wochenstunden'), beschaeftigte = betrag(p, 'beschaeftigte');
    if (stunden > 20 || beschaeftigte >= 1) {
      nicht(`Die Selbstständigkeit gilt als hauptberuflich (${stunden > 20 ? 'mehr als 20 Wochenstunden' : 'mindestens eine mehr als geringfügig beschäftigte Person'}). Das schließt die Familienversicherung aus.`,
        stunden > 20 ? 'wochenstunden' : 'beschaeftigte');
    }
  }
  const e = p['einkommen'];
  if (betrag(e, 'minijob') > gw.minijob) {
    nicht(`Ein Minijob liegt nur bis ${euro(gw.minijob)} im Monat vor. Darüber ist die Beschäftigung versicherungspflichtig.`, 'einkommen.minijob');
  } else if (einkommen > grenze) {
    nicht(`Das regelmäßige Gesamteinkommen von ${euro(einkommen)} im Monat liegt über der Grenze von ${euro(grenze)}${mitMinijob(p) ? ' für einen Minijob' : ''} (${gw.jahr}).`, 'einkommen');
  }
  if (einkommen > 0) nachweise.add('EINKOMMEN');
  if (abfindungsanteil(e, start) > 0) hinweise.push('Ihre Abfindung zählt vorübergehend als Einkommen in Höhe des letzten Monatsentgelts.');
  if (['GESETZLICH', 'PRIVAT', 'FAMILIENVERSICHERT'].includes(vorversicherung)) nachweise.add('VORVERSICHERUNG');

  if (partner) {
    nachweise.add(beziehung === 'EHEPARTNER' ? 'HEIRATSURKUNDE' : 'LEBENSPARTNERSCHAFTSURKUNDE');
    if (k.partnerVorhanden) nicht('Es ist bereits ein Ehe- bzw. Lebenspartner familienversichert oder angemeldet.', 'beziehung');
    if (ja(p, 'mutterschutzOderElternzeit') && !['GESETZLICH', 'FAMILIENVERSICHERT'].includes(vorversicherung)) {
      nicht('Während Mutterschutz oder Elternzeit ist eine Familienversicherung nicht möglich, wenn unmittelbar vorher keine gesetzliche Krankenversicherung bestand.', 'mutterschutzOderElternzeit');
    }
    // Teilrente wegen Alters: maßgeblich ist das Einkommen mit der Vollrente, wenn vorher keine gesetzliche Krankenversicherung bestand
    if (ja(p, 'teilrente') && !ja(p, 'vorTeilrenteGesetzlich')) {
      const mitVollrente = r2(einkommen - betrag(e, 'rente') + betrag(p, 'vollrenteMonat'));
      if (mitVollrente > grenze) {
        nicht(`Bei einer Teilrente wegen Alters ist eine Familienversicherung nicht möglich, wenn das Einkommen mit der Vollrente (${euro(mitVollrente)}) über der Grenze von ${euro(grenze)} läge und unmittelbar vor der Teilrente keine gesetzliche Krankenversicherung bestand.`, 'vollrenteMonat');
      }
    }
  }

  if (kind && geburt !== null) {
    nachweise.add('GEBURTSURKUNDE');
    if (beziehung === 'STIEFKIND') {
      if (!ja(p, 'imHaushalt') && !ja(p, 'ueberwiegendUnterhalten')) nicht('Stiefkinder sind mitversichert, wenn sie in Ihrem Haushalt leben oder Sie sie überwiegend unterhalten.', 'imHaushalt');
      if (ja(p, 'imHaushalt')) nachweise.add('MELDEBESCHEINIGUNG');
    } else if (beziehung === 'ENKELKIND') {
      if (ja(p, 'elternteilFamilienversichert')) hinweise.push('Als Kind eines familienversicherten Kindes ist Ihr Enkelkind ohne weitere Voraussetzungen mitversicherbar.');
      else if (!ja(p, 'imHaushalt') && !ja(p, 'ueberwiegendUnterhalten')) nicht('Enkelkinder sind mitversichert, wenn sie in Ihrem Haushalt leben oder Sie sie überwiegend unterhalten.', 'ueberwiegendUnterhalten');
      if (ja(p, 'imHaushalt')) nachweise.add('MELDEBESCHEINIGUNG');
    } else if (beziehung === 'PFLEGEKIND') {
      nachweise.add('PFLEGE_ADOPTION');
      if (ja(p, 'pflegeBerufsmaessig')) nicht('Kinder in berufsmäßiger Pflege (z. B. gegen Entgelt in einer Erziehungsstelle) gelten nicht als Pflegekinder.', 'pflegeBerufsmaessig');
      else if (!ja(p, 'pflegeLangfristig')) nicht('Ein Pflegekind muss auf längere Dauer wie ein eigenes Kind in Ihrem Haushalt leben.', 'pflegeLangfristig');
    } else if (beziehung === 'ADOPTIONSPFLEGE') {
      nachweise.add('PFLEGE_ADOPTION');
      if (!ja(p, 'adoptionEinwilligung')) nicht('Ein Kind in Adoptionspflege ist mitversichert, sobald die leiblichen Eltern in die Adoption eingewilligt haben.', 'adoptionEinwilligung');
    }

    const taetigkeit = text(p, 'taetigkeit');
    const bis18 = vollendung(geburt, 18), bis23 = vollendung(geburt, 23), bis25 = vollendung(geburt, 25);
    const tage = dienstTage(p);
    if ((Array.isArray(p['dienste']) ? p['dienste'] : []).some((d: Angaben) => !DIENSTARTEN.includes(text(d, 'art')))) {
      hinweise.push('Die Altersgrenze verlängern nur Wehrdienst, Freiwilligendienst oder Entwicklungsdienst; andere Zeiten zählen nicht.');
    }
    const verlaengerung = Math.min(tage, VERLAENGERUNG_MAX_TAGE);
    const bis25verlaengert = plusTage(bis25, verlaengerung);
    if (tage > 0) nachweise.add('DIENSTZEIT');
    if (tage > VERLAENGERUNG_MAX_TAGE) hinweise.push('Dienstzeiten verlängern die Altersgrenze um höchstens zwölf Monate.');

    if (alter < 18) ende = bis18;
    else if (AUSBILDUNG.includes(taetigkeit)) {
      nachweise.add('SCHULBESCHEINIGUNG');
      ende = frueher(datum(p, 'ausbildungEnde'), bis25verlaengert);
    } else if (taetigkeit === 'NICHT_ERWERBSTAETIG') ende = bis23;
    else ende = bis18;
    if (ende !== null && ende < bis18) ende = bis18;

    const behinderung = ja(p, 'behinderung');
    const ueberAltersgrenze = ende !== null && start > ende;
    if (behinderung) {
      nachweise.add('BEHINDERUNG');
      const seit = datum(p, 'behinderungSeit');
      const innerhalb = seit !== null && seit <= bis25verlaengert;
      if (ja(p, 'selbstUnterhalt')) {
        if (start > ende!) nicht('Über die Altersgrenze hinaus sind Kinder mit Behinderung nur mitversichert, wenn sie sich nicht selbst unterhalten können.', 'selbstUnterhalt');
      } else if (!innerhalb) {
        if (start > ende!) nicht('Ohne Altersgrenze mitversichert ist ein Kind mit Behinderung nur, wenn die Behinderung schon bestand, als es wegen seines Alters familienversichert sein konnte.', 'behinderungSeit');
      } else {
        if (start > ende!) pruefung('Ihr Kind ist älter als die Altersgrenze. Wegen der Behinderung prüfen wir die Familienversicherung ohne Altersgrenze persönlich.', 'behinderung');
        ende = null;
      }
    }
    if (ueberAltersgrenze && !behinderung) nicht(altersgrund(alter, taetigkeit, ende!, geburt), alter >= 18 ? 'taetigkeit' : 'geburtsdatum');
    if (ende !== null && verlaengerung > 0 && AUSBILDUNG.includes(taetigkeit) && ende > bis25) {
      hinweise.push(`Durch Ihre Dienstzeit verlängert sich die Familienversicherung über den 25. Geburtstag hinaus bis zum ${datumText(ende)}.`);
    }

    const anderer = p['andererElternteil'];
    if (LEIBLICH_ODER_STIEF.includes(beziehung) && anderer && typeof anderer === 'object') {
      const versicherung = text(anderer, 'versicherung');
      const ek = betrag(anderer, 'einkommenMonat');
      if (ja(anderer, 'verheiratetMitMitglied') && versicherung !== 'GESETZLICH' && ek > gw.jahresarbeitsentgeltgrenzeMonat && ek > k.mitgliedEinkommenMonat) {
        nicht(`Der andere Elternteil ist nicht gesetzlich versichert und verdient regelmäßig mehr als ${euro(gw.jahresarbeitsentgeltgrenzeMonat)} im Monat und mehr als Sie. In diesem Fall ist das Kind nicht familienversichert.`,
          'andererElternteil.einkommenMonat');
      }
      if (versicherung === 'GESETZLICH') {
        const wahl = text(anderer, 'wahl');
        if (wahl === '') pruefung('Beide Elternteile sind gesetzlich versichert. Bitte wählen Sie, über wen Ihr Kind familienversichert sein soll.', 'andererElternteil.wahl');
        else if (wahl === 'ANDERER') nicht('Sie haben gewählt, dass Ihr Kind über den anderen Elternteil versichert wird. Bitte melden Sie es dort an.', 'andererElternteil.wahl');
      }
    }
  }

  const einstufung: Einstufung = gruende.some(g => g.art === 'NICHT_MOEGLICH') ? 'NICHT_MOEGLICH' : gruende.length === 0 ? 'MOEGLICH' : 'PRUEFUNG';
  if (!gw.endgueltig) hinweise.push(`Die Grenzwerte für ${gw.jahr} sind vorläufig.`);
  if (fortgeschrieben(start)) hinweise.push(`Für ${start.slice(0, 4)} liegen noch keine Grenzwerte vor; wir rechnen mit denen von ${gw.jahr}.`);
  return {
    einstufung, gruende, hinweise, beginn: start, alterBeiBeginn: alter, gesamteinkommen: einkommen, grenze, endeVoraussichtlich: ende,
    nachweise: [...nachweise], grenzwerteJahr: gw.jahr, grenzwerteEndgueltig: gw.endgueltig,
  };
}

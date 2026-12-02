import { Benutzer, Store, Vorgang } from '../models';
import { BEITRAG } from '../konfiguration';
import { berechneBeitrag } from '../util/berechnungen';
import { alterAm, formatDatum, heute, heuteIso, toIso } from '../util/datum';
import { bundesland } from '../util/kalender';
import { postfachNachricht } from './api-kontext';
import { ausFragebogen } from './familienangaben';
import { kartenSperren, uebernehmen } from './familienfristen';
import { pruefen } from './familienregeln';
import { familienKontext } from './handler-familie-karten';
import { Anfrage } from './api-kontext';

/**
 * Fachliche Auswertung der Fragebögen mit Brief-PIN in der Simulation – wie de.vitaplus.einmal.Fragebogenauswertung:
 * Familienversicherung mit derselben Regelbasis (familienregeln.ts, familienangaben.ts), Unfall nach Zuständigkeit,
 * Einkommensanfrage mit Beitragsfestsetzung, Statusklärung mit Anschlussversicherung.
 */

export interface Auswertung {
  ergebnis: Record<string, any>;
  /** gesetzt = sofort erledigt, sonst Prüfung durch das Team */
  status?: 'GENEHMIGT';
  statusText?: string;
  brief: string;
}

const euro = (b: number) => b.toFixed(2).replace('.', ',') + ' €';
const s = (d: any, feld: string) => (d?.[feld] === undefined || d?.[feld] === null ? '' : String(d[feld]));
const monatsende = () => toIso(new Date(heute().getFullYear(), heute().getMonth() + 1, 0));

function monatsbeitrag(b: Benutzer): number {
  return berechneBeitrag({ beschaeftigung: 'SELBSTSTAENDIG', bruttoMonat: b.bruttoMonat ?? 0, kinder: b.kinderAnzahl ?? 0,
    alter: alterAm(b.geburtsdatum), krankengeldanspruch: false, bundesland: bundesland(b) }).summeVersicherter;
}

function bescheid(b: Benutzer, vorher: number, neu: number, grundlage: string, vorgangId?: string) {
  const ab = toIso(new Date(heute().getFullYear(), heute().getMonth() + 1, 1));
  postfachNachricht(b.id, `Ihr Beitragsbescheid ab ${formatDatum(ab)}`,
    `ab dem ${formatDatum(ab)} beträgt Ihr monatlicher Beitrag ${euro(neu)} (bisher ${euro(vorher)}). ${grundlage}`,
    { kategorie: 'BEITRAG', absender: 'Mitgliedschaft & Beiträge', vorgangId, wichtig: true } as any);
}

export function festsetzenNachFragebogen(b: Benutzer, einnahmen: number, vorlaeufig: boolean, vorgangId?: string): number {
  const vorher = monatsbeitrag(b);
  b.bruttoMonat = Math.min(Math.max(Math.round(einnahmen * 100) / 100, BEITRAG.mindestbemessungSelbststaendig), BEITRAG.bemessungsgrenzeMonat);
  (b as any).beitragVorlaeufig = vorlaeufig || undefined;
  const neu = monatsbeitrag(b);
  bescheid(b, vorher, neu, (vorlaeufig ? 'Vorläufige Festsetzung nach Ihrer Erklärung über die voraussichtlichen Einnahmen von ' : 'Grundlage sind Ihre Einnahmen laut Steuerbescheid von ')
    + `${euro(einnahmen)} monatlich${einnahmen < BEITRAG.mindestbemessungSelbststaendig ? `, mindestens die Mindestbemessungsgrundlage von ${euro(BEITRAG.mindestbemessungSelbststaendig)}` : ''}`
    + `${einnahmen > BEITRAG.bemessungsgrenzeMonat ? ', höchstens die Beitragsbemessungsgrenze' : ''}`
    + (vorlaeufig ? '. Sobald der Steuerbescheid vorliegt, setzen wir den Beitrag endgültig fest (§ 240 Abs. 4a SGB V).' : '.'), vorgangId);
  return neu;
}

export function hoechstbeitragFestsetzen(b: Benutzer, grund: string, vorgangId?: string): number {
  const vorher = monatsbeitrag(b);
  b.bruttoMonat = BEITRAG.bemessungsgrenzeMonat;
  const neu = monatsbeitrag(b);
  bescheid(b, vorher, neu, `${grund} Wir setzen Ihren Beitrag deshalb nach der Beitragsbemessungsgrenze fest (§ 240 Abs. 1 SGB V). Reichen Sie den Nachweis `
    + 'innerhalb von zwölf Monaten nach, setzen wir den Beitrag rückwirkend neu fest.', vorgangId);
  return neu;
}

function anschlussversicherung(b: Benutzer) {
  if (b.versicherungsart !== 'FREIWILLIG') {
    b.versicherungsart = 'FREIWILLIG';
    (b as any).anschlussversicherungSeit = toIso(new Date(heute().getFullYear(), heute().getMonth() + 1, 1));
  }
}

export function unfallZustaendigkeit(d: any): string {
  switch (s(d, 'unfallart')) {
    case 'ARBEIT': case 'SCHULE': return 'UNFALLVERSICHERUNG';
    case 'BEHANDLUNG': return 'BEHANDLUNGSFEHLER';
    case 'VERKEHR': return ['ANDERE', 'UNKLAR'].includes(s(d, 'verursacher')) ? 'ERSATZANSPRUCH' : 'KEIN_DRITTER';
    case 'GEWALT': return 'ERSATZANSPRUCH';
    case 'TIER': return s(d, 'halterBekannt') === 'JA' ? 'ERSATZANSPRUCH' : 'KEIN_DRITTER';
    case 'SPORT': case 'HAUS': return s(d, 'fremdbeteiligt') === 'JA' ? 'ERSATZANSPRUCH' : 'KEIN_DRITTER';
    default: return 'KEIN_DRITTER';
  }
}

export function absendenAuswerten(a: Anfrage, b: Benutzer, typ: string, d: Record<string, any>, v: Vorgang): Auswertung {
  switch (typ) {
    case 'BESTANDSPRUEFUNG_FAMILIE': {
      const personen: any[] = [];
      const zeilen: string[] = [];
      let entfallen = 0, pruefung = 0;
      for (const eintrag of d['angehoerige'] || []) {
        const f = a.store.familie.find(x => x.id === eintrag['angehoeriger'] && x.hauptversicherterId === b.id && x.status === 'AKTIV');
        if (!f) continue;
        const r = pruefen(ausFragebogen(f, eintrag) as any, familienKontext({ ...a, benutzer: b }, f.id));
        const name = `${f.vorname} ${f.nachname}`;
        personen.push({ id: f.id, name, einstufung: r.einstufung, gruende: r.gruende.filter(g => g.art !== 'MOEGLICH').map(g => g.text) });
        if (r.einstufung === 'NICHT_MOEGLICH') {
          entfallen++;
          zeilen.push(`- ${name}: Die Voraussetzungen liegen nach Ihren Angaben möglicherweise nicht mehr vor (${r.gruende.filter(g => g.art === 'NICHT_MOEGLICH').map(g => g.text).join('; ')}).`);
        } else if (r.einstufung === 'PRUEFUNG') {
          pruefung++;
          zeilen.push(`- ${name}: Wir prüfen die Angaben noch.`);
        } else {
          // Angaben sind zugleich der Nachweis: Tätigkeit, Ausbildung und Einkommen übernehmen
          uebernehmen(f as any, eintrag);
          zeilen.push(`- ${name}: Die Familienversicherung besteht fort.`);
        }
      }
      const text = `vielen Dank für Ihre Angaben zur Bestandsprüfung der Familienversicherung.\n\n${zeilen.join('\n')}`;
      const ergebnis = { personen, entfallen, pruefen: pruefung };
      if (entfallen + pruefung === 0) return { ergebnis, status: 'GENEHMIGT', statusText: 'Familienversicherung besteht fort', brief: text };
      return { ergebnis, brief: `${text}\n\nWir prüfen die Angaben und melden uns mit einem Bescheid.` };
    }
    case 'UNFALLFRAGEBOGEN': {
      const z = unfallZustaendigkeit(d);
      const ergebnis = { zustaendigkeit: z };
      if (z === 'UNFALLVERSICHERUNG') return { ergebnis, brief: `vielen Dank für Ihre Angaben. Für ${s(d, 'unfallart') === 'SCHULE' ? 'Unfälle in Schule, Hochschule und Kita' : 'Arbeits- und Wegeunfälle'} `
        + 'ist die gesetzliche Unfallversicherung zuständig. Wir klären die Kosten direkt mit ihr (§ 105 SGB X) – Sie müssen nichts weiter tun.' };
      if (z === 'ERSATZANSPRUCH') return { ergebnis, brief: 'vielen Dank für Ihre Angaben. Wir prüfen, ob wir die Behandlungskosten bei der verantwortlichen '
        + 'Person oder deren Versicherung zurückfordern (§ 116 SGB X). Für Sie entstehen dadurch keine Nachteile; Ihre Leistungen sind gesichert.' };
      if (z === 'BEHANDLUNGSFEHLER') return { ergebnis, brief: 'vielen Dank für Ihre Angaben. Wir unterstützen Sie bei der Klärung des möglichen '
        + 'Behandlungsfehlers (§ 66 SGB V) und melden uns, um das weitere Vorgehen zu besprechen.' };
      return { ergebnis, status: 'GENEHMIGT', statusText: 'Kein Ersatzanspruch – Fall abgeschlossen',
        brief: 'vielen Dank für Ihre Angaben. Es ergeben sich keine Ansprüche gegen Dritte; für Sie ist nichts weiter zu tun.' };
    }
    case 'EINKOMMENSANFRAGE': {
      const summe = s(d, 'einnahmenVorhanden') === 'JA' ? (d['einnahmen'] || []).reduce((n: number, e: any) => n + (Number(e?.betrag) || 0), 0) : 0;
      const vorlaeufig = s(d, 'nachweisart') === 'ERKLAERUNG';
      const ergebnis: Record<string, any> = { einnahmenMonat: Math.round(summe * 100) / 100, vorlaeufig };
      if (b.versicherungsart !== 'FREIWILLIG') return { ergebnis, brief: 'vielen Dank für Ihre Angaben zu Ihren Einnahmen. Wir prüfen sie und melden uns.' };
      const neu = festsetzenNachFragebogen(b, summe, vorlaeufig, v.id);
      ergebnis['beitragNeu'] = neu;
      return { ergebnis, status: 'GENEHMIGT', statusText: `Beitrag ${vorlaeufig ? 'vorläufig ' : ''}festgesetzt: ${euro(neu)} monatlich`,
        brief: `vielen Dank für Ihre Angaben. Ihr monatlicher Beitrag beträgt ab dem nächsten Monat ${euro(neu)}${vorlaeufig ? ' (vorläufig, bis der Steuerbescheid vorliegt)' : ''}. `
          + 'Den Beitragsbescheid schicken wir Ihnen gesondert.' };
    }
    case 'STATUSKLAERUNG':
      return status(b, d);
    default:
      return { ergebnis: {}, brief: 'Ihre Angaben sind bei uns eingegangen. Wir melden uns, falls wir Fragen haben.' };
  }
}

function status(b: Benutzer, d: Record<string, any>): Auswertung {
  const folge = s(d, 'folge');
  const ergebnis: Record<string, any> = { folge };
  let art = 'ANSCHLUSSVERSICHERUNG';
  let text = '';
  switch (folge) {
    case 'BESCHAEFTIGUNG':
      if (s(d, 'minijob') === 'JA') text = 'ein Minijob begründet keine eigene Pflichtversicherung.';
      else { art = 'VORRANG'; text = 'Sie sind mit der neuen Beschäftigung pflichtversichert (§ 5 Abs. 1 Nr. 1 SGB V); Ihr Arbeitgeber meldet Sie an. Eine Anschlussversicherung entsteht nicht.'; }
      break;
    case 'LEISTUNG':
      art = 'VORRANG';
      text = `mit dem Bezug von ${s(d, 'leistung') === 'BUERGERGELD' ? 'Bürgergeld' : 'Arbeitslosengeld'} sind Sie pflichtversichert (§ 5 Abs. 1 Nr. 2 bzw. 2a SGB V); `
        + 'die Meldung übernimmt die Agentur für Arbeit bzw. das Jobcenter.';
      break;
    case 'STUDIUM':
      art = 'VORRANG';
      text = 'als Studentin bzw. Student sind Sie in der studentischen Krankenversicherung pflichtversichert (§ 5 Abs. 1 Nr. 9 SGB V). '
        + 'Bitte lassen Sie uns die Immatrikulation über die Hochschule melden.';
      break;
    case 'RENTE':
      art = 'VORRANG';
      text = 'mit dem Rentenantrag prüfen wir die Krankenversicherung der Rentner (§ 5 Abs. 1 Nr. 11 SGB V); bis zur Entscheidung bleiben Sie versichert.';
      break;
    case 'FAMILIE': {
      const t = s(d, 'taetigkeit');
      const ende = s(d, 'endeDatum') || heuteIso();
      const beginn = toIso(new Date(Number(ende.slice(0, 4)), Number(ende.slice(5, 7)) - 1, Number(ende.slice(8, 10)) + 1));
      const p: Record<string, any> = { beziehung: s(d, 'beziehung'), vorname: b.vorname, nachname: b.nachname, geburtsdatum: b.geburtsdatum, wohnsitzDeutschland: true,
        vorversicherung: 'KEINE', beginn, taetigkeit: t === 'MINIJOB' || !t ? 'NICHT_ERWERBSTAETIG' : t,
        einkommen: t === 'MINIJOB' ? { minijob: Number(d['einkommenMonat']) || 0 } : { arbeitsentgelt: Number(d['einkommenMonat']) || 0 } };
      const r = pruefen(p as any, { heute: heuteIso(), mitgliedEinkommenMonat: 0, mitgliedFamilienversichert: false, partnerVorhanden: false });
      ergebnis['vorpruefung'] = r.einstufung;
      if (r.einstufung === 'NICHT_MOEGLICH') {
        text = `nach Ihren Angaben ist eine Familienversicherung nicht möglich: ${r.gruende.filter(g => g.art === 'NICHT_MOEGLICH').map(g => g.text).join('; ')}.`;
      } else {
        art = 'FAMILIENVERSICHERUNG';
        text = 'nach unserer Vorprüfung ist eine Familienversicherung möglich (§ 10 SGB V). Sie geht der Anschlussversicherung vor (§ 188 Abs. 4 Satz 3 SGB V). '
          + `Bitte lassen Sie sie über das Mitglied ${s(d, 'mitgliedKasse') ? `bei der ${s(d, 'mitgliedKasse')} ` : ''}beantragen und schicken Sie uns die Bestätigung.`;
      }
      break;
    }
    case 'AUSLAND':
      if (s(d, 'dauerhaft') === 'JA') {
        art = 'ENDE_AUSLAND';
        text = `mit dem dauerhaften Umzug nach ${s(d, 'land')} endet Ihre Mitgliedschaft (kein Wohnsitz in Deutschland). Wir prüfen das und schicken Ihnen eine Bestätigung.`;
      } else text = 'ein vorübergehender Auslandsaufenthalt beendet die Versicherung nicht.';
      break;
    case 'PRIVAT':
      art = 'AUSTRITT';
      text = 'Sie haben eine private Krankenversicherung nachgewiesen. Wir prüfen den Nachweis; danach endet Ihre Mitgliedschaft mit dem Ende der bisherigen '
        + 'Versicherung (§ 188 Abs. 4 Satz 1 SGB V).';
      break;
  }
  ergebnis['ergebnis'] = art;
  if (art === 'ANSCHLUSSVERSICHERUNG') {
    anschlussversicherung(b);
    return { ergebnis, status: 'GENEHMIGT', statusText: 'Freiwillige Mitgliedschaft (Anschlussversicherung)',
      brief: `${text ? text + ' ' : ''}Ihre Versicherung setzt sich deshalb als freiwillige Mitgliedschaft fort (obligatorische Anschlussversicherung, `
        + '§ 188 Abs. 4 SGB V). Damit wir den Beitrag nach Ihren Einnahmen festsetzen können, schicken wir Ihnen eine Einkommensanfrage. '
        + 'Sind Sie anderweitig abgesichert, können Sie mit Nachweis austreten.' };
  }
  if (art === 'ENDE_AUSLAND' || art === 'AUSTRITT') return { ergebnis, brief: text };
  return { ergebnis, status: 'GENEHMIGT', statusText: art === 'VORRANG' ? 'Vorrangige Versicherung – keine Anschlussversicherung' : 'Familienversicherung möglich', brief: text };
}

/** Folge bei Nichtbeantwortung; liefert den Text für den Folgebrief (undefined = nach Aktenlage) */
export function folgeAuswerten(s0: Store, b: Benutzer, typ: string, v: Vorgang): string | undefined {
  switch (typ) {
    case 'BESTANDSPRUEFUNG_FAMILIE': {
      const ende = monatsende();
      const namen: string[] = [];
      for (const f of s0.familie.filter(x => x.hauptversicherterId === b.id && x.status === 'AKTIV')) {
        f.status = 'BEENDET';
        f.abgemeldetAm = ende;
        (f as any).endeGrund = 'Ende mangels Nachweis (Bestandsprüfung nicht beantwortet)';
        kartenSperren(s0, f.id, ende);
        namen.push(`${f.vorname} ${f.nachname}`);
      }
      v.daten['beendet'] = namen.join(', ');
      if (!namen.length) return 'Es sind keine Angehörigen mehr familienversichert.';
      return `Ohne Ihre Angaben können wir die Voraussetzungen nicht feststellen. Die Familienversicherung von ${namen.join(', ')} endet deshalb am ${formatDatum(ende)} `
        + '(§ 10 SGB V). Die Gesundheitskarten sind ab dem Folgetag gesperrt.\n\nWie geht es weiter? Sind Ihre Angehörigen nicht anderweitig versichert, bieten wir ihnen '
        + 'eine eigene Versicherung an – als freiwillige Mitgliedschaft (§ 188 Abs. 4 SGB V) oder, bei Ausbildung oder Beschäftigung, als Pflichtversicherung. '
        + 'Reichen Sie die Angaben nach, prüfen wir die Familienversicherung erneut.';
    }
    case 'EINKOMMENSANFRAGE': {
      if (b.versicherungsart !== 'FREIWILLIG') return 'Wir setzen Ihren Beitrag nach Aktenlage fest.';
      const neu = hoechstbeitragFestsetzen(b, 'Uns liegt bis zum Fristablauf kein Einkommensnachweis vor.', v.id);
      v.daten['beitragNeu'] = neu;
      return `Wir setzen Ihren Beitrag deshalb nach der Beitragsbemessungsgrenze fest (Höchstbeitrag ${euro(neu)} monatlich, § 240 Abs. 1 SGB V). `
        + 'Reichen Sie den Nachweis innerhalb von zwölf Monaten nach, setzen wir den Beitrag rückwirkend neu fest.';
    }
    case 'STATUSKLAERUNG': {
      anschlussversicherung(b);
      const neu = hoechstbeitragFestsetzen(b, 'Uns liegen keine Angaben zu Ihrer weiteren Absicherung und Ihren Einnahmen vor.', v.id);
      v.daten['ergebnis'] = 'ANSCHLUSSVERSICHERUNG';
      return `Ihre Versicherung setzt sich als freiwillige Mitgliedschaft fort (obligatorische Anschlussversicherung, § 188 Abs. 4 SGB V). Bis zum Nachweis Ihrer `
        + `Einnahmen gilt der Höchstbeitrag von ${euro(neu)} monatlich. Sind Sie anderweitig abgesichert (z. B. neue Beschäftigung, Familienversicherung, private `
        + 'Versicherung), können Sie mit Nachweis austreten bzw. wir beenden die Anschlussversicherung.';
    }
    default:
      return undefined;
  }
}

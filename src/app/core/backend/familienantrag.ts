import { Familienmitglied } from '../models';
import { GESPEICHERTE_VORAUSSETZUNGEN } from './familienangaben';
import { AUSBILDUNG, dienstTage, Einstufung, Ergebnis, gesamteinkommen, Grund, Kontext, PARTNER, pruefen } from './familienregeln';

/**
 * Anmeldung zur Familienversicherung: jede Person nach den Familienregeln, dazu der Abgleich mit gespeicherten
 * Angehörigen und innerhalb des Antrags (wie Familienantrag.java des Backends).
 */

export interface PersonErgebnis {
  index: number;
  vorname: string;
  nachname: string;
  ergebnis: Ergebnis;
}

export interface Antragspruefung {
  personen: PersonErgebnis[];
  /** Verstöße mit Pfad, z. B. „personen[1].einkommen.minijob“ */
  fehler: { feld: string; meldung: string }[];
  hinweise: string[];
}

const gleicherName = (a: string, b: string) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

/** Feld im Formular zu einem Grund der Regeln (die Summe des Einkommens hängt am passenden Betragsfeld) */
function feldImFormular(g: Grund, p: Record<string, any>): string {
  if (g.feld === 'einkommen') return (Number(p['einkommen']?.['minijob']) || 0) > 0 ? 'einkommen.minijob' : 'einkommen.arbeitsentgelt';
  return g.feld;
}

function einstufung(gruende: Grund[]): Einstufung {
  return gruende.some(g => g.art === 'NICHT_MOEGLICH') ? 'NICHT_MOEGLICH' : gruende.length ? 'PRUEFUNG' : 'MOEGLICH';
}

export function antragPruefen(daten: Record<string, any>, kontext: Kontext, laufende: Familienmitglied[]): Antragspruefung {
  const personen: Record<string, any>[] = Array.isArray(daten['personen']) ? daten['personen'] : [];
  const mitgliedEinkommen = kontext.mitgliedEinkommenMonat || Number(daten['mitgliedEinkommen']) || 0;
  let partnerGesehen = kontext.partnerVorhanden;
  const ergebnis: Antragspruefung = { personen: [], fehler: [], hinweise: [] };
  personen.forEach((p, i) => {
    const e = pruefen(p, { ...kontext, mitgliedEinkommenMonat: mitgliedEinkommen, partnerVorhanden: partnerGesehen });
    if (PARTNER.includes(p['beziehung'])) partnerGesehen = true;
    const gruende = [...e.gruende];
    // Abgleich mit gespeicherten Angehörigen und mit den übrigen Personen des Antrags
    if (laufende.some(f => gleicherName(f.vorname, p['vorname']) && f.geburtsdatum === p['geburtsdatum'])) {
      gruende.push({ art: 'NICHT_MOEGLICH', text: 'Diese Person ist bei Ihnen bereits familienversichert oder angemeldet.', feld: 'vorname' });
    } else if (personen.slice(0, i).some(x => gleicherName(x?.['vorname'], p['vorname']) && x?.['geburtsdatum'] === p['geburtsdatum'])) {
      gruende.push({ art: 'NICHT_MOEGLICH', text: 'Diese Person ist im Antrag doppelt erfasst.', feld: 'vorname' });
    }
    if (p['beziehung'] === 'ENKELKIND' && p['elternteilFamilienversichert'] === true
      && !laufende.some(f => f.beziehung === 'KIND' && f.status === 'AKTIV')) {
      gruende.push({ art: 'PRUEFUNG', text: 'Bei Ihnen ist kein Kind familienversichert. Wir prüfen, ob der Elternteil des Enkelkindes familienversichert ist.', feld: 'elternteilFamilienversichert' });
    }
    const gesamt: Ergebnis = { ...e, gruende, einstufung: einstufung(gruende) };
    ergebnis.personen.push({ index: i, vorname: p['vorname'] || '', nachname: p['nachname'] || '', ergebnis: gesamt });
    for (const g of gruende) {
      if (g.art === 'NICHT_MOEGLICH') ergebnis.fehler.push({ feld: `personen[${i}].${feldImFormular(g, p)}`, meldung: `${p['vorname'] || `Person ${i + 1}`}: ${g.text}` });
      else ergebnis.hinweise.push(`${p['vorname'] || `Person ${i + 1}`}: ${g.text}`);
    }
    for (const h of e.hinweise) ergebnis.hinweise.push(`${p['vorname'] || `Person ${i + 1}`}: ${h}`);
  });
  return ergebnis;
}

/** Gespeicherte Angaben zu einer angemeldeten Person (Status beantragt) */
export function mitgliedAus(p: Record<string, any>, e: Ergebnis): Partial<Familienmitglied> {
  return {
    vorname: p['vorname'], nachname: p['nachname'], geburtsdatum: p['geburtsdatum'], geschlecht: p['geschlecht'], beziehung: p['beziehung'],
    einkommenMonat: gesamteinkommen(p, e.beginn), inAusbildung: AUSBILDUNG.includes(p['taetigkeit']), anderweitigVersichert: false,
    beginn: e.beginn, endeVoraussichtlich: e.endeVoraussichtlich, ...(p['ausbildungEnde'] ? { ausbildungEnde: p['ausbildungEnde'] } : {}),
    ...(p['taetigkeit'] ? { taetigkeit: p['taetigkeit'] } : {}),
    // Ohne Altersgrenze nur bei Behinderung, wenn sich die Person nicht selbst unterhalten kann
    behinderung: p['behinderung'] === true && !(p['selbstUnterhalt'] === true || p['selbstUnterhalt'] === 'JA'),
    ...(p['behinderung'] === true && !(p['selbstUnterhalt'] === true || p['selbstUnterhalt'] === 'JA') && p['behinderungSeit'] ? { behinderungSeit: p['behinderungSeit'] } : {}),
    ...(dienstTage(p) > 0 ? { dienstTage: dienstTage(p) } : {}),
    // Voraussetzungen für die spätere Bestandsprüfung (familienangaben.ts#ausFragebogen)
    ...Object.fromEntries(GESPEICHERTE_VORAUSSETZUNGEN.filter(feld => p[feld] !== undefined && p[feld] !== null).map(feld => [feld, structuredClone(p[feld])])),
  } as Partial<Familienmitglied>;
}

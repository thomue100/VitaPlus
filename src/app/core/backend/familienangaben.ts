import { Familienmitglied } from '../models';
import { alterAm, heuteIso } from '../util/datum';
import { Grund } from './familienregeln';

/**
 * Angaben aus Geburtsmeldung, Fragebogen und Mitgliedsantrag als Person im Sinne der Familienregeln – damit alle
 * Formulare zur Familienversicherung nach denselben Regeln und Grenzwerten geprüft werden (wie Familienangaben.java).
 */

/** Geburt melden: Kind ab Geburt, anderer Elternteil aus Versicherung, Ehe und Einkommen */
export function ausGeburt(d: Record<string, any>): Record<string, any> {
  const art = d['anderesElternteilVersicherung'];
  return {
    beziehung: 'KIND', vorname: d['vorname'], nachname: d['nachname'], geburtsdatum: d['geburtsdatum'], wohnsitzDeutschland: true,
    vorversicherung: 'KEINE', beginn: d['geburtsdatum'],
    ...(art && art !== 'KEINE' ? {
      andererElternteil: {
        verheiratetMitMitglied: d['verheiratet'] === true, versicherung: art === 'PKV' ? 'PRIVAT' : 'GESETZLICH',
        einkommenMonat: Number(d['einkommenAnderesElternteil']) || 0, ...(d['versicherungUeber'] ? { wahl: d['versicherungUeber'] } : {}),
      },
    } : {}),
  };
}

/** Feld der Geburtsmeldung zu einem Grund */
export function geburtFeld(g: Grund): string | undefined {
  return g.feld === 'andererElternteil.einkommenMonat' ? 'einkommenAnderesElternteil' : g.feld === 'andererElternteil.wahl' ? 'versicherungUeber' : undefined;
}

/** Angaben, die bei der Anmeldung geprüft und gespeichert wurden und die der Fragebogen nicht erneut abfragt */
export const GESPEICHERTE_VORAUSSETZUNGEN = ['imHaushalt', 'ueberwiegendUnterhalten', 'elternteilFamilienversichert',
  'pflegeLangfristig', 'pflegeBerufsmaessig', 'adoptionEinwilligung', 'adoptionAufnahmedatum', 'dienste', 'andererElternteil'];

/**
 * Gespeicherte Voraussetzungen übernehmen: Haushalt und Unterhalt, Pflege- und Adoptionspflegeverhältnis, Dienstzeiten,
 * anderer Elternteil. Eine gespeicherte Behinderung gilt als festgestellt, innerhalb der Altersgrenzen eingetreten und ohne
 * Fähigkeit, sich selbst zu unterhalten (so wurde sie bei der Anmeldung geprüft).
 */
function gespeicherteVoraussetzungen(person: object): Record<string, any> {
  const f = person as Record<string, any>;
  const p: Record<string, any> = {};
  for (const feld of GESPEICHERTE_VORAUSSETZUNGEN) {
    if (f[feld] !== undefined && f[feld] !== null) p[feld] = structuredClone(f[feld]);
  }
  if (f['behinderung'] === true) {
    Object.assign(p, { behinderung: true, selbstUnterhalt: 'NEIN',
      behinderungSeit: typeof f['behinderungSeit'] === 'string' && f['behinderungSeit'].length >= 10 ? f['behinderungSeit'] : f['geburtsdatum'] });
  }
  return p;
}

/** Fragebogen: gespeicherte Person mit den aktuellen Angaben (Status, Einkommen, Ausland, eigene Versicherung) */
export function ausFragebogen(f: Familienmitglied, d: Record<string, any>): Record<string, any> {
  const status = d['status'];
  const betrag = Number(d['einkommen']) || 0;
  const volljaehrig = alterAm(f.geburtsdatum) >= 18;
  const taetigkeit = status === 'AUSBILDUNG' ? 'AUSBILDUNG' : status === 'BESCHAEFTIGT' || status === 'SELBSTSTAENDIG' ? 'ERWERBSTAETIG'
    : status === 'SCHULE' && !volljaehrig ? 'SCHULE' : 'NICHT_ERWERBSTAETIG';
  const einkommen = status === 'MINIJOB' ? { minijob: betrag } : status === 'SELBSTSTAENDIG' ? { gewinnJahr: betrag * 12 } : { arbeitsentgelt: betrag };
  return {
    // Nach Scheidung bzw. Aufhebung der Lebenspartnerschaft ist die Person kein Ehe- oder Lebenspartner mehr
    beziehung: d['geschieden'] === true && ['EHEPARTNER', 'LEBENSPARTNER'].includes(f.beziehung) ? 'GESCHIEDEN' : f.beziehung,
    vorname: f.vorname, nachname: f.nachname, geburtsdatum: f.geburtsdatum, ...gespeicherteVoraussetzungen(f), wohnsitzDeutschland: !d['wohnsitzAusland'],
    // Beschäftigte und anderweitig Versicherte haben eine eigene Versicherung
    vorversicherung: d['anderweitigVersichert'] || status === 'BESCHAEFTIGT' ? 'GESETZLICH' : 'KEINE',
    beginn: heuteIso(), taetigkeit, ...(d['ausbildungEnde'] ? { ausbildungEnde: d['ausbildungEnde'] } : {}),
    ...(status === 'SELBSTSTAENDIG' ? { selbststaendig: true, wochenstunden: Number(d['wochenstunden']) || 0 } : {}),
    einkommen,
  };
}

/** Mitgliedsantrag: Eintrag der Liste „familie“ mit Beginn der Mitgliedschaft */
export function ausMitgliedsantrag(e: Record<string, any>, beginn: string | undefined): Record<string, any> {
  return {
    beziehung: e['beziehung'], vorname: e['vorname'], nachname: e['nachname'], geburtsdatum: e['geburtsdatum'], wohnsitzDeutschland: true,
    vorversicherung: 'KEINE', beginn: beginn || heuteIso(), imHaushalt: e['imHaushalt'] === true,
    ...(e['beziehung'] === 'PFLEGEKIND' ? { pflegeLangfristig: true } : {}),
    ...(e['taetigkeit'] ? { taetigkeit: e['taetigkeit'] } : {}), ...(e['ausbildungEnde'] ? { ausbildungEnde: e['ausbildungEnde'] } : {}),
    einkommen: { arbeitsentgelt: Number(e['einkommenMonat']) || 0 },
  };
}

/** Feld eines Listeneintrags im Mitgliedsantrag zu einem Grund */
export function mitgliedsantragFeld(g: Grund): string {
  if (g.feld.startsWith('einkommen')) return 'einkommenMonat';
  if (['taetigkeit', 'geburtsdatum', 'beziehung'].includes(g.feld)) return g.feld;
  if (['imHaushalt', 'ueberwiegendUnterhalten'].includes(g.feld)) return 'imHaushalt';
  return 'beziehung';
}

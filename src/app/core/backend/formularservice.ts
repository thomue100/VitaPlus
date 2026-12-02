import { formular } from '../formulare/formular-katalog';
import { berechnungsplan, optionenVon, pruefeFormular, sichtbarkeit } from '../formulare/formular-pruefung';
import { Bedingung, FeldDef, FormularDef, Option } from '../formulare/formular-typen';
import { Benutzer, widerspruchsfaehig } from '../models';
import { addTage, heute, toIso } from '../util/datum';
import { Anfrage, ApiFehler, Route } from './api-kontext';
import { formularVerarbeiten, mitgliedsantragPruefen } from './handler-formulare';
import { formularKontext } from './handler-familie-karten';

/**
 * Formular-Service: liefert für jeden Online-Antrag ein JSON Schema (Datenmodell und Regeln) und ein
 * UI Schema (Schritte, Anordnung, Ein-/Ausblendregeln). Die Darstellung übernimmt JSON Forms im Frontend.
 */

interface Auswahlkontext {
  /** Kontextdaten für Bedingungen ('_kontext.…'): Konto und gespeicherte Angehörige */
  kontext?: Record<string, any>;
  personen: Option[];
  angehoerige: Option[];
  vorgaenge: { id: string; text: string; status: string; typ: string; widerspruchsfaehig: boolean }[];
}

const MUSTER = {
  telefon: '^[+0-9][0-9 ()/-]{5,24}$',
  iban: '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$',
  uhrzeit: '^([01][0-9]|2[0-3]):[0-5][0-9]$',
};

function auswahl(optionen: Option[]) {
  return optionen.length ? { oneOf: optionen.map(o => ({ const: o.wert, title: o.text })) } : {};
}

function optionenFuer(f: FeldDef, k: Auswahlkontext): Option[] {
  switch (f.typ) {
    case 'person': return k.personen;
    case 'kind': return k.angehoerige;
    case 'vorgang': return k.vorgaenge
      .filter(v => (!f.vorgangFilter?.nurWiderspruchsfaehig || v.widerspruchsfaehig) && (!f.vorgangFilter?.status || f.vorgangFilter.status.includes(v.status)) && (!f.vorgangFilter?.typen || f.vorgangFilter.typen.includes(v.typ)))
      .map(v => ({ wert: v.id, text: v.text }));
    default: return optionenVon(f, k.kontext);
  }
}

function feldSchema(f: FeldDef, k: Auswahlkontext): Record<string, any> {
  const basis: Record<string, any> = { title: f.label };
  if (f.hilfe) basis['description'] = f.hilfe;
  switch (f.typ) {
    case 'text':
    case 'textarea':
      return { ...basis, type: 'string', ...(f.minLaenge ? { minLength: f.minLaenge } : {}), ...(f.maxLaenge ? { maxLength: f.maxLaenge } : {}), ...(f.muster ? { pattern: f.muster } : {}) };
    case 'email': return { ...basis, type: 'string', format: 'email', maxLength: 120 };
    case 'telefon': return { ...basis, type: 'string', pattern: MUSTER.telefon };
    case 'iban': return { ...basis, type: 'string', pattern: MUSTER.iban };
    case 'zahl': return { ...basis, type: 'integer', ...(f.min !== undefined ? { minimum: f.min } : {}), ...(f.max !== undefined ? { maximum: f.max } : {}) };
    case 'betrag': return { ...basis, type: 'number', ...(f.min !== undefined ? { minimum: f.min } : {}), ...(f.max !== undefined ? { maximum: f.max } : {}) };
    case 'datum': return { ...basis, type: 'string', format: 'date' };
    case 'uhrzeit': return { ...basis, type: 'string', pattern: MUSTER.uhrzeit };
    case 'checkbox': return { ...basis, type: 'boolean', ...(f.pflicht ? { const: true } : {}) };
    case 'auswahl':
    case 'radio':
    case 'person':
    case 'kind':
    case 'vorgang':
      return { ...basis, type: 'string', ...auswahl(optionenFuer(f, k)) };
    case 'mehrfach':
      return { ...basis, type: 'array', uniqueItems: true, items: { type: 'string', ...auswahl(optionenVon(f)) }, ...(f.pflicht ? { minItems: 1 } : {}) };
    case 'datei':
      return { ...basis, type: 'array', items: { type: 'object' }, ...(f.maxDateien ? { maxItems: f.maxDateien } : {}), ...(f.pflicht ? { minItems: 1 } : {}) };
    case 'liste':
      return {
        ...basis, type: 'array',
        ...(f.minEintraege ? { minItems: f.minEintraege } : {}), ...(f.maxEintraege ? { maxItems: f.maxEintraege } : {}),
        items: { type: 'object', ...ebenenSchema(f.unterfelder || [], k) },
      };
    case 'gruppe':
      return { ...basis, type: 'object', ...gruppenSchema(f.unterfelder || [], k) };
    default:
      return { ...basis, type: 'string' };
  }
}

const LEER = [false, '', null, []];

/** Schema, das einen Wert unter einem Punktpfad verlangt und prüft */
function pfadSchema(pfad: string, wert: Record<string, any>): Record<string, any> {
  return pfad.split('.').reduceRight<Record<string, any>>((innen, teil) => ({ properties: { [teil]: innen }, required: [teil] }), wert);
}

/**
 * Bedingung als JSON Schema: Vergleiche auf Punktpfaden, alle/eine/nicht als allOf/anyOf/not. Gilt für die Ebene,
 * auf der es ausgewertet wird (Formular oder Listeneintrag) – als JSON-Forms-Regel mit scope „#“ und in if/then.
 */
export function bedingungAlsSchema(b: Bedingung): Record<string, any> {
  if ('alle' in b) return { allOf: b.alle.map(bedingungAlsSchema) };
  if ('eine' in b) return { anyOf: b.eine.map(bedingungAlsSchema) };
  if ('nicht' in b) return { not: bedingungAlsSchema(b.nicht) };
  const p = (w: Record<string, any>) => pfadSchema(b.feld, w);
  if (b.gesetzt !== undefined) return b.gesetzt ? p({ not: { enum: LEER } }) : { not: p({ not: { enum: LEER } }) };
  if (b.gleich !== undefined) return p({ const: b.gleich });
  if (b.ungleich !== undefined) return { not: p({ const: b.ungleich }) };
  if (b.in) return p({ enum: b.in });
  if (b.nichtIn) return { not: p({ enum: b.nichtIn }) };
  if (b.groesser !== undefined) return p({ type: 'number', exclusiveMinimum: b.groesser });
  if (b.kleiner !== undefined) return p({ type: 'number', exclusiveMaximum: b.kleiner });
  if (b.mindestens !== undefined) return p({ type: 'number', minimum: b.mindestens });
  if (b.hoechstens !== undefined) return p({ type: 'number', maximum: b.hoechstens });
  return {};
}

/** Ein-/Ausblendregel für das UI Schema (relativ zur Ebene des Elements) */
function regel(b: Bedingung | Bedingung[] | undefined) {
  const bed = sichtbarkeit(b);
  return bed ? { effect: 'SHOW', condition: { scope: '#', schema: bedingungAlsSchema(bed) } } : undefined;
}

const UND = (...teile: (Bedingung | undefined)[]): Bedingung | undefined => {
  const liste = teile.filter((t): t is Bedingung => !!t);
  return liste.length === 0 ? undefined : liste.length === 1 ? liste[0] : { alle: liste };
};

/** Pfad als Schema, das das letzte Glied verlangt (für then) */
function pflichtSchema(pfad: string): Record<string, any> {
  const teile = pfad.split('.');
  return teile.slice(0, -1).reduceRight<Record<string, any>>((innen, teil) => ({ properties: { [teil]: innen }, required: [teil] }), { required: [teile[teile.length - 1]] });
}

/**
 * Schema einer Ebene: Eigenschaften, unbedingte Pflichtfelder und bedingte Pflichtfelder (if/then) – auch für Felder
 * in Gruppen, deren Bedingungen sich auf dieselbe Ebene beziehen.
 */
function ebenenSchema(felder: FeldDef[], k: Auswahlkontext, teile: { felder: FeldDef[]; bedingung?: Bedingung }[] = [{ felder }]): Record<string, any> {
  const properties: Record<string, any> = {};
  const required: string[] = [];
  const allOf: Record<string, any>[] = [];
  const sammeln = (liste: FeldDef[], praefix: string, bedingung: Bedingung | undefined) => {
    for (const f of liste) {
      if (f.typ === 'info' || f.typ === 'anzeige') continue;
      const sicht = UND(bedingung, sichtbarkeit(f.sichtbarWenn));
      if (f.typ === 'gruppe') {
        sammeln(f.unterfelder || [], `${praefix}${f.name}.`, sicht);
        continue;
      }
      const pflichtig = f.pflichtWenn ? UND(sicht, f.pflichtWenn) : f.pflicht ? sicht : null;
      if (pflichtig === null) continue;
      if (pflichtig === undefined && !praefix) required.push(f.name);
      else allOf.push(pflichtig ? { if: bedingungAlsSchema(pflichtig), then: pflichtSchema(praefix + f.name) } : pflichtSchema(praefix + f.name));
    }
  };
  for (const f of felder) if (f.typ !== 'info' && f.typ !== 'anzeige') properties[f.name] = feldSchema(f, k);
  for (const t of teile) sammeln(t.felder, '', t.bedingung);
  return { properties, required, ...(allOf.length ? { allOf } : {}) };
}

/** Gruppe: nur Eigenschaften; Pflichtfelder regelt die umgebende Ebene */
function gruppenSchema(felder: FeldDef[], k: Auswahlkontext): Record<string, any> {
  return { properties: Object.fromEntries(felder.filter(f => f.typ !== 'info' && f.typ !== 'anzeige').map(f => [f.name, feldSchema(f, k)])) };
}

function element(f: FeldDef, pfad: string): Record<string, any> {
  if (f.typ === 'info') return { type: 'Label', text: f.label, ...(regel(f.sichtbarWenn) ? { rule: regel(f.sichtbarWenn) } : {}) };
  if (f.typ === 'anzeige') {
    return { type: 'Label', text: f.label, options: { anzeige: f.quelle, format: f.format || 'zahl', ...(f.hilfe ? { hilfe: f.hilfe } : {}) },
      ...(regel(f.sichtbarWenn) ? { rule: regel(f.sichtbarWenn) } : {}) };
  }
  if (f.typ === 'gruppe') {
    return { type: 'Group', label: f.label, elements: (f.unterfelder || []).map(u => element(u, `${pfad}${f.name}/properties/`)),
      ...(f.hilfe ? { options: { hilfe: f.hilfe } } : {}), ...(regel(f.sichtbarWenn) ? { rule: regel(f.sichtbarWenn) } : {}) };
  }
  return control(f, pfad);
}

function control(f: FeldDef, pfad = '#/properties/'): Record<string, any> {
  const optionen: Record<string, any> = {};
  if (f.breit || ['textarea', 'mehrfach', 'radio', 'checkbox', 'datei', 'liste'].includes(f.typ)) optionen['breit'] = true;
  if (f.platzhalter) optionen['placeholder'] = f.platzhalter;
  if (f.musterText) optionen['musterText'] = f.musterText;
  if (f.typ === 'textarea') optionen['multi'] = true;
  if (f.typ === 'radio') optionen['format'] = 'radio';
  if (f.typ === 'betrag') optionen['format'] = 'betrag';
  if (f.typ === 'iban') optionen['format'] = 'iban';
  if (f.typ === 'telefon') optionen['format'] = 'telefon';
  if (f.typ === 'uhrzeit') optionen['format'] = 'uhrzeit';
  if (f.typ === 'datei') optionen['format'] = 'dateien';
  if (f.typ === 'person' || f.typ === 'kind' || f.typ === 'vorgang') optionen['leerText'] = f.typ === 'vorgang' ? 'Es gibt derzeit keinen passenden Vorgang.' : 'Es ist keine passende Person mitversichert.';
  if (f.pflichtWenn) optionen['pflichtWenn'] = bedingungAlsSchema(f.pflichtWenn);
  else if (f.pflicht) optionen['pflicht'] = true;
  if (f.typ === 'datum') {
    if (f.nichtZukunft) optionen['max'] = toIso(heute());
    if (f.nichtVergangenheit) optionen['min'] = toIso(heute());
    if (f.maxTageZurueck !== undefined) optionen['min'] = toIso(addTage(heute(), -f.maxTageZurueck));
    if (f.maxTageVoraus !== undefined) optionen['max'] = toIso(addTage(heute(), f.maxTageVoraus));
  }
  if (f.typ === 'liste') {
    optionen['eintrag'] = f.eintragBezeichnung || 'Eintrag';
    optionen['detail'] = { type: 'VerticalLayout', elements: (f.unterfelder || []).map(u => element(u, '#/properties/')) };
  }
  const c: Record<string, any> = { type: 'Control', scope: `${pfad}${f.name}`, label: f.label };
  if (Object.keys(optionen).length) c['options'] = optionen;
  const r = regel(f.sichtbarWenn);
  if (r) c['rule'] = r;
  return c;
}

export function formularBeschreibung(def: FormularDef, k: Auswahlkontext) {
  const felder = def.schritte.flatMap(s => s.felder);
  const ebene = ebenenSchema(felder, k, def.schritte.map(s => ({ felder: s.felder, bedingung: s.sichtbarWenn })));
  const schema: Record<string, any> = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $id: `https://api.vitaplus.de/formulare/${def.code}.schema.json`,
    title: def.titel,
    type: 'object',
    ...ebene,
  };
  const uischema = {
    type: 'Categorization',
    elements: def.schritte.map((s, i) => ({
      type: 'Category', label: s.titel,
      ...(s.beschreibung ? { options: { beschreibung: s.beschreibung, schritt: i } } : { options: { schritt: i } }),
      ...(regel(s.sichtbarWenn) ? { rule: regel(s.sichtbarWenn) } : {}),
      elements: s.felder.map(f => element(f, '#/properties/')),
    })),
  };
  return {
    code: def.code, titel: def.titel, kurz: def.kurz, hinweis: def.hinweis, zustaendig: def.zustaendig, bearbeitungTage: def.bearbeitungTage,
    entwurfErlaubt: def.entwurfErlaubt, einwilligung: def.einwilligung, oeffentlich: !!def.oeffentlich,
    schritte: def.schritte.map(s => ({ titel: s.titel, felder: s.felder.filter(f => f.typ !== 'info' && f.typ !== 'anzeige').map(f => f.name) })),
    schema, uischema, berechnungen: berechnungsplan(def), kontext: k.kontext ?? {},
  };
}

export function kontextFuer(a: Anfrage, b?: Benutzer): Auswahlkontext {
  if (!b) return { personen: [], angehoerige: [], vorgaenge: [], kontext: {} };
  const familie = a.store.familie.filter(f => f.hauptversicherterId === b.id && f.status === 'AKTIV');
  const angehoerige = familie.map(f => ({ wert: f.id, text: `${f.vorname} ${f.nachname}` }));
  return {
    kontext: formularKontext(a, b),
    personen: [{ wert: 'SELBST', text: `${b.vorname} ${b.nachname} (ich)` }, ...angehoerige],
    angehoerige,
    vorgaenge: a.store.vorgaenge.filter(v => v.benutzerId === b.id && v.status !== 'ENTWURF')
      .sort((x, y) => y.erstelltAm.localeCompare(x.erstelltAm))
      .map(v => ({ id: v.id, text: `${v.vorgangsnummer} – ${v.titel}`, status: v.status, typ: v.typ, widerspruchsfaehig: widerspruchsfaehig(v) })),
  };
}

function definitionLaden(a: Anfrage, oeffentlich: boolean): FormularDef {
  const def = formular(a.params['code']);
  if (!def || (oeffentlich ? !def.oeffentlich : (def.oeffentlich && def.code !== 'TODESFALL'))) throw new ApiFehler(404, 'Dieses Formular ist nicht verfügbar.');
  if (!oeffentlich && def.nurFuer && !def.nurFuer.includes(a.benutzer!.beschaeftigung)) throw new ApiFehler(403, 'Dieser Antrag steht für Ihre Versicherungsart nicht zur Verfügung.');
  return def;
}

/** Angaben aus dem Versichertenkonto, mit denen Formulare vorbelegt bzw. Anträge gekennzeichnet werden */
function antragsteller(b: Benutzer, def: FormularDef) {
  const felder = def.schritte.flatMap(s => s.felder.map(f => f.name));
  const quelle: Record<string, string | undefined> = {
    telefon: b.mobil || b.telefon, email: b.email, iban: b.bank?.iban, kontoinhaber: b.bank?.kontoinhaber,
    strasse: `${b.adresse.strasse} ${b.adresse.hausnummer}`.trim(), plz: b.adresse.plz, ort: b.adresse.ort,
  };
  const vorbelegung = Object.fromEntries(Object.entries(quelle).filter(([k, w]) => w && felder.includes(k)));
  return {
    vorbelegung,
    antragsteller: {
      name: `${b.titel ? b.titel + ' ' : ''}${b.vorname} ${b.nachname}`, versichertennummer: b.versichertennummer,
      anschrift: `${b.adresse.strasse} ${b.adresse.hausnummer}, ${b.adresse.plz} ${b.adresse.ort}`, geburtsdatum: b.geburtsdatum,
    },
  };
}

function definition(a: Anfrage) {
  const def = definitionLaden(a, false);
  return { ...formularBeschreibung(def, kontextFuer(a, a.benutzer)), ...antragsteller(a.benutzer!, def) };
}

function oeffentlicheDefinition(a: Anfrage) {
  return formularBeschreibung(definitionLaden(a, true), kontextFuer(a));
}

/**
 * Vorabprüfung eines Schritts: formale Prüfung aller Felder bis einschließlich des Schritts.
 * Beim letzten Schritt zusätzlich ein Probelauf der fachlichen Prüfung, damit Fehler vor dem Absenden auffallen.
 */
function schrittPruefen(a: Anfrage, oeffentlich: boolean) {
  const def = definitionLaden(a, oeffentlich);
  const daten: Record<string, any> = a.body?.daten || {};
  const schritt = Math.min(Number(a.body?.schritt ?? def.schritte.length - 1), def.schritte.length - 1);
  const kontext = a.benutzer ? formularKontext(a, a.benutzer) : undefined;
  const fehler = def.schritte.slice(0, schritt + 1).flatMap((_, i) => pruefeFormular(def, daten, i, kontext));
  if (fehler.length) return { gueltig: false, fehler, hinweise: [] };
  if (schritt < def.schritte.length - 1) {
    // Fachliche Regeln, die sich nur auf bereits erfasste Angaben beziehen, schon jetzt melden
    const bisher = def.schritte.slice(0, schritt + 1).flatMap(s => s.felder.map(f => f.name));
    if (oeffentlich && def.code === 'MITGLIEDSANTRAG') {
      try {
        mitgliedsantragPruefen({ ...a, trocken: true }, daten);
      } catch (e) {
        if (e instanceof ApiFehler && e.feld && bisher.includes(e.feld)) return { gueltig: false, fehler: [{ feld: e.feld, meldung: e.meldung }], hinweise: [] };
      }
    }
    return { gueltig: true, fehler: [], hinweise: [] };
  }
  const dateiFelder = def.schritte.flatMap(s => s.felder).filter(f => f.typ === 'datei').map(f => f.name);
  const anhaenge = dateiFelder.flatMap(n => (daten[n] || []).map((x: any) => ({ ...x, feld: n })));
  const ohneDateien = Object.fromEntries(Object.entries(daten).filter(([n]) => !dateiFelder.includes(n)));
  try {
    const probe: Anfrage = { ...a, trocken: true, store: structuredClone(a.store) };
    if (oeffentlich) {
      const hinweise = def.code === 'MITGLIEDSANTRAG' ? mitgliedsantragPruefen(probe, ohneDateien) : [];
      return { gueltig: true, fehler: [], hinweise };
    }
    probe.benutzer = probe.store.benutzer.find(x => x.id === a.benutzer!.id);
    const e = formularVerarbeiten(probe, probe.benutzer!, def.code, ohneDateien, anhaenge, false);
    return { gueltig: true, fehler: [], hinweise: e.hinweise || [], betrag: e.betrag };
  } catch (e) {
    if (e instanceof ApiFehler && e.status < 500) {
      const details: { feld: string; meldung: string }[] = e.details || [{ feld: e.feld || '', meldung: e.meldung }];
      return { gueltig: false, fehler: details, hinweise: [] };
    }
    throw e;
  }
}

export const FORMULARSERVICE_ROUTEN: Route[] = [
  { methode: 'GET', muster: '/api/formulare/:code/definition', handler: definition, rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/formulare/:code/pruefung', handler: a => schrittPruefen(a, false), rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/oeffentlich/formulare/:code/definition', handler: oeffentlicheDefinition, oeffentlich: true },
  { methode: 'POST', muster: '/api/oeffentlich/formulare/:code/pruefung', handler: a => schrittPruefen(a, true), oeffentlich: true },
];

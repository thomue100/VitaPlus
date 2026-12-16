import type Ajv from 'ajv';
import type { ErrorObject } from 'ajv';

/**
 * Prüfung von JSON Schemas ohne Codeerzeugung. AJV übersetzt jedes Schema zur Laufzeit per `new Function` in
 * JavaScript; das verbietet die Content-Security-Policy der Anwendung (script-src ohne 'unsafe-eval'). Dieser Prüfer
 * interpretiert das Schema direkt und liefert Fehler in derselben Form und Reihenfolge wie AJV (allErrors, verbose),
 * damit JSON Forms, die deutschen Fehlertexte und die Feldzuordnung unverändert bleiben.
 *
 * Unterstützt sind die Schlüsselwörter, die die Formularbeschreibungen des Backends erzeugen: type, properties,
 * required, items, const, enum, not, anyOf, oneOf, allOf, if/then/else, minimum, maximum, exclusiveMinimum,
 * exclusiveMaximum, multipleOf, minLength, maxLength, pattern, format (date, time, date-time, email), minItems,
 * maxItems, uniqueItems. Unbekannte Schlüsselwörter und Formate gelten wie bei AJV mit strict: false als erfüllt.
 */
type Schema = Record<string, any> | boolean;
type Fehler = ErrorObject;

interface Kontext { pfad: string; schemaPfad: string; fehler: Fehler[] }

/** Typgebundene Gruppen in der Reihenfolge von AJV; innerhalb der Gruppe in der Reihenfolge der Vokabulare */
const GRUPPEN: { typ: string; passt: (d: unknown) => boolean; woerter: string[] }[] = [
  { typ: 'number', passt: d => typeof d === 'number', woerter: ['maximum', 'minimum', 'exclusiveMaximum', 'exclusiveMinimum', 'multipleOf', 'format'] },
  { typ: 'string', passt: d => typeof d === 'string', woerter: ['maxLength', 'minLength', 'pattern', 'format'] },
  { typ: 'array', passt: d => Array.isArray(d), woerter: ['maxItems', 'minItems', 'items', 'uniqueItems'] },
  { typ: 'object', passt: d => istObjekt(d), woerter: ['required', 'properties'] },
];
/** Schlüsselwörter ohne Typbindung – AJV prüft sie vor den typgebundenen Gruppen */
const OHNE_TYP = ['const', 'enum', 'not', 'anyOf', 'oneOf', 'allOf', 'if'];

const VERGLEICH: Record<string, [string, (a: number, b: number) => boolean]> = {
  maximum: ['<=', (a, b) => a <= b], minimum: ['>=', (a, b) => a >= b],
  exclusiveMaximum: ['<', (a, b) => a < b], exclusiveMinimum: ['>', (a, b) => a > b],
};

// Formate wie ajv-formats (Modus „full“)
const DATUM = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
const TAGE = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ZEIT = /^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$/i;
const EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
const schaltjahr = (j: number) => j % 4 === 0 && (j % 100 !== 0 || j % 400 === 0);
function istDatum(s: string): boolean {
  const m = DATUM.exec(s);
  if (!m) return false;
  const j = +m[1], mo = +m[2], t = +m[3];
  return mo >= 1 && mo <= 12 && t >= 1 && t <= (mo === 2 && schaltjahr(j) ? 29 : TAGE[mo]);
}
function istZeit(s: string): boolean {
  const m = ZEIT.exec(s);
  if (!m) return false;
  const h = +m[1], mi = +m[2], se = +m[3];
  return (h <= 23 && mi <= 59 && se < 60) || (h === 23 && mi === 59 && se < 61);
}
const FORMATE: Record<string, (s: string) => boolean> = {
  date: istDatum,
  time: istZeit,
  'date-time': s => { const t = s.split(/t|\s/i); return t.length === 2 && istDatum(t[0]) && istZeit(t[1]); },
  email: s => EMAIL.test(s),
};

const musterCache = new Map<string, RegExp>();
function muster(p: string): RegExp {
  let r = musterCache.get(p);
  if (!r) musterCache.set(p, r = new RegExp(p, 'u'));
  return r;
}

function istObjekt(d: unknown): d is Record<string, unknown> {
  return d !== null && typeof d === 'object' && !Array.isArray(d);
}

function typPasst(typ: string, d: unknown): boolean {
  switch (typ) {
    case 'string': return typeof d === 'string';
    case 'number': return typeof d === 'number';
    case 'integer': return typeof d === 'number' && !(d % 1) && !isNaN(d);
    case 'boolean': return typeof d === 'boolean';
    case 'null': return d === null;
    case 'array': return Array.isArray(d);
    case 'object': return istObjekt(d);
    default: return true;
  }
}

function gleich(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => gleich(x, (b as unknown[])[i]));
  const ka = Object.keys(a as object), kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every(k => Object.prototype.hasOwnProperty.call(b, k) && gleich((a as any)[k], (b as any)[k]));
}

/** Zeichen wie AJV zählen (Unicode-Codepunkte, nicht UTF-16-Einheiten) */
const laenge = (s: string) => [...s].length;

const zeiger = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');

function melden(k: Kontext, schema: Record<string, any>, wort: string, daten: unknown, params: Record<string, any>, text: string, pfad = k.pfad) {
  k.fehler.push({ instancePath: pfad, schemaPath: `${k.schemaPfad}/${wort}`, keyword: wort, params, message: text, schema: schema[wort], parentSchema: schema, data: daten } as Fehler);
}

/** Prüft ohne Fehler zu sammeln (für not, if und die Zweige von anyOf/oneOf) */
function gueltig(schema: Schema, daten: unknown, pfad: string, schemaPfad: string): Fehler[] {
  const k: Kontext = { pfad, schemaPfad, fehler: [] };
  pruefen(schema, daten, k);
  return k.fehler;
}

function pruefen(schema: Schema, daten: unknown, k: Kontext): void {
  if (schema === true) return;
  if (schema === false) { k.fehler.push({ instancePath: k.pfad, schemaPath: k.schemaPfad, keyword: 'false schema', params: {}, message: 'boolean schema is false', schema: false, parentSchema: undefined, data: daten } as Fehler); return; }
  if (!istObjekt(schema)) return;
  const s = schema as Record<string, any>;

  // Typprüfung: wie AJV vorab, außer bei genau einem Typ mit eigener Regelgruppe – dann im „sonst“-Zweig dieser Gruppe
  const typen: string[] = s['type'] === undefined ? [] : ([] as string[]).concat(s['type']);
  const gruppeFuerTyp = typen.length === 1 ? GRUPPEN.find(g => g.typ === typen[0] && g.woerter.some(w => w in s)) : undefined;
  const typFehler = () => melden(k, s, 'type', daten, { type: typen.join(',') }, `must be ${typen.join(',')}`);
  if (typen.length && !gruppeFuerTyp && !typen.some(t => typPasst(t, daten))) typFehler();

  for (const wort of OHNE_TYP) if (wort in s) ohneTyp(wort, s, daten, k);

  for (const g of GRUPPEN) {
    if (!g.woerter.some(w => w in s)) continue;
    if (g.passt(daten)) { for (const wort of g.woerter) if (wort in s) mitTyp(wort, s, daten, k); }
    else if (gruppeFuerTyp === g) typFehler();
  }
}

function ohneTyp(wort: string, s: Record<string, any>, daten: unknown, k: Kontext): void {
  switch (wort) {
    case 'const':
      if (!gleich(daten, s['const'])) melden(k, s, 'const', daten, { allowedValue: s['const'] }, 'must be equal to constant');
      return;
    case 'enum':
      if (!(s['enum'] as unknown[]).some(e => gleich(daten, e))) melden(k, s, 'enum', daten, { allowedValues: s['enum'] }, 'must be equal to one of the allowed values');
      return;
    case 'not':
      if (gueltig(s['not'], daten, k.pfad, `${k.schemaPfad}/not`).length === 0) melden(k, s, 'not', daten, {}, 'must NOT be valid');
      return;
    case 'anyOf': {
      const zweige = (s['anyOf'] as Schema[]).map((z, i) => gueltig(z, daten, k.pfad, `${k.schemaPfad}/anyOf/${i}`));
      if (!zweige.some(f => f.length === 0)) { zweige.forEach(f => k.fehler.push(...f)); melden(k, s, 'anyOf', daten, {}, 'must match a schema in anyOf'); }
      return;
    }
    case 'oneOf': {
      const zweige = (s['oneOf'] as Schema[]).map((z, i) => gueltig(z, daten, k.pfad, `${k.schemaPfad}/oneOf/${i}`));
      const treffer = zweige.map((f, i) => f.length === 0 ? i : -1).filter(i => i >= 0);
      if (treffer.length !== 1) {
        zweige.forEach(f => k.fehler.push(...f));
        melden(k, s, 'oneOf', daten, { passingSchemas: treffer.length > 1 ? treffer.slice(0, 2) : null }, 'must match exactly one schema in oneOf');
      }
      return;
    }
    case 'allOf':
      (s['allOf'] as Schema[]).forEach((z, i) => pruefen(z, daten, { ...k, schemaPfad: `${k.schemaPfad}/allOf/${i}` }));
      return;
    case 'if': {
      const zweig = gueltig(s['if'], daten, k.pfad, `${k.schemaPfad}/if`).length === 0 ? 'then' : 'else';
      if (!(zweig in s)) return;
      const f = gueltig(s[zweig], daten, k.pfad, `${k.schemaPfad}/${zweig}`);
      if (f.length) { k.fehler.push(...f); melden(k, s, 'if', daten, { failingKeyword: zweig }, `must match "${zweig}" schema`); }
      return;
    }
  }
}

function mitTyp(wort: string, s: Record<string, any>, daten: any, k: Kontext): void {
  const grenze = s[wort];
  switch (wort) {
    case 'maximum': case 'minimum': case 'exclusiveMaximum': case 'exclusiveMinimum': {
      const [zeichen, ok] = VERGLEICH[wort];
      if (typeof grenze === 'number' && !ok(daten, grenze)) melden(k, s, wort, daten, { comparison: zeichen, limit: grenze }, `must be ${zeichen} ${grenze}`);
      return;
    }
    case 'multipleOf':
      if (typeof grenze === 'number' && Math.abs(Math.round(daten / grenze) - daten / grenze) > 1e-9) melden(k, s, wort, daten, { multipleOf: grenze }, `must be multiple of ${grenze}`);
      return;
    case 'maxLength': if (laenge(daten) > grenze) melden(k, s, wort, daten, { limit: grenze }, `must NOT have more than ${grenze} characters`); return;
    case 'minLength': if (laenge(daten) < grenze) melden(k, s, wort, daten, { limit: grenze }, `must NOT have fewer than ${grenze} characters`); return;
    case 'pattern': if (!muster(grenze).test(daten)) melden(k, s, wort, daten, { pattern: grenze }, `must match pattern "${grenze}"`); return;
    case 'format': {
      const pruefer = FORMATE[grenze];
      if (typeof daten === 'string' && pruefer && !pruefer(daten)) melden(k, s, wort, daten, { format: grenze }, `must match format "${grenze}"`);
      return;
    }
    case 'maxItems': if (daten.length > grenze) melden(k, s, wort, daten, { limit: grenze }, `must NOT have more than ${grenze} items`); return;
    case 'minItems': if (daten.length < grenze) melden(k, s, wort, daten, { limit: grenze }, `must NOT have fewer than ${grenze} items`); return;
    case 'uniqueItems':
      if (grenze !== true || daten.length < 2) return;
      {
        const doppelt = (i: number, j: number) => melden(k, s, wort, daten, { i, j }, `must NOT have duplicate items (items ## ${j} and ${i} are identical)`);
        // Wie AJV: bei skalaren Elementtypen über eine Tabelle von hinten (Elemente anderen Typs übergangen), sonst paarweise
        const elemente = s['items'] as Record<string, any> | undefined;
        const typen: string[] = istObjekt(elemente) && elemente['type'] !== undefined ? ([] as string[]).concat(elemente['type'] as string | string[]) : [];
        if (typen.length && !typen.some(t => t === 'object' || t === 'array')) {
          const gesehen = new Map<unknown, number>();
          for (let i = daten.length - 1; i >= 0; i--) {
            let e = daten[i];
            if (!typen.some(t => typPasst(t, e))) continue;
            if (typen.length > 1 && typeof e === 'string') e += '_';
            const schluessel = typeof e === 'string' ? '"' + e : String(e);
            if (gesehen.has(schluessel)) { doppelt(i, gesehen.get(schluessel)!); return; }
            gesehen.set(schluessel, i);
          }
        } else {
          for (let i = daten.length - 1; i > 0; i--) for (let j = i - 1; j >= 0; j--) if (gleich(daten[i], daten[j])) { doppelt(i, j); return; }
        }
      }
      return;
    case 'items':
      if (Array.isArray(grenze)) grenze.forEach((z, i) => { if (i < daten.length) pruefen(z, daten[i], { ...k, pfad: `${k.pfad}/${i}`, schemaPfad: `${k.schemaPfad}/items/${i}` }); });
      else daten.forEach((e: unknown, i: number) => pruefen(grenze, e, { ...k, pfad: `${k.pfad}/${i}`, schemaPfad: `${k.schemaPfad}/items` }));
      return;
    case 'required':
      for (const name of grenze as string[]) if (daten[name] === undefined) melden(k, s, wort, daten, { missingProperty: name }, `must have required property '${name}'`);
      return;
    case 'properties':
      for (const [name, teil] of Object.entries(grenze as Record<string, Schema>)) {
        if (daten[name] !== undefined) pruefen(teil, daten[name], { ...k, pfad: `${k.pfad}/${zeiger(name)}`, schemaPfad: `${k.schemaPfad}/properties/${zeiger(name)}` });
      }
      return;
  }
}

type Pruefung = ((daten: unknown) => boolean) & { errors: Fehler[] | null; schema: Schema };

/** Ersatz für die AJV-Instanz in JSON Forms: nur compile und validate werden dort verwendet. */
export class SchemaPruefer {
  errors: Fehler[] | null = null;

  compile(schema: Schema): Pruefung {
    const f = ((daten: unknown) => {
      const fehler = gueltig(schema, daten, '', '#');
      f.errors = fehler.length ? fehler : null;
      return fehler.length === 0;
    }) as Pruefung;
    f.errors = null;
    f.schema = schema;
    return f;
  }

  validate(schema: Schema, daten: unknown): boolean {
    const fehler = gueltig(schema, daten, '', '#');
    this.errors = fehler.length ? fehler : null;
    return fehler.length === 0;
  }
}

/** Prüfer in der Form, die JSON Forms als „ajv“ erwartet */
export function schemaPruefer(): Ajv {
  return new SchemaPruefer() as unknown as Ajv;
}

import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, OnInit, output, signal, TemplateRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { JsonForms } from '@jsonforms/angular';
import { Actions, ControlElement, isVisible, JsonSchema, Middleware, UISchemaElement } from '@jsonforms/core';
import { ohneBerechnung, planAnwenden } from '../core/formulare/formular-pruefung';
import type { ErrorObject } from 'ajv';
import { Anhang } from '../core/models';
import { fehlertext as serverFehlertext } from '../core/services/auth.interceptor';
import { Eingangsbestaetigung, FormularApi, FormularDefinition, Pruefergebnis } from '../core/services/formular-api.service';
import { UiService } from '../core/services/ui.service';
import { SitzungService } from '../core/services/sitzung.service';
import { DEUTSCH } from './json-forms/fehlertexte';
import { VP_RENDERER } from './json-forms/vp-renderer';
import { pdfHerunterladen } from './pdf';
import { SymbolComponent } from './symbol.component';
import { formatDatumZeit } from '../core/util/datum';
import { apiFehler, FeldFehler } from '../core/api-typen';
import { schemaPruefer } from './json-forms/schema-pruefung';

interface Zeile { label: string; wert: string }

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Datenpfad aus einem Scope („#/properties/einkommen/properties/minijob“ → [einkommen, minijob]) */
function scopeTeile(scope: string): string[] {
  return scope.replace(/^#\//, '').split('/').filter((t, i) => i % 2 === 1);
}

function setzen(ziel: Record<string, any>, teile: string[], wert: any) {
  let o = ziel;
  for (const t of teile.slice(0, -1)) o = o[t] ??= {};
  o[teile[teile.length - 1]] = wert;
}

/** Feldname, auf den sich ein Prüffehler bezieht (oberste Ebene). */
function feldVon(e: ErrorObject): string {
  const teile = e.instancePath.split('/').filter(Boolean);
  if (teile.length) return teile[0];
  return e.keyword === 'required' ? String((e.params as any).missingProperty) : '';
}

/** Übertragungsweg für Formulare außerhalb der Antragsstrecke */
export interface FormularKanal {
  pruefen(daten: Record<string, any>, schritt: number): Promise<Pruefergebnis>;
  einreichen(daten: Record<string, any>, anhaenge: Anhang[]): Promise<Eingangsbestaetigung>;
  zwischenspeichern(daten: Record<string, any>): Promise<void>;
}

/**
 * Schritt-Assistent für Online-Anträge. Die Felder beschreibt der Formular-Service als JSON Schema / UI Schema,
 * die Darstellung übernimmt JSON Forms mit dem VitaPlus-Renderer-Set. Jeder Schritt wird vor dem Weitergehen
 * formal (Schema) und fachlich (Vorabprüfung im Backend) geprüft. Der aktuelle Schritt steht in der URL,
 * damit Vor und Zurück im Browser funktionieren.
 */
@Component({
  selector: 'vp-formular',
  imports: [FormsModule, RouterLink, JsonForms, SymbolComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './formular-renderer.component.html',
})
export class FormularRendererComponent implements OnInit {
  private formularApi = inject(FormularApi);
  private ui = inject(UiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private sitzung = inject(SitzungService);

  readonly definition = input.required<FormularDefinition>();
  readonly startdaten = input<Record<string, any>>({});
  readonly startAnhaenge = input<Anhang[]>([]);
  readonly entwurfId = input<string | undefined>();
  readonly oeffentlich = input(false);
  /** Weitere Angaben, die beim öffentlichen Einreichen mitgeschickt werden */
  readonly zusatz = input<Record<string, unknown>>({});
  /** Eigene Darstellung oberhalb der Zusammenfassung (z. B. Vorprüfung); erhält die sichtbaren Angaben mit berechneten Werten */
  readonly pruefvorlage = input<TemplateRef<any> | undefined>(undefined);
  readonly fertig = output<Eingangsbestaetigung>();
  /** Eigener Übertragungsweg (z. B. Fragebogen mit Brief-PIN): Prüfen, Absenden und Zwischenspeichern beim Server statt im Browser */
  readonly kanal = input<FormularKanal | undefined>(undefined);
  /** Zeitpunkt der letzten Zwischenspeicherung über den Kanal */
  readonly gespeichertUm = signal<string | null>(null);

  readonly Math = Math;
  readonly renderer = VP_RENDERER;
  readonly i18n = DEUTSCH;
  /** Schema-Prüfung ohne Codeerzeugung (Content-Security-Policy ohne 'unsafe-eval') */
  readonly ajv = schemaPruefer();

  /** Rechnet Kontext und berechnete Werte nach jeder Änderung in die Formulardaten (für Regeln und Prüfung). */
  readonly middleware: Middleware = (state, action, reducer) => {
    const s = reducer(state, action);
    const def = this.definition();
    if (!def.berechnungen && !def.kontext) return s;
    const neu = this.mitBerechnung(s.data ?? {});
    return JSON.stringify(neu) === JSON.stringify(s.data) ? s : reducer(s, Actions.update('', () => neu));
  };

  private mitBerechnung(daten: Record<string, any>): Record<string, any> {
    const def = this.definition();
    return planAnwenden(def.berechnungen ?? { wurzel: [], listen: [] }, daten, def.kontext);
  }

  /** aktueller Schritt; Index = Anzahl der Schritte bedeutet „Prüfen & Absenden“ */
  readonly schritt = signal(0);
  readonly freigegeben = signal(0);
  readonly schrittDaten = signal<Record<string, any>>({});
  readonly fehlerZeigen = signal(false);
  readonly zusatzFehler = signal<ErrorObject[]>([]);
  readonly prueft = signal(false);
  readonly sendet = signal(false);
  readonly serverFehler = signal<string | null>(null);
  readonly hinweise = signal<string[]>([]);
  readonly voraussichtlich = signal<number | undefined>(undefined);
  readonly ergebnis = signal<Eingangsbestaetigung | null>(null);
  readonly versucht = signal(false);
  einwilligung = false;
  richtigkeit = false;

  private werte: Record<string, any> = {};
  /** aktuelle Angaben als Signal (für Schritte mit Bedingungen) */
  private readonly werteStand = signal<Record<string, any>>({});
  private schemaFehler: ErrorObject[] = [];
  private geaendert = false;
  private fehlerNachWechsel = false;
  private speicherTimer?: ReturnType<typeof setTimeout>;
  readonly lokalerEntwurf = signal<{ werte: Record<string, any>; schritt: number; freigegeben: number; zeit: string } | null>(null);

  /** Schlüssel für die automatische Zwischenspeicherung im Browser */
  private get entwurfSchluessel() {
    return `vp_entwurf_${this.definition().code}_${this.sitzung.benutzer()?.id || 'gast'}`;
  }

  private entwurfPruefen() {
    if (this.entwurfId() || this.kanal()) return;
    try {
      const e = JSON.parse(localStorage.getItem(this.entwurfSchluessel) || 'null');
      if (e && Date.now() - new Date(e.zeit).getTime() < 7 * 86400000 && Object.keys(e.werte || {}).length) this.lokalerEntwurf.set(e);
      else if (e) localStorage.removeItem(this.entwurfSchluessel);
    } catch { /* beschädigter Eintrag */ }
  }

  fortsetzen() {
    const e = this.lokalerEntwurf();
    if (!e) return;
    this.werte = this.mitBerechnung({ ...this.werte, ...e.werte });
    this.werteStand.set(this.werte);
    this.schrittDaten.set(this.werte);
    this.lokalerEntwurf.set(null);
    this.freigegeben.set(e.freigegeben);
    this.geaendert = true;
    this.navigieren(Math.min(e.schritt, this.anzahl() - 1));
    this.ui.info('Ihre Angaben wurden wiederhergestellt.');
  }

  neuBeginnen() {
    localStorage.removeItem(this.entwurfSchluessel);
    this.lokalerEntwurf.set(null);
  }

  private zwischenspeichern() {
    if (this.entwurfId() || this.ergebnis()) return;
    clearTimeout(this.speicherTimer);
    const kanal = this.kanal();
    if (kanal) {
      this.speicherTimer = setTimeout(async () => {
        try {
          await kanal.zwischenspeichern(this.werte);
          this.gespeichertUm.set(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
        } catch { /* nächster Versuch bei der nächsten Änderung */ }
      }, 1500);
      return;
    }
    this.speicherTimer = setTimeout(() => {
      try {
        localStorage.setItem(this.entwurfSchluessel, JSON.stringify({ werte: this.werte, schritt: Math.min(this.schritt(), this.anzahl() - 1), freigegeben: this.freigegeben(), zeit: new Date().toISOString() }));
      } catch { /* Speicher voll */ }
    }, 400);
  }

  readonly anzahl = computed(() => this.definition().schritte.length);
  /** Schritte, die bei den aktuellen Angaben gelten */
  readonly sichtbareSchritte = computed(() => {
    const voll = this.mitBerechnung(this.werteStand());
    return this.definition().uischema.elements.map((k, i) => ({ k, i })).filter(({ k }) => !k.rule || isVisible(k, voll, '', this.ajv, undefined)).map(({ i }) => i);
  });
  private naechster(i: number): number {
    return this.sichtbareSchritte().find(x => x > i) ?? this.anzahl();
  }
  private vorheriger(i: number): number {
    return [...this.sichtbareSchritte()].reverse().find(x => x < i) ?? 0;
  }
  readonly istLetzter = computed(() => this.naechster(this.schritt()) >= this.anzahl());
  readonly position = computed(() => this.zusammenfassung() ? this.sichtbareSchritte().length + 1 : this.sichtbareSchritte().indexOf(this.schritt()) + 1);
  readonly zusammenfassung = computed(() => this.schritt() >= this.anzahl());
  readonly kategorie = computed(() => this.definition().uischema.elements[Math.min(this.schritt(), this.anzahl() - 1)]);
  readonly schrittUi = computed<UISchemaElement>(() => ({ type: 'VerticalLayout', elements: this.kategorie().elements } as UISchemaElement));
  readonly konfig = computed(() => ({ hideRequiredAsterisk: true, alleFehlerZeigen: this.fehlerZeigen() }));
  readonly fortschritt = computed(() => Math.round(((this.position() - 1) / Math.max(1, this.sichtbareSchritte().length)) * 100));

  ngOnInit() {
    this.werte = { ...(this.definition().vorbelegung || {}), ...structuredClone(this.startdaten() || {}) };
    this.entwurfPruefen();
    // Anhänge eines Entwurfs ihrem Dateifeld zuordnen (ohne Zuordnung: erstes Dateifeld)
    const dateiFelder = this.dateiFelder();
    for (const feld of dateiFelder) {
      const passend = this.startAnhaenge().filter(x => (x.feld ?? dateiFelder[0]) === feld);
      if (passend.length && !this.werte[feld]) this.werte[feld] = passend;
    }
    // Gruppen (verschachtelte Angaben) als Objekt anlegen
    for (const [name, p] of Object.entries(this.definition().schema.properties)) if (p?.type === 'object' && !this.werte[name]) this.werte[name] = {};
    this.werte = this.mitBerechnung(this.werte);
    this.werteStand.set(this.werte);
    this.schrittDaten.set(this.werte);
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(q => {
      const roh = q.get('schritt');
      let ziel = Math.min(roh === 'pruefen' ? this.anzahl() : Math.max(1, Number(roh) || 1) - 1, this.freigegeben());
      if (ziel < this.anzahl() && !this.sichtbareSchritte().includes(ziel)) ziel = this.naechster(ziel);
      this.wechseln(ziel);
    });
  }

  ungespeichert(): boolean {
    return this.geaendert && !this.ergebnis();
  }

  datenGeaendert(d: Record<string, any>) {
    if (d === this.werte) return;
    this.geaendert = true;
    this.werte = d;
    this.werteStand.set(d);
    if (this.lokalerEntwurf()) this.lokalerEntwurf.set(null);
    this.zwischenspeichern();
    if (this.zusatzFehler().length) this.zusatzFehler.set([]);
  }

  schemaFehlerGemeldet(fehler: ErrorObject[] | undefined) {
    this.schemaFehler = fehler || [];
  }

  private wechseln(i: number) {
    if (i === this.schritt() && this.schrittDaten() === this.werte) return;
    this.schritt.set(i);
    this.schrittDaten.set(this.werte);
    this.fehlerZeigen.set(this.fehlerNachWechsel);
    if (this.fehlerNachWechsel) this.fokusAufFehler();
    else this.zusatzFehler.set([]);
    this.fehlerNachWechsel = false;
    this.versucht.set(false);
    this.serverFehler.set(null);
    window.scrollTo({ top: 0 });
  }

  private navigieren(i: number) {
    this.freigegeben.update(f => Math.max(f, i));
    if (this.geaendert) this.zwischenspeichern();
    const schritt = i >= this.anzahl() ? 'pruefen' : String(i + 1);
    this.router.navigate([], { relativeTo: this.route, queryParams: { schritt }, queryParamsHandling: 'merge' });
  }

  gehe(i: number) {
    if (i <= this.freigegeben()) this.navigieren(i);
  }

  zurueck() {
    if (this.schritt() > 0) this.navigieren(this.vorheriger(this.schritt()));
  }

  private sichtbar(e: UISchemaElement, voll: Record<string, any>, pfad: string): boolean {
    return !e.rule || isVisible(e, voll, pfad, this.ajv, undefined);
  }

  /** Felder (oberste Ebene) eines Schritts, die bei den aktuellen Angaben eingeblendet sind – auch in Gruppen */
  private sichtbareFelder(i: number): string[] {
    const voll = this.mitBerechnung(this.werte);
    const namen = new Set<string>();
    const sammeln = (elemente: UISchemaElement[]) => {
      for (const e of elemente) {
        if (!this.sichtbar(e, voll, '')) continue;
        if (e.type === 'Control') namen.add(scopeTeile((e as ControlElement).scope)[0]);
        else if ((e as any).elements) sammeln((e as any).elements);
      }
    };
    sammeln(this.definition().uischema.elements[i].elements);
    return [...namen];
  }

  /** Nur die Angaben, die bei den aktuellen Antworten eingeblendet sind (ausgeblendete werden verworfen) */
  sichtbareDaten(): Record<string, any> {
    const voll = this.mitBerechnung(this.werte);
    const ziel: Record<string, any> = {};
    const uebernehmen = (elemente: UISchemaElement[], quelle: any, z: Record<string, any>, pfad: string) => {
      for (const e of elemente) {
        if (!this.sichtbar(e, voll, pfad)) continue;
        if (e.type === 'Control') {
          const teile = scopeTeile((e as ControlElement).scope);
          const w = teile.reduce((o: any, t) => o?.[t], quelle);
          if (w === undefined) continue;
          const detail = (e as ControlElement).options?.['detail'];
          if (detail && Array.isArray(w)) {
            setzen(z, teile, w.map((eintrag, i) => {
              const ez: Record<string, any> = {};
              uebernehmen(detail.elements, eintrag ?? {}, ez, [pfad, ...teile, String(i)].filter(Boolean).join('.'));
              return ez;
            }));
          } else setzen(z, teile, w);
        } else if ((e as any).elements) uebernehmen((e as any).elements, quelle, z, pfad);
      }
    };
    for (const i of this.sichtbareSchritte()) uebernehmen(this.definition().uischema.elements[i].elements, voll, ziel, '');
    return ohneBerechnung(ziel);
  }

  async weiter() {
    // Doppelklick oder Enter während einer laufenden Anfrage löst nichts doppelt aus
    if (this.sendet() || this.prueft()) return;
    if (this.zusammenfassung()) return this.absenden();
    this.serverFehler.set(null);
    this.fehlerZeigen.set(true);
    const felder = this.sichtbareFelder(this.schritt());
    if (this.schemaFehler.some(e => felder.includes(feldVon(e)))) {
      this.fokusAufFehler();
      return;
    }
    this.prueft.set(true);
    try {
      const kanal = this.kanal();
      const r = kanal ? await kanal.pruefen(this.sichtbareDaten(), this.schritt())
        : await this.formularApi.pruefen(this.definition().code, this.sichtbareDaten(), this.schritt(), this.oeffentlich());
      if (!r.gueltig) {
        this.serverfehlerZeigen(r.fehler);
        return;
      }
      if (this.istLetzter()) {
        this.hinweise.set(r.hinweise || []);
        this.voraussichtlich.set(r.betrag);
      }
      this.navigieren(this.naechster(this.schritt()));
    } catch (e) {
      this.serverFehler.set(serverFehlertext(e));
    } finally {
      this.prueft.set(false);
    }
  }

  /** Fachliche Fehler aus dem Backend am Feld anzeigen und ggf. zum betroffenen Schritt springen. Felder können Pfade sein: „einkommen.minijob“, „personen[1].geburtsdatum“. */
  private serverfehlerZeigen(liste: { feld: string; meldung: string }[]) {
    const oben = (feld: string) => (feld || '').split(/[.[]/)[0];
    const bekannt = (feld: string) => !!feld && !!this.definition().schema.properties[oben(feld)];
    const ohneFeld = liste.filter(f => !bekannt(f.feld));
    this.zusatzFehler.set(liste.filter(f => bekannt(f.feld)).map(f => ({
      instancePath: '/' + f.feld.replace(/\[(\d+)\]/g, '.$1').split('.').join('/'), schemaPath: '#/fachlich', keyword: 'fachlich', params: {}, message: f.meldung,
    })));
    if (ohneFeld.length) this.serverFehler.set(ohneFeld.map(f => f.meldung).join(' '));
    const schritte = this.definition().schritte;
    const ziel = liste.map(f => schritte.findIndex(s => s.felder.includes(oben(f.feld)))).filter(i => i >= 0).sort((a, b) => a - b)[0];
    if (ziel !== undefined && ziel !== this.schritt()) {
      this.fehlerNachWechsel = true;
      this.navigieren(ziel);
    } else {
      this.fehlerZeigen.set(true);
      this.fokusAufFehler();
    }
  }

  private fokusAufFehler() {
    setTimeout(() => {
      const feld = document.querySelector('.feldfehler')?.closest('.feld');
      (feld?.querySelector('input,select,textarea,button') as HTMLElement | null)?.focus();
    }, 50);
  }

  private dateiFelder(): string[] {
    const props = this.definition().schema.properties;
    return Object.keys(props).filter(n => props[n].type === 'array' && props[n].items?.type === 'object' && !props[n].items?.properties);
  }

  private aufteilen() {
    const dateien = this.dateiFelder();
    const daten: Record<string, any> = {};
    const anhaenge: Anhang[] = [];
    for (const [k, v] of Object.entries(this.sichtbareDaten())) {
      if (dateien.includes(k)) anhaenge.push(...(v || []).map((x: Anhang) => ({ ...x, feld: k })));
      else if (v !== undefined) daten[k] = v;
    }
    if (this.definition().einwilligung) daten['einwilligung'] = this.einwilligung;
    return { daten, anhaenge };
  }

  /** Zusammenfassung je Schritt aus Schema-Titeln und Anzeigewerten */
  /** Kontext für die eigene Vorlage der Zusammenfassung */
  vorlagenKontext() {
    const def = this.definition();
    return { $implicit: this.mitBerechnung(this.sichtbareDaten()), kontext: def.kontext ?? {}, hinweise: this.hinweise() };
  }

  zusammenfassungsBloecke(): { titel: string; index: number; zeilen: Zeile[] }[] {
    const props = this.definition().schema.properties;
    const werte = this.sichtbareDaten();
    return this.sichtbareSchritte().map(index => ({
      titel: this.definition().schritte[index].titel, index,
      zeilen: this.sichtbareFelder(index)
        .filter(n => !this.leer(werte[n]) && props[n] && !(props[n].type === 'object' && !Object.keys(werte[n] || {}).length))
        .map(n => ({ label: props[n].title, wert: this.anzeige(props[n], werte[n]) })),
    }));
  }

  private leer(w: any) {
    return w === undefined || w === null || w === '' || (Array.isArray(w) && !w.length);
  }

  private anzeige(s: JsonSchema & Record<string, any>, w: any): string {
    if (s.type === 'boolean') return w ? 'Ja' : 'Nein';
    if (s.oneOf) return (s.oneOf as any[]).find(o => o.const === w)?.title ?? String(w);
    if (s.type === 'number') return Number(w).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
    if (s.type === 'object' && s.properties) {
      return Object.entries(s.properties as Record<string, any>).filter(([k]) => !this.leer(w?.[k])).map(([k, sub]) => `${sub.title}: ${this.anzeige(sub, w[k])}`).join('; ');
    }
    if (s.type === 'array') {
      const items = s.items as any;
      if (items?.oneOf) return (w as string[]).map(x => items.oneOf.find((o: any) => o.const === x)?.title ?? x).join(', ');
      if (items?.properties) {
        return (w as any[]).map(e => Object.entries(items.properties).map(([k, sub]: [string, any]) => e?.[k] === undefined ? '' : this.anzeige(sub, e[k])).filter(Boolean).join(', ')).join(', ');
      }
      return (w as Anhang[]).map(a => a.name).join(', ');
    }
    if (typeof w === 'string' && DATUM.test(w)) return w.split('-').reverse().join('.');
    return String(w);
  }

  async absenden() {
    if (this.sendet()) return;
    this.versucht.set(true);
    if ((this.definition().einwilligung && !this.einwilligung) || !this.richtigkeit) return;
    this.sendet.set(true);
    this.serverFehler.set(null);
    try {
      const { daten, anhaenge } = this.aufteilen();
      const kanal = this.kanal();
      const r = kanal ? await kanal.einreichen(daten, anhaenge) : this.entwurfId()
        ? await this.formularApi.entwurfEinreichen(this.entwurfId()!, daten, anhaenge)
        : await this.formularApi.einreichen(this.definition().code, daten, anhaenge, this.oeffentlich(), this.zusatz());
      this.ergebnis.set(r);
      this.geaendert = false;
      clearTimeout(this.speicherTimer);
      localStorage.removeItem(this.entwurfSchluessel);
      this.fertig.emit(r);
      window.scrollTo({ top: 0 });
    } catch (ausnahme) {
      const e = apiFehler(ausnahme);
      // Feldfehler ohne Meldungstext: allgemeinen Text zeigen statt eines leeren Hinweises am Feld
      const details: FeldFehler[] = e?.error?.details
        || (e?.error?.feld ? [{ feld: e.error.feld, meldung: e.error.detail || 'Bitte prüfen Sie diese Angabe.' }] : []);
      if (details.length) this.serverfehlerZeigen(details);
      else this.serverFehler.set(serverFehlertext(e));
    } finally {
      this.sendet.set(false);
    }
  }

  async entwurfSpeichern() {
    if (this.sendet()) return;
    this.sendet.set(true);
    try {
      const { daten, anhaenge } = this.aufteilen();
      const r = await this.formularApi.entwurfSpeichern(this.definition().code, this.entwurfId(), daten, anhaenge);
      this.geaendert = false;
      this.ui.erfolg('Ihr Entwurf wurde gespeichert. Sie finden ihn unter „Anträge“.');
      if (!this.entwurfId()) this.fertig.emit({ ...r, entwurf: true });
    } catch (e) {
      this.ui.fehler(serverFehlertext(e));
    } finally {
      this.sendet.set(false);
    }
  }

  zeitText(iso: string) {
    return formatDatumZeit(iso);
  }

  eingangsbestaetigungHerunterladen() {
    const e = this.ergebnis();
    const d = this.definition();
    if (!e) return;
    const a = d.antragsteller;
    const zeilen = [
      ...(a ? [`Antragsteller/in: ${a.name}`, `Versichertennummer: ${a.versichertennummer}`, `Anschrift: ${a.anschrift}`, ''] : []),
      `Vorgangsnummer: ${e.vorgangsnummer}`,
      `Eingegangen am: ${new Date().toLocaleString('de-DE')}`,
      `Zuständig: Team ${d.zustaendig}`,
      '',
      ...this.zusammenfassungsBloecke().flatMap(b => [b.titel.toUpperCase(), ...b.zeilen.map(z => `${z.label}: ${z.wert}`), '']),
      'Diese Bestätigung wurde maschinell erstellt und ist ohne Unterschrift gültig.',
    ];
    pdfHerunterladen(`Eingangsbestätigung – ${d.titel}`, zeilen, `Eingangsbestaetigung_${e.vorgangsnummer}.pdf`);
  }
}

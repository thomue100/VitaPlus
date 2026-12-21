import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { KiApi, KiModellseite, KiVerzeichnis, KiVorschlagEintrag, Trainingsbeispiel } from './ki-api.service';

type Ansicht = 'VERZEICHNIS' | 'TRAINING' | 'PROTOKOLL';

/**
 * KI-Assistenz (Modul 8): Verzeichnis der eingesetzten KI-Komponenten mit Zweck, Verfahren, Daten, menschlicher Aufsicht und
 * Einordnung nach der EU-KI-Verordnung; Kennzahlen je Komponente; für die CRM-Administration Trainingsbeispiele und neue
 * Modellversionen; für Compliance und Revision das Protokoll der Vorschläge.
 */
@Component({
  selector: 'vs-ki',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1><vp-symbol name="sparkles" [groesse]="20" /> KI-Assistenz</h1></div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (v(); as v) {
      <nav class="reiter" aria-label="Bereiche der KI-Assistenz">
        <a [routerLink]="[]" [queryParams]="{ ansicht: null }" [attr.aria-current]="ansicht() === 'VERZEICHNIS' ? 'page' : null">Verzeichnis</a>
        @if (v.rechte.training) { <a [routerLink]="[]" [queryParams]="{ ansicht: 'TRAINING' }" [attr.aria-current]="ansicht() === 'TRAINING' ? 'page' : null">Training</a> }
        @if (v.rechte.protokoll) { <a [routerLink]="[]" [queryParams]="{ ansicht: 'PROTOKOLL' }" [attr.aria-current]="ansicht() === 'PROTOKOLL' ? 'page' : null">Protokoll</a> }
      </nav>
      @switch (ansicht()) {
        @case ('TRAINING') {
          <div class="inline">
            <label for="t-komponente">Modell</label>
            <select id="t-komponente" name="komponente" [ngModel]="komponente()" (ngModelChange)="komponenteWaehlen($event)">
              @for (k of v.komponenten; track k.code) { @if (k.lernend) { <option [value]="k.code">{{ k.name }}</option> } }</select>
          </div>
          @if (m(); as m) {
            <section class="vs-box" aria-labelledby="t-modell">
              <h2 id="t-modell">{{ m.name }}</h2>
              <p class="leise klein">Das Modell lernt aus {{ startbeispiele(m) }} freigegebenen Startbeispielen und den Korrekturen, die Sie hier freigeben.
                Texte mit Leistungs- oder Gesundheitsbezug werden nie vorgemerkt. Prüfen Sie jedes Beispiel auf verbliebene Personenangaben.</p>
              <div class="knoepfe">
                <button type="button" class="btn klein primaer" (click)="trainieren()" [disabled]="arbeitet() || !neueFreigaben(m)" id="t-trainieren">
                  <vp-symbol name="refresh-cw" [groesse]="15" /> Neue Version trainieren</button>
                <span class="klein" role="status">{{ neueFreigaben(m) }} freigegebene Korrekturen noch nicht im Modell</span>
              </div>
              <table class="tabelle vs-tabelle klein">
                <caption class="sr-only">Modellversionen, neueste zuerst</caption>
                <thead><tr><th scope="col">Version</th><th scope="col">Erstellt</th><th scope="col">von</th><th scope="col" class="zahl">Beispiele</th><th scope="col" class="zahl">davon Korrekturen</th><th scope="col" class="zahl">Güte</th></tr></thead>
                <tbody>
                  @for (x of m.versionen; track x.version) {
                    <tr><td>{{ x.version }}</td><td>{{ x.erstellt | datum: true }}</td><td>{{ x.von }}</td><td class="zahl">{{ x.beispiele }}</td><td class="zahl">{{ x.korrekturen }}</td>
                      <td class="zahl">{{ prozent(x.guete) }}</td></tr>
                  }
                </tbody>
              </table>
              <p class="leise klein">Güte: Anteil richtig eingeordneter Beispiele bei fünffacher Kreuzvalidierung (jedes Beispiel wird ohne sich selbst geprüft).</p>
            </section>

            <section class="vs-box" aria-labelledby="t-pruefen">
              <h2 id="t-pruefen">Zur Prüfung ({{ vorgemerkt().length }})</h2>
              @for (b of vorgemerkt(); track b.id) {
                <form class="beispiel" (submit)="$event.preventDefault(); entscheiden(b, 'FREIGEGEBEN')" [attr.aria-label]="'Trainingsbeispiel ' + b.id">
                  <p class="leise klein">{{ b.id }} · aus Kontakt {{ b.quelle }} · {{ b.erstellt | datum: true }} · von {{ b.von }} · KI hatte „{{ m.klassen[b.vorher] ?? b.vorher }}“ vorgeschlagen</p>
                  <div class="feld"><label [for]="'t-text-' + b.id">Text (pseudonymisiert)</label>
                    <textarea [id]="'t-text-' + b.id" [name]="'text-' + b.id" rows="3" maxlength="2000" [(ngModel)]="entwurf[b.id].text"></textarea></div>
                  <div class="inline">
                    <label [for]="'t-klasse-' + b.id">Anliegen</label>
                    <select [id]="'t-klasse-' + b.id" [name]="'klasse-' + b.id" [(ngModel)]="entwurf[b.id].klasse">
                      @for (k of klassenListe(); track k[0]) { <option [value]="k[0]">{{ k[1] }}</option> }</select>
                    <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Freigeben</button>
                    <button type="button" class="btn klein" (click)="entscheiden(b, 'VERWORFEN')" [disabled]="arbeitet()">Verwerfen</button>
                  </div>
                </form>
              } @empty { <p class="leise klein">Keine Korrekturen zur Prüfung.</p> }
            </section>

            @if (entschieden().length) {
              <section class="vs-box" aria-labelledby="t-entschieden">
                <h2 id="t-entschieden">Entschieden</h2>
                <ul class="liste-ohne zeilen klein">
                  @for (b of entschieden(); track b.id) {
                    <li><strong>{{ b.statusText }}</strong> · {{ m.klassen[b.klasse] ?? b.klasse }} · „{{ b.text }}“
                      <span class="leise">· {{ b.entscheidung?.von }}, {{ b.entscheidung?.am | datum: true }}@if (imModell(m, b.id)) { · im Modell }</span></li>
                  }
                </ul>
              </section>
            }
          } @else { <p class="leise">Wird geladen …</p> }
        }
        @case ('PROTOKOLL') {
          <section class="vs-box" aria-labelledby="p-titel">
            <h2 id="p-titel">Protokoll der KI-Vorschläge</h2>
            <p class="leise klein">Die neuesten 200 Vorschläge der letzten {{ v.aufbewahrungMonate }} Monate; ältere werden gelöscht.</p>
            <div class="inline">
              <label for="p-komponente">Komponente</label>
              <select id="p-komponente" name="komponente" [(ngModel)]="filter" (ngModelChange)="protokollLaden()">
                <option value="">alle</option>
                @for (k of v.komponenten; track k.code) { @if (k.vorschlaege) { <option [value]="k.code">{{ k.name }}</option> } }</select>
            </div>
            <div class="tabelle-wrapper">
              <table class="tabelle vs-tabelle klein">
                <caption class="sr-only">KI-Vorschläge, neueste zuerst</caption>
                <thead><tr><th scope="col">Zeitpunkt</th><th scope="col">Komponente</th><th scope="col">Bezug</th><th scope="col">Vorschlag</th><th scope="col">Entscheidung</th><th scope="col">Verfahren</th></tr></thead>
                <tbody>
                  @for (e of protokoll(); track e.id) {
                    <tr><td class="nowrap">{{ e.erstellt | datum: true }}</td><td>{{ e.komponenteText }}</td><td class="nowrap">{{ e.objektId }}</td>
                      <td>{{ e.vorschlag['text'] ?? '' }}@if (e.begruendung.length) { <div class="leise">{{ e.begruendung.join(' · ') }}</div> }</td>
                      <td><strong>{{ gross(e.statusText) }}</strong>@if (e.entscheidung; as d) { <div class="leise">{{ d.von }}, {{ d.am | datum: true }}@if (d.grund) { · {{ d.grund }} }</div> }</td>
                      <td>{{ e.modell }}</td></tr>
                  } @empty { <tr><td colspan="6" class="leise">Keine Vorschläge.</td></tr> }
                </tbody>
              </table>
            </div>
          </section>
        }
        @default {
          <section class="vs-box einleitung" aria-label="Grundsätze">
            <p>Alle KI-Funktionen laufen in VitaSale selbst; es werden keine Daten an externe Dienste übertragen. Vorschläge sind als <span class="ki-marke">KI-Vorschlag</span>
              gekennzeichnet, nennen ihre Begründung und werden von Mitarbeitenden übernommen, geändert oder abgelehnt. Über Leistungen entscheidet die KI nie.
              Jeder Vorschlag steht {{ v.aufbewahrungMonate }} Monate im KI-Protokoll.</p>
          </section>
          @for (k of v.komponenten; track k.code) {
            <article class="vs-box komponente" [attr.aria-labelledby]="'k-' + k.code">
              <h2 [id]="'k-' + k.code">{{ k.name }} <span class="leise klein">· {{ k.ort }}</span></h2>
              <p>{{ k.zweck }}</p>
              <dl class="werte">
                <dt>Verfahren</dt><dd>{{ k.verfahren }}</dd>
                <dt>Verwendete Daten</dt><dd>{{ k.eingaben }}</dd>
                <dt>Nicht verwendet</dt><dd>{{ k.nichtVerwendet }}</dd>
                <dt>Menschliche Aufsicht</dt><dd>{{ k.aufsicht }}</dd>
                <dt>EU-KI-Verordnung</dt><dd><strong>{{ k.einstufung }}</strong> – {{ k.begruendungEinstufung }}</dd>
                <dt>Verantwortlich</dt><dd>{{ k.verantwortlich }}</dd>
                @if (k.modell; as mo) { <dt>Modell</dt><dd>Version {{ mo.version }} vom {{ mo.erstellt | datum: true }} · {{ mo.beispiele }} Beispiele, davon {{ mo.korrekturen }} Korrekturen · Güte {{ prozent(mo.guete) }}</dd> }
                @if (k.kennzahlen; as z) {
                  <dt>Letzte {{ v.kennzahlenTage }} Tage</dt>
                  <dd [id]="'kz-' + k.code">{{ z.vorschlaege }} Vorschläge · {{ z.uebernommen }} übernommen · {{ z.geaendert }} geändert · {{ z.abgelehnt }} abgelehnt · {{ z.offen }} offen
                    @if (z.uebernahmequote !== undefined) { · Übernahmequote {{ z.uebernahmequote }} % }</dd>
                }
              </dl>
            </article>
          }
          <p class="leise klein">Die Einordnung nach der EU-KI-Verordnung ist die fachliche Einschätzung; die rechtliche Bewertung bestätigen Datenschutz und Rechtsabteilung vor der Produktivsetzung.
            Kennzahlen gibt es nur je Komponente, nie je Person.</p>
        }
      }
    } @else if (!fehler()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, `
    h1 { display: inline-flex; align-items: center; gap: .4rem; }
    .reiter { display: flex; gap: .25rem; flex-wrap: wrap; border-bottom: 1px solid var(--vp-rand); margin-bottom: .75rem; }
    .reiter a { padding: .4rem .75rem; text-decoration: none; color: var(--vp-text); border-bottom: 3px solid transparent; margin-bottom: -1px; }
    .reiter a[aria-current="page"] { border-color: var(--vp-primaer); font-weight: 600; color: var(--vp-primaer-dunkel); }
    .vs-box { margin-bottom: .75rem; }
    .einleitung { border-left: 4px solid #6b4fbb; background: #f8f5ff; }
    .einleitung p { margin: 0; }
    .ki-marke { background: #6b4fbb; color: #fff; border-radius: 999px; padding: 0 .45rem; font-size: .78rem; font-weight: 600; }
    .komponente h2 { font-size: 1rem; margin: 0 0 .3rem; }
    .komponente p { margin: 0 0 .4rem; }
    .werte { display: grid; grid-template-columns: max-content 1fr; gap: .2rem .75rem; margin: 0; font-size: .875rem; }
    .werte dt { color: var(--vp-text-leise); }
    .werte dd { margin: 0; }
    @media (max-width: 700px) { .werte { grid-template-columns: 1fr; } .werte dd { margin-bottom: .3rem; } }
    .knoepfe { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; margin: .4rem 0 .6rem; }
    .inline { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; margin-bottom: .5rem; }
    .inline select { padding: .25rem .4rem; font-size: .85rem; }
    .beispiel { border-top: 1px solid var(--vp-rand); padding: .5rem 0; }
    .beispiel textarea { width: 100%; padding: .3rem .45rem; font-size: .875rem; }
    .beispiel p { margin: 0 0 .3rem; }
    .zeilen li { padding: .3rem 0; border-bottom: 1px solid var(--vp-rand); }
    .zahl { text-align: right; }
  `],
})
export class KiComponent implements OnInit {
  private api = inject(KiApi);
  private route = inject(ActivatedRoute);
  private ui = inject(UiService);
  private cdr = inject(ChangeDetectorRef);

  readonly v = signal<KiVerzeichnis | null>(null);
  readonly m = signal<KiModellseite | null>(null);
  readonly protokoll = signal<KiVorschlagEintrag[]>([]);
  readonly fehler = signal<string | null>(null);
  readonly arbeitet = signal(false);
  readonly ansicht = signal<Ansicht>('VERZEICHNIS');
  filter = '';
  readonly komponente = signal('POSTEINGANG_ANLIEGEN');
  entwurf: Record<string, { text: string; klasse: string }> = {};

  readonly vorgemerkt = computed(() => (this.m()?.beispiele ?? []).filter(b => b.status === 'VORGEMERKT'));
  readonly entschieden = computed(() => (this.m()?.beispiele ?? []).filter(b => b.status !== 'VORGEMERKT').reverse());
  readonly klassenListe = computed(() => Object.entries(this.m()?.klassen ?? {}));

  ngOnInit() {
    this.route.queryParamMap.subscribe(p => {
      const a = (p.get('ansicht') ?? 'VERZEICHNIS') as Ansicht;
      this.ansicht.set(['TRAINING', 'PROTOKOLL'].includes(a) ? a : 'VERZEICHNIS');
      this.laden();
    });
  }

  async laden() {
    this.fehler.set(null);
    try {
      const v = await this.api.verzeichnis();
      this.v.set(v);
      if (this.ansicht() === 'TRAINING' && v.rechte.training) await this.modellLaden();
      if (this.ansicht() === 'PROTOKOLL' && v.rechte.protokoll) await this.protokollLaden();
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  async modellLaden() {
    const m = await this.api.modell(this.komponente());
    for (const b of m.beispiele) if (b.status === 'VORGEMERKT' && !this.entwurf[b.id]) this.entwurf[b.id] = { text: b.text, klasse: b.klasse };
    this.m.set(m);
  }

  async komponenteWaehlen(k: string) {
    this.komponente.set(k);
    this.m.set(null);
    try {
      await this.modellLaden();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    }
  }

  async protokollLaden() {
    try {
      this.protokoll.set((await this.api.vorschlaege(this.filter || undefined)).vorschlaege);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    }
  }

  gross(s: string) {
    return s ? s[0].toUpperCase() + s.slice(1) : s;
  }

  prozent(p: number) {
    return `${Math.round(p * 100)} %`;
  }

  startbeispiele(m: KiModellseite) {
    return Object.values(m.startbeispieleJeKlasse).reduce((a, b) => a + b, 0);
  }

  imModell(m: KiModellseite, id: string) {
    return (m.versionen[0]?.korrekturIds ?? []).includes(id);
  }

  neueFreigaben(m: KiModellseite) {
    return m.beispiele.filter(b => b.status === 'FREIGEGEBEN' && !this.imModell(m, b.id)).length;
  }

  async entscheiden(b: Trainingsbeispiel, entscheidung: 'FREIGEGEBEN' | 'VERWORFEN') {
    this.arbeitet.set(true);
    try {
      const e = this.entwurf[b.id];
      await this.api.beispielEntscheiden(b.id, entscheidung === 'FREIGEGEBEN' ? { entscheidung, text: e.text, klasse: e.klasse } : { entscheidung });
      this.ui.erfolg(entscheidung === 'FREIGEGEBEN' ? 'Das Beispiel ist freigegeben.' : 'Das Beispiel ist verworfen.');
      await this.modellLaden();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
      this.cdr.markForCheck();
    }
  }

  async trainieren() {
    this.arbeitet.set(true);
    try {
      const v = await this.api.trainieren(this.komponente());
      this.ui.erfolg(`Version ${v.version} ist trainiert (Güte ${this.prozent(v.guete)}).`);
      await this.modellLaden();
      this.v.set(await this.api.verzeichnis());
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

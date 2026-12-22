import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { KI_STIL } from '../assistenz/ki-stil';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Planungsannahmen, Prognose, SERVICECENTER_STIL, ServicecenterApi } from './servicecenter-api.service';

type Modus = '' | 'AENDERN' | 'ABLEHNEN';

/**
 * Prognose des Serviceaufkommens und Personalbedarf (Modul 8): vier Wochen je Arbeitstag mit Spanne, Begründung und Rückblick.
 * Die Prognose ist ein KI-Vorschlag – die Teamleitung übernimmt sie als Personalplanung, ändert den Bedarf einzelner Tage mit
 * Begründung oder lehnt sie ab. Nur Gesamtwerte des Kundenservice, keine Werte je Person.
 */
@Component({
  selector: 'vs-sc-prognose',
  imports: [FormsModule, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (p(); as p) {
      <section class="ki" aria-labelledby="pg-titel" id="prognose">
        <p class="ki-kopf"><span class="ki-marke"><vp-symbol name="sparkles" [groesse]="13" /> KI-Vorschlag</span>
          <span class="leise klein">Prognose für {{ p.von | datum }} – {{ p.bis | datum }} · Grundlage {{ p.verlaufTage }} Arbeitstage bis {{ p.stichtag | datum }}</span></p>
        <h2 id="pg-titel">Serviceaufkommen und Personalbedarf</h2>
        <div class="kacheln">
          <div class="kachel"><p class="titel">Kontakte in 4 Wochen</p><p class="wert" id="pg-summe">{{ summe() }}</p><p class="unter">Ø {{ schnitt() }} je Arbeitstag</p></div>
          <div class="kachel"><p class="titel">Spanne</p><p class="wert">{{ p.spanneUnten }} / +{{ p.spanneOben }} %</p><p class="unter">80 % der Tage im Rückblick</p></div>
          <div class="kachel"><p class="titel">Güte im Rückblick</p><p class="wert">{{ p.abweichungProzent !== undefined ? komma(p.abweichungProzent) + ' %' : '–' }}</p><p class="unter">mittlere Abweichung</p></div>
          <div class="kachel"><p class="titel">Höchster Bedarf</p><p class="wert">{{ maxBedarf() }}</p><p class="unter">Personen an einem Tag</p></div>
          <div class="kachel" [class.alarm]="p.tageUeberBesetzung > 0"><p class="titel">Über der Besetzung</p><p class="wert" id="pg-ueber">{{ p.tageUeberBesetzung }}</p>
            <p class="unter">Tage mit Bedarf über {{ p.besetzung }} Mitarbeitenden</p></div>
        </div>
        <details class="klein" open>
          <summary>Warum? Begründung und Verfahren</summary>
          <ul id="pg-begruendung">@for (b of p.begruendung; track $index) { <li>{{ b }}</li> }<li>Verfahren: {{ p.modell }}</li></ul>
        </details>

        @if (p.planung; as pl) {
          <p class="planung" role="status" id="pg-planung">
            <vp-symbol [name]="pl.status === 'ABGELEHNT' ? 'x' : 'circle-check'" [groesse]="15" />
            Personalplanung {{ pl.vonTag | datum }} – {{ pl.bisTag | datum }}: <strong>{{ gross(pl.statusText) }}</strong> von {{ pl.von }} am {{ pl.am | datum }}
            @if (pl.grund) { · Begründung: {{ pl.grund }} }
          </p>
        }
        @if (p.rechte.entscheiden) {
          <div class="knoepfe" role="group" aria-label="Über die Prognose entscheiden">
            <button type="button" class="btn klein primaer" id="pg-uebernehmen" (click)="entscheiden('UEBERNOMMEN')" [disabled]="arbeitet()">
              <vp-symbol name="check" [groesse]="14" /> Als Personalplanung übernehmen</button>
            <button type="button" class="btn klein" id="pg-aendern" (click)="modusWaehlen('AENDERN')" [attr.aria-pressed]="modus() === 'AENDERN'" [disabled]="arbeitet()">
              <vp-symbol name="wrench" [groesse]="14" /> Bedarf anpassen</button>
            <button type="button" class="btn klein" id="pg-ablehnen" (click)="modusWaehlen('ABLEHNEN')" [attr.aria-pressed]="modus() === 'ABLEHNEN'" [disabled]="arbeitet()">
              <vp-symbol name="x" [groesse]="14" /> Ablehnen</button>
          </div>
          @if (modus()) {
            <form class="formular-dicht" (submit)="$event.preventDefault(); entscheiden(modus() === 'AENDERN' ? 'GEAENDERT' : 'ABGELEHNT')"
              [attr.aria-label]="modus() === 'AENDERN' ? 'Geänderten Bedarf übernehmen' : 'Prognose ablehnen'">
              @if (modus() === 'AENDERN') { <p class="klein">Ändern Sie den Bedarf in der Spalte „Plan“ der Tabelle und begründen Sie die Änderung.</p> }
              <div class="feld"><label for="pg-grund">Begründung <span aria-hidden="true">*</span></label>
                <input id="pg-grund" name="grund" maxlength="500" [(ngModel)]="grund" [attr.aria-invalid]="f()['grund'] ? true : null"
                  [placeholder]="modus() === 'AENDERN' ? 'z. B. Schulung, Werbeaktion, Systemumstellung' : 'Warum passt die Prognose nicht?'" />
                @if (f()['grund']) { <span class="feldfehler">{{ f()['grund'] }}</span> }</div>
              @if (f()['tage']) { <p class="feldfehler">{{ f()['tage'] }}</p> }
              <div class="knoepfe">
                <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">{{ modus() === 'AENDERN' ? 'Geänderten Bedarf übernehmen' : 'Prognose ablehnen' }}</button>
                <button type="button" class="btn klein link" (click)="modusWaehlen('')">Abbrechen</button>
              </div>
            </form>
          }
        } @else {
          <p class="leise klein">Über die Personalplanung entscheidet die Teamleitung.</p>
        }
      </section>

      <section class="vs-box" aria-labelledby="pg-diagramm-t">
        <h2 id="pg-diagramm-t">Kontakte je Arbeitstag</h2>
        <svg class="diagramm" [attr.viewBox]="'0 0 ' + B + ' ' + H" role="img"
          [attr.aria-label]="'Prognose der Kontakte je Arbeitstag mit Spanne, ' + (p.von | datum) + ' bis ' + (p.bis | datum) + '. Werte in der Tabelle darunter.'">
          @for (g of gitter(); track g.wert) {
            <line class="gitter" [attr.x1]="L" [attr.x2]="B" [attr.y1]="g.y" [attr.y2]="g.y" /><text class="achse" [attr.x]="L - 4" [attr.y]="g.y + 3" text-anchor="end">{{ g.wert }}</text>
          }
          <path class="spanne" [attr.d]="spannePfad()" />
          <polyline class="linie" [attr.points]="linie()" />
          @for (q of punkte(); track q.tag) {
            <circle class="punkt" [attr.cx]="q.x" [attr.cy]="q.y" r="4" />
            <rect class="treffer" [attr.x]="q.x - q.w / 2" y="0" [attr.width]="q.w" [attr.height]="H"><title>{{ q.titel }}</title></rect>
          }
          @for (q of beschriftung(); track q.tag) { <text class="achse" [attr.x]="q.x" [attr.y]="H - 4" text-anchor="middle">{{ q.text }}</text> }
        </svg>
        <p class="leise klein legende"><span class="lg linie"></span> Prognose <span class="lg spanne"></span> Spanne (10–90 %) · Wochenenden und Feiertage ohne Betrieb</p>

        <div class="tabelle-scroll">
          <table class="vs-tabelle" id="pg-tabelle">
            <caption class="sr-only">Prognose je Arbeitstag mit Personalbedarf</caption>
            <thead><tr><th scope="col">Tag</th><th scope="col" class="zahl">Kontakte</th><th scope="col" class="zahl">Spanne</th><th scope="col" class="zahl">Anrufe</th>
              <th scope="col" class="zahl">Plätze Spitzenstunde</th><th scope="col" class="zahl">Arbeitsstunden</th><th scope="col" class="zahl">Bedarf Personen</th>
              @if (p.planung?.personen || modus() === 'AENDERN') { <th scope="col" class="zahl">Plan</th> }</tr></thead>
            <tbody>
              @for (t of p.tage; track t.tag) {
                <tr [class.ueber]="t.ueberBesetzung">
                  <th scope="row">{{ t.wochentag }} {{ t.tag | datum }}</th><td class="zahl">{{ t.gesamt }}</td><td class="zahl">{{ t.unten }}–{{ t.oben }}</td>
                  <td class="zahl">{{ t.anrufe }}</td><td class="zahl">{{ t.plaetzeSpitze }}</td><td class="zahl">{{ komma(t.stunden) }}</td>
                  <td class="zahl">{{ t.personen }}@if (t.ueberBesetzung) { <span class="sr-only"> (über der Besetzung)</span><vp-symbol name="triangle-alert" [groesse]="13" /> }</td>
                  @if (modus() === 'AENDERN') {
                    <td class="zahl"><input type="number" min="0" max="500" class="plan" [id]="'pg-plan-' + t.tag" [name]="'plan' + t.tag"
                      [attr.aria-label]="'Plan ' + t.wochentag + ' ' + (t.tag | datum)" [(ngModel)]="plan[t.tag]" /></td>
                  } @else if (p.planung?.personen) {
                    <td class="zahl" [class.geaendert]="p.planung?.geaendert?.[t.tag] !== undefined">{{ p.planung?.personen?.[t.tag] ?? '–' }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="leise klein">Bedarf = größerer Wert aus Plätzen für das Telefon in der Spitzenstunde (Erlang C, Ziel {{ p.ziele.slProzent }} % in {{ p.ziele.slSekunden }} s,
          {{ p.bearbeitungszeitTelefonSek }} s je Anruf) und Arbeitsstunden ÷ {{ komma(p.annahmen.produktiveStunden) }} produktive Stunden, erhöht um {{ komma(p.annahmen.abwesenheitProzent) }} % Abwesenheit.
          Keine Werte je Person – die Dienstplanung bleibt bei der Teamleitung.</p>
      </section>

      <div class="raster">
        <section class="vs-box" aria-labelledby="pg-kanal-t">
          <h2 id="pg-kanal-t">Erklärung je Kanal</h2>
          <div class="tabelle-scroll">
            <table class="vs-tabelle" id="pg-kanaele">
              <thead><tr><th scope="col">Kanal</th><th scope="col" class="zahl">Grundniveau</th><th scope="col" class="zahl">Vorjahr</th>
                @for (w of wochentage; track w) { <th scope="col" class="zahl">{{ w }}</th> }<th scope="col" class="zahl"><abbr title="mittlere Abweichung im Rückblick">Abw.</abbr></th></tr></thead>
              <tbody>
                @for (k of kanalzeilen(); track k.code) {
                  <tr><th scope="row">{{ k.name }}</th><td class="zahl">{{ komma(k.niveau) }}</td><td class="zahl">{{ k.mitEntwicklung ? vorzeichen(k.entwicklungProzent) + ' %' : '–' }}</td>
                    @for (w of wochentage; track w) { <td class="zahl">{{ faktor(k.wochentag[w]) }}</td> }
                    <td class="zahl">{{ k.abweichungProzent !== undefined ? komma(k.abweichungProzent) + ' %' : '–' }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <p class="leise klein">Grundniveau: Kontakte je Arbeitstag ohne Wochentags- und Monatseinfluss. Wochentag: Abweichung vom Mittel.</p>
        </section>

        <section class="vs-box" aria-labelledby="pg-rb-t">
          <h2 id="pg-rb-t">Rückblick: Prognose und Ist</h2>
          @if (p.rueckblick.length) {
            <svg class="diagramm klein-d" [attr.viewBox]="'0 0 ' + B + ' ' + H2" role="img" aria-label="Rückblick der letzten vier Wochen: Prognose vom Stichtag davor und tatsächliches Aufkommen. Werte in der Tabelle darunter.">
              <polyline class="linie" [attr.points]="rbLinie('prognose')" stroke-dasharray="5 4" />
              <polyline class="ist" [attr.points]="rbLinie('ist')" />
              @for (q of rbPunkte(); track q.tag) { <rect class="treffer" [attr.x]="q.x - q.w / 2" y="0" [attr.width]="q.w" [attr.height]="H2"><title>{{ q.titel }}</title></rect> }
            </svg>
            <p class="leise klein legende"><span class="lg linie gestrichelt"></span> Prognose (vier Wochen vorher) <span class="lg ist"></span> Ist</p>
            <details class="klein"><summary>Werte als Tabelle</summary>
              <table class="vs-tabelle">
                <thead><tr><th scope="col">Tag</th><th scope="col" class="zahl">Prognose</th><th scope="col" class="zahl">Ist</th></tr></thead>
                <tbody>@for (r of p.rueckblick; track r.tag) { <tr><th scope="row">{{ r.tag | datum }}</th><td class="zahl">{{ r.prognose }}</td><td class="zahl">{{ r.ist }}</td></tr> }</tbody>
              </table>
            </details>
          } @else { <p class="leise">Für einen Rückblick ist der Verlauf noch zu kurz.</p> }
        </section>
      </div>

      <section class="vs-box" aria-labelledby="pg-an-t">
        <h2 id="pg-an-t">Planungsannahmen</h2>
        @if (p.rechte.annahmen) {
          <form class="formular-dicht" (submit)="$event.preventDefault(); annahmenSpeichern()" aria-label="Planungsannahmen ändern">
            <div class="vier">
              <div class="feld"><label for="pa-nb">Nachbearbeitung je Anruf (s)</label><input id="pa-nb" name="nachbearbeitungSek" type="number" min="0" max="900" [(ngModel)]="a.nachbearbeitungSek" [attr.aria-invalid]="f()['nachbearbeitungSek'] ? true : null" /></div>
              <div class="feld"><label for="pa-sp">Anteil Spitzenstunde (%)</label><input id="pa-sp" name="spitzenstundeProzent" type="number" min="5" max="40" [(ngModel)]="a.spitzenstundeProzent" [attr.aria-invalid]="f()['spitzenstundeProzent'] ? true : null" /></div>
              <div class="feld"><label for="pa-pr">Produktive Stunden je Tag</label><input id="pa-pr" name="produktiveStunden" type="number" min="1" max="10" step="0.5" [(ngModel)]="a.produktiveStunden" [attr.aria-invalid]="f()['produktiveStunden'] ? true : null" /></div>
              <div class="feld"><label for="pa-ab">Abwesenheit (%)</label><input id="pa-ab" name="abwesenheitProzent" type="number" min="0" max="50" [(ngModel)]="a.abwesenheitProzent" [attr.aria-invalid]="f()['abwesenheitProzent'] ? true : null" /></div>
              <div class="feld"><label for="pa-au">Auslastung am Telefon (%)</label><input id="pa-au" name="auslastungProzent" type="number" min="50" max="100" [(ngModel)]="a.auslastungProzent" [attr.aria-invalid]="f()['auslastungProzent'] ? true : null" /></div>
            </div>
            <fieldset><legend>Bearbeitungszeit je Kontakt (Minuten)</legend>
              <div class="vier">
                @for (k of bearbeitungKanaele(); track k[0]) {
                  <div class="feld"><label [for]="'pa-bm-' + k[0]">{{ k[1] }}</label><input [id]="'pa-bm-' + k[0]" [name]="'bm' + k[0]" type="number" min="1" max="120" [(ngModel)]="a.bearbeitungMin[k[0]]"
                    [attr.aria-invalid]="f()['bearbeitungMin.' + k[0]] ? true : null" /></div>
                }
              </div>
            </fieldset>
            @if (anMeldung()) { <div class="hinweis fehler" role="alert">{{ anMeldung() }}</div> }
            <p class="leise klein">@if (p.annahmen.geaendert; as g) { Zuletzt geändert von {{ g.von }} am {{ g.am | datum }}. } Änderungen stehen im Revisionsprotokoll und gelten sofort für die Prognose.</p>
            <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Annahmen speichern</button>
          </form>
        } @else {
          <p class="klein">Nachbearbeitung {{ p.annahmen.nachbearbeitungSek }} s, Spitzenstunde {{ p.annahmen.spitzenstundeProzent }} %, {{ komma(p.annahmen.produktiveStunden) }} produktive Stunden,
            {{ p.annahmen.abwesenheitProzent }} % Abwesenheit, Auslastung {{ p.annahmen.auslastungProzent }} %.</p>
        }
      </section>
    } @else if (!fehler()) { <p class="leise" role="status">Prognose wird berechnet …</p> }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, KI_STIL, `
    .ki { margin-bottom: .75rem; }
    .ki h2 { margin: .1rem 0 .5rem; }
    .kachel.alarm { border-color: var(--vp-fehler); }
    .planung { display: flex; align-items: center; gap: .35rem; flex-wrap: wrap; margin: .5rem 0; font-size: .9rem; }
    .knoepfe { display: flex; flex-wrap: wrap; gap: .5rem; margin: .4rem 0; }
    .diagramm { width: 100%; height: auto; max-height: 300px; display: block; }
    .vier { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: .5rem .9rem; }
    #pg-kanaele td.zahl, #pg-kanaele th.zahl { white-space: nowrap; }
    .gitter { stroke: var(--vp-rand); stroke-width: 1; }
    .achse { font-size: 12px; fill: var(--vp-text-leise); }
    .spanne { fill: var(--vp-primaer-hell); stroke: none; }
    .linie { fill: none; stroke: var(--vp-primaer); stroke-width: 2; }
    .ist { fill: none; stroke: var(--vp-text); stroke-width: 2; }
    .punkt { fill: var(--vp-primaer); stroke: var(--vp-flaeche); stroke-width: 2; }
    .treffer { fill: transparent; }
    .treffer:hover { fill: rgba(0, 0, 0, .04); }
    .legende { display: flex; align-items: center; gap: .35rem; flex-wrap: wrap; }
    .lg { display: inline-block; width: 1.2rem; height: .7rem; border-radius: 2px; }
    .lg.linie { height: 2px; background: var(--vp-primaer); }
    .lg.linie.gestrichelt { background: repeating-linear-gradient(90deg, var(--vp-primaer) 0 5px, transparent 5px 9px); }
    .lg.ist { height: 2px; background: var(--vp-text); }
    .lg.spanne { background: var(--vp-primaer-hell); }
    .tabelle-scroll { overflow-x: auto; }
    tr.ueber td, tr.ueber th { background: var(--vp-warnung-hell); }
    td.geaendert { font-weight: 700; }
    .plan { width: 4.5rem; text-align: right; padding: .15rem .3rem; }
    .feldfehler { color: var(--vp-fehler); font-size: .8rem; }
    fieldset { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .4rem .7rem .6rem; margin: .4rem 0 .6rem; }
    legend { font-weight: 600; font-size: .9rem; padding: 0 .3rem; }
  `],
})
export class PrognoseComponent implements OnInit {
  private api = inject(ServicecenterApi);
  private ui = inject(UiService);
  private cdr = inject(ChangeDetectorRef);

  readonly p = signal<Prognose | null>(null);
  readonly fehler = signal('');
  readonly arbeitet = signal(false);
  readonly modus = signal<Modus>('');
  readonly f = signal<Record<string, string>>({});
  readonly anMeldung = signal('');
  grund = '';
  plan: Record<string, number> = {};
  a: Planungsannahmen = { nachbearbeitungSek: 60, spitzenstundeProzent: 14, produktiveStunden: 6, abwesenheitProzent: 12, auslastungProzent: 85, bearbeitungMin: {} };

  readonly B = 1100;
  readonly H = 260;
  readonly H2 = 160;
  readonly L = 36;
  readonly wochentage = ['Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.'];

  readonly summe = computed(() => (this.p()?.tage ?? []).reduce((s, t) => s + t.gesamt, 0));
  readonly schnitt = computed(() => { const t = this.p()?.tage ?? []; return t.length ? Math.round(this.summe() / t.length) : 0; });
  readonly maxBedarf = computed(() => Math.max(0, ...(this.p()?.tage ?? []).map(t => t.personen)));
  readonly kanalzeilen = computed(() => { const p = this.p(); return p ? [...p.kanaele, p.gesamtErklaerung] : []; });
  readonly bearbeitungKanaele = computed(() => Object.entries(this.p()?.bearbeitungKanaele ?? {}));

  private readonly hoechst = computed(() => {
    const t = this.p()?.tage ?? [];
    const m = Math.max(1, ...t.map(x => x.oben));
    const schritt = m > 400 ? 100 : m > 150 ? 50 : 20;
    return Math.ceil(m / schritt) * schritt;
  });
  private x(i: number, n: number) { return this.L + 8 + (n <= 1 ? 0 : i * (this.B - this.L - 16) / (n - 1)); }
  private y(w: number) { return 8 + (this.H - 28) * (1 - w / this.hoechst()); }
  readonly gitter = computed(() => { const h = this.hoechst(); return [0, h / 2, h].map(w => ({ wert: w, y: this.y(w) })); });
  readonly linie = computed(() => { const t = this.p()?.tage ?? []; return t.map((d, i) => `${this.x(i, t.length)},${this.y(d.gesamt)}`).join(' '); });
  readonly spannePfad = computed(() => {
    const t = this.p()?.tage ?? [];
    if (!t.length) return '';
    const oben = t.map((d, i) => `${this.x(i, t.length)},${this.y(d.oben)}`);
    const unten = t.map((d, i) => `${this.x(i, t.length)},${this.y(d.unten)}`).reverse();
    return 'M' + oben.join(' L') + ' L' + unten.join(' L') + ' Z';
  });
  readonly punkte = computed(() => {
    const t = this.p()?.tage ?? [];
    const w = t.length > 1 ? (this.B - this.L - 16) / (t.length - 1) : 40;
    return t.map((d, i) => ({ tag: d.tag, x: this.x(i, t.length), y: this.y(d.gesamt), w,
      titel: `${d.wochentag} ${this.datum(d.tag)}: ${d.gesamt} Kontakte (${d.unten}–${d.oben}), Bedarf ${d.personen} Personen` }));
  });
  readonly beschriftung = computed(() => {
    const t = this.p()?.tage ?? [];
    return t.map((d, i) => ({ tag: d.tag, x: this.x(i, t.length), text: this.datum(d.tag).slice(0, 6) })).filter((_, i) => t[i].wochentag.startsWith('Mo') || i === 0);
  });
  private readonly rbHoechst = computed(() => Math.max(1, ...(this.p()?.rueckblick ?? []).flatMap(r => [r.ist, r.prognose])) * 1.1);
  rbLinie(feld: 'ist' | 'prognose') {
    const r = this.p()?.rueckblick ?? [];
    return r.map((d, i) => `${this.x(i, r.length)},${8 + (this.H2 - 16) * (1 - d[feld] / this.rbHoechst())}`).join(' ');
  }
  readonly rbPunkte = computed(() => {
    const r = this.p()?.rueckblick ?? [];
    const w = r.length > 1 ? (this.B - this.L - 16) / (r.length - 1) : 40;
    return r.map((d, i) => ({ tag: d.tag, x: this.x(i, r.length), w, titel: `${this.datum(d.tag)}: Prognose ${d.prognose}, Ist ${d.ist}` }));
  });

  ngOnInit() {
    this.laden();
  }

  private datum(iso: string) {
    const [j, m, t] = iso.split('-');
    return `${t}.${m}.${j}`;
  }

  gross(s: string) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }

  komma(x: number) {
    return (Math.round(x * 10) / 10).toLocaleString('de-DE');
  }

  vorzeichen(x: number) {
    return (x > 0 ? '+' : x < 0 ? '−' : '±') + this.komma(Math.abs(x));
  }

  faktor(f?: number) {
    if (f === undefined) return '–';
    const p = Math.round((f - 1) * 100);
    return (p > 0 ? '+' : p < 0 ? '−' : '±') + Math.abs(p) + ' %';
  }

  private setzen(p: Prognose) {
    this.p.set(p);
    this.a = { ...p.annahmen, bearbeitungMin: { ...p.annahmen.bearbeitungMin } };
    this.plan = {};
    for (const t of p.tage) this.plan[t.tag] = p.planung?.personen?.[t.tag] ?? t.personen;
    this.cdr.markForCheck();
  }

  async laden() {
    try {
      this.setzen(await this.api.prognose());
      this.fehler.set('');
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  modusWaehlen(m: Modus) {
    this.modus.set(this.modus() === m ? '' : m);
    this.f.set({});
    this.grund = '';
    const p = this.p();
    if (p) for (const t of p.tage) this.plan[t.tag] = t.personen;
    this.cdr.markForCheck();
    if (this.modus()) setTimeout(() => document.getElementById(this.modus() === 'AENDERN' && p?.tage.length ? 'pg-plan-' + p.tage[0].tag : 'pg-grund')?.focus());
  }

  async entscheiden(entscheidung: 'UEBERNOMMEN' | 'GEAENDERT' | 'ABGELEHNT') {
    const p = this.p();
    if (!p) return;
    this.f.set({});
    this.arbeitet.set(true);
    try {
      const tage: Record<string, number> = {};
      if (entscheidung === 'GEAENDERT') {
        for (const t of p.tage) { const w = Number(this.plan[t.tag]); if (w !== t.personen) tage[t.tag] = w; }
      }
      const neu = await this.api.prognoseEntscheiden({ entscheidung, tage: entscheidung === 'GEAENDERT' ? tage : undefined, grund: this.grund || undefined });
      this.modus.set('');
      this.grund = '';
      this.setzen(neu);
      this.ui.erfolg(entscheidung === 'ABGELEHNT' ? 'Die Prognose ist abgelehnt.' : entscheidung === 'GEAENDERT' ? 'Der geänderte Bedarf ist als Personalplanung übernommen.'
        : 'Die Prognose ist als Personalplanung übernommen.');
      setTimeout(() => document.getElementById('pg-planung')?.focus());
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.ui.fehler(x.text);
      if (x.felder['grund']) setTimeout(() => document.getElementById('pg-grund')?.focus());
    } finally {
      this.arbeitet.set(false);
      this.cdr.markForCheck();
    }
  }

  async annahmenSpeichern() {
    this.f.set({});
    this.anMeldung.set('');
    this.arbeitet.set(true);
    try {
      const { geaendert: _, ...werte } = this.a;
      const zahlen = Object.fromEntries(Object.entries(werte).map(([k, v]) => [k, k === 'bearbeitungMin' ? v : Number(v)])) as Partial<Planungsannahmen>;
      zahlen.bearbeitungMin = Object.fromEntries(Object.entries(this.a.bearbeitungMin).map(([k, v]) => [k, Number(v)]));
      this.setzen(await this.api.annahmenSetzen(zahlen));
      this.ui.erfolg('Die Planungsannahmen sind gespeichert; die Prognose ist neu berechnet.');
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.anMeldung.set(x.text);
    } finally {
      this.arbeitet.set(false);
      this.cdr.markForCheck();
    }
  }
}

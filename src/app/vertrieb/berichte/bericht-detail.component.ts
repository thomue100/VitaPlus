import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { speichern } from '../verguetung/verguetung-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Abfrage, achsText, Auswertung, BerichteApi, Katalog, saeulen, Stand, veraenderung, wertText, Zeile } from './berichte-api.service';

/**
 * Ein Standardbericht (Modul 9): Zeitraum, Filter (Organisation und Merkmale), Kennzahlen mit Vergleich zum Vorzeitraum, Zeitreihe der
 * Hauptkennzahl, Aufschlüsselung mit Drill-down bis zum Aggregat, CSV-Export und Berichtsabo. Mit {@code ?stand=} ein abgelegter Stand
 * (nur lesen). Der Zustand steht in der Adresse, damit Zurück und Lesezeichen funktionieren.
 */
@Component({
  selector: 'vs-bericht-detail',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="zurueck"><a routerLink="/vertrieb/berichte" [queryParams]="standId() ? { ansicht: 'ABLAGE' } : { ansicht: 'BERICHTE' }"><vp-symbol name="chevron-left" [groesse]="14" /> {{ standId() ? 'Ablage' : 'Alle Berichte' }}</a></p>
    @if (fehler()) { <div class="hinweis fehler" role="alert" id="bd-fehler">{{ fehler() }}</div> }

    @if (a(); as a) {
      <div class="vs-seitenkopf">
        <div>
          <h1>{{ a.bericht.titel }}</h1>
          <p class="leise klein unterzeile">{{ a.bericht.bereich }} · {{ a.bericht.beschreibung }}</p>
        </div>
        @if (!standId()) {
          <div class="rechts aktionen">
            <button type="button" class="btn klein" id="bd-export" (click)="exportieren()" [disabled]="arbeitet()"><vp-symbol name="download" [groesse]="15" /> CSV-Export</button>
            <button type="button" class="btn klein" id="bd-abo-oeffnen" (click)="aboOffen.set(!aboOffen())" [attr.aria-expanded]="aboOffen()"><vp-symbol name="bell" [groesse]="15" /> Berichtsabo</button>
          </div>
        } @else {
          <div class="rechts aktionen">
            <button type="button" class="btn klein" id="bd-stand-export" (click)="standExportieren()" [disabled]="arbeitet()"><vp-symbol name="download" [groesse]="15" /> CSV-Export</button>
          </div>
        }
      </div>

      @if (stand(); as s) {
        <div class="hinweis-dv" id="bd-stand-hinweis" role="note">
          Abgelegter Stand aus dem Berichtsabo ({{ s.rhythmusText }}), erstellt am {{ s.erstellt | datum:true }}. Die Zahlen bleiben so, wie sie zu diesem Zeitpunkt waren.
        </div>
      }

      @if (aboOffen() && !standId()) {
        <form class="vs-box formular-dicht abo" id="bd-abo" (submit)="$event.preventDefault(); aboAnlegen()" aria-label="Berichtsabo anlegen">
          <p class="klein">Der Bericht wird mit den aktuellen Filtern regelmäßig erstellt und in Ihrer Ablage in VitaSale abgelegt. Sie erhalten eine E-Mail ohne Zahlen.</p>
          <div class="feld"><label for="bd-rhythmus">Rhythmus</label>
            <select id="bd-rhythmus" name="rhythmus" [(ngModel)]="rhythmus">
              @for (r of rhythmen(); track r[0]) { <option [value]="r[0]">{{ r[1] }}</option> }
            </select></div>
          <button type="submit" class="btn primaer klein" [disabled]="arbeitet()">Abo anlegen</button>
        </form>
      }

      @if (!standId()) {
        <form class="vs-box formular-dicht steuerung" (submit)="$event.preventDefault(); anwenden()" aria-label="Zeitraum und Filter">
          <div class="feld"><label for="bd-zeitraum">Zeitraum</label>
            <select id="bd-zeitraum" name="zeitraum" [(ngModel)]="zeitraum" (ngModelChange)="zeitraumGewaehlt()">
              @for (z of zeitraeume(); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }
            </select></div>
          @if (zeitraum === 'FREI') {
            <div class="feld"><label for="bd-von">Von</label><input id="bd-von" name="von" type="date" [(ngModel)]="von" [attr.aria-invalid]="feldfehler()['von'] ? true : null" [attr.aria-describedby]="feldfehler()['von'] ? 'bd-von-fehler' : null" /></div>
            <div class="feld"><label for="bd-bis">Bis</label><input id="bd-bis" name="bis" type="date" [(ngModel)]="bis" [attr.max]="heute()" [attr.aria-invalid]="feldfehler()['bis'] ? true : null" [attr.aria-describedby]="feldfehler()['bis'] ? 'bd-bis-fehler' : null" /></div>
            <button type="submit" class="btn primaer klein">Anzeigen</button>
          }
          @for (m of a.bericht.merkmale; track m.code) {
            @if (!filter()[m.code]) {
              <div class="feld"><label [for]="'bd-f-' + m.code">{{ m.titel }}@if (m.organisation) { <span class="org">Organisation</span> }</label>
                <select [id]="'bd-f-' + m.code" [name]="'f-' + m.code" [ngModel]="''" (ngModelChange)="filtern(m.code, $event)">
                  <option value="">Alle</option>
                  @for (w of a.filterwerte[m.code] ?? []; track w) { <option [value]="w">{{ w }}</option> }
                </select></div>
            }
          }
          @if (feldfehler()['von'] || feldfehler()['bis']) {
            <p class="feldfehler" [id]="feldfehler()['von'] ? 'bd-von-fehler' : 'bd-bis-fehler'">{{ feldfehler()['von'] || feldfehler()['bis'] }}</p>
          }
        </form>
      }

      <p class="leise klein" id="bd-zeitraum">
        {{ a.zeitraum.text }} · Vergleich: {{ a.zeitraum.vorherText }} · Stand {{ a.stand | datum:true }}
      </p>
      @if (filterListe().length) {
        <ul class="chips" id="bd-filter" aria-label="Aktive Filter">
          @for (f of filterListe(); track f.code) {
            <li><span>{{ f.titel }}: <strong>{{ f.wert }}</strong></span>
              @if (!standId()) { <button type="button" class="chip-x" (click)="filterEntfernen(f.code)" [attr.aria-label]="'Filter ' + f.titel + ' entfernen'"><vp-symbol name="x" [groesse]="13" /></button> }
            </li>
          }
        </ul>
      }

      <div class="kacheln" id="bd-kennzahlen">
        @for (k of a.kennzahlen; track k.code) {
          <div class="kachel" [attr.data-kennzahl]="k.code">
            <p class="titel">{{ k.titel }}</p>
            <p class="wert" [class.ohne]="k.wert == null">{{ wert(k, k.einheit) }}</p>
            <p class="unter">
              @if (delta(k); as d) { <span [class]="'delta ' + d.richtung">{{ d.text }}</span> ggü. Vorzeitraum }
              @else if (k.grund === 'KLEINZAHL') { weniger als 5 Fälle }
              @else if (k.grund === 'MINDEST') { zu wenige Fälle für eine Quote }
              @else if (k.grund === 'NICHT_ANWENDBAR') { mit diesem Filter nicht auswertbar }
              @else { kein Vergleich }
            </p>
          </div>
        }
      </div>

      <section class="vs-box" aria-labelledby="bd-verlauf-titel">
        <h2 id="bd-verlauf-titel">{{ a.zeitreihe.titel }} je {{ rasterText() }}</h2>
        @if (diagramm(); as d) {
          <svg class="diagramm" [attr.viewBox]="'0 0 ' + B + ' ' + H" role="img" [attr.aria-label]="a.zeitreihe.titel + ' je ' + rasterText() + '. Werte in der Tabelle darunter.'">
            @for (g of d.gitter; track $index) {
              <line class="gitter" [attr.x1]="L" [attr.x2]="B" [attr.y1]="g.y" [attr.y2]="g.y" />
              <text class="achse" [attr.x]="L - 6" [attr.y]="g.y + 4" text-anchor="end">{{ achse(g.wert) }}</text>
            }
            @for (s of d.saeulen; track s.p.von) {
              <g class="punkt">
                <rect class="treffer" [attr.x]="s.x - 3" y="0" [attr.width]="s.w + 6" [attr.height]="H - 18"><title>{{ s.p.label }}: {{ wert(s.p, a.zeitreihe.einheit) }}</title></rect>
                @if (s.leer) {
                  <rect class="leer" [attr.x]="s.x" [attr.y]="d.null - 3" [attr.width]="s.w" height="3" rx="1"><title>{{ s.p.label }}: {{ wert(s.p, a.zeitreihe.einheit) }}</title></rect>
                } @else {
                  <rect class="s1" [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" rx="3"><title>{{ s.p.label }}: {{ wert(s.p, a.zeitreihe.einheit) }}</title></rect>
                }
                @if (s.beschriften) { <text class="achse" [attr.x]="s.x + s.w / 2" [attr.y]="H - 4" text-anchor="middle">{{ s.p.label }}</text> }
              </g>
            }
          </svg>
          @if (hatLeere()) { <p class="leise klein">Flache graue Marken: weniger als 5 Fälle oder kein Wert.</p> }
        }
        <details>
          <summary>Werte als Tabelle</summary>
          <table class="tabelle vs-tabelle" id="bd-zeitreihe">
            <caption class="sr-only">{{ a.zeitreihe.titel }} je {{ rasterText() }}</caption>
            <thead><tr><th scope="col">{{ rasterSpalte() }}</th><th scope="col">Zeitraum</th><th scope="col" class="zahl">{{ a.zeitreihe.titel }}</th></tr></thead>
            <tbody>@for (p of a.zeitreihe.punkte; track p.von) {
              <tr><th scope="row">{{ p.label }}</th><td>{{ p.von | datum }}@if (p.bis !== p.von) { – {{ p.bis | datum }} }</td><td class="zahl">{{ wert(p, a.zeitreihe.einheit) }}</td></tr>
            }</tbody>
          </table>
        </details>
      </section>

      @if (a.aufschluesselung; as au) {
        <section class="vs-box" aria-labelledby="bd-auf-titel">
          <div class="auf-kopf">
            <h2 id="bd-auf-titel">Nach {{ au.titel }}</h2>
            @if (!standId() && nachOptionen().length > 1) {
              <div class="feld inline"><label for="bd-nach">Aufschlüsseln nach</label>
                <select id="bd-nach" name="nach" [ngModel]="au.merkmal" (ngModelChange)="nachWaehlen($event)">
                  @for (m of nachOptionen(); track m.code) { <option [value]="m.code">{{ m.titel }}</option> }
                </select></div>
            }
          </div>
          <div class="tabellen-rahmen">
            <table class="tabelle vs-tabelle" id="bd-aufschluesselung">
              <caption class="sr-only">{{ a.bericht.titel }} nach {{ au.titel }}</caption>
              <thead><tr>
                <th scope="col">{{ au.titel }}</th>
                @for (k of a.kennzahlen; track k.code) { <th scope="col" class="zahl">{{ k.titel }}</th> }
                @if (au.anteilVon) { <th scope="col" class="zahl">Anteil</th> }
                @if (!standId() && au.weiter) { <th scope="col"><span class="sr-only">Aktion</span></th> }
              </tr></thead>
              <tbody>
                @for (z of au.zeilen; track z.wert) {
                  <tr [class.ausgeblendet]="z.ausgeblendet">
                    <th scope="row">{{ z.wert }}
                      @if (z.anteil != null) { <span class="mini" aria-hidden="true"><span [style.width.%]="z.anteil"></span></span> }
                    </th>
                    @for (k of a.kennzahlen; track k.code) { <td class="zahl" [class.leise]="z.werte[k.code]?.wert == null">{{ wert(z.werte[k.code], k.einheit) }}</td> }
                    @if (au.anteilVon) { <td class="zahl">{{ z.anteil == null ? '–' : anteilText(z.anteil) }}</td> }
                    @if (!standId() && au.weiter) {
                      <td class="aktion">@if (!z.ausgeblendet) {
                        <button type="button" class="btn klein link" (click)="drill(au.merkmal, z)" [attr.aria-label]="z.wert + ': nach ' + titelVon(au.weiter) + ' aufschlüsseln'">Nach {{ titelVon(au.weiter) }} <vp-symbol name="chevron-right" [groesse]="13" /></button>
                      }</td>
                    }
                  </tr>
                } @empty { <tr><td [attr.colspan]="a.kennzahlen.length + 3" class="leise">Keine Werte im Zeitraum.</td></tr> }
              </tbody>
            </table>
          </div>
          <p class="leise klein">„&lt; 5“: weniger als 5 Fälle – zum Schutz einzelner Personen ausgeblendet. „–“: nicht auswertbar. Gesamtwerte oben sind genau.</p>
        </section>
      }

      @if (a.hinweise.length) {
        <ul class="hinweise klein" id="bd-hinweise">@for (h of a.hinweise; track $index) { <li>{{ h }}</li> }</ul>
      }
    } @else if (!fehler()) { <p class="leise" role="status">Bericht wird geladen …</p> }
  `,
  styles: [VS_STIL, SERVICECENTER_STIL, `
    .zurueck { margin: 0 0 .5rem; }
    .zurueck a { display: inline-flex; align-items: center; gap: .3rem; }
    .unterzeile { margin: .15rem 0 0; max-width: 60rem; }
    .aktionen { display: flex; gap: .4rem; flex-wrap: wrap; }
    .steuerung { display: flex; flex-wrap: wrap; gap: .75rem; align-items: flex-end; }
    .steuerung .feld { margin: 0; min-width: 10rem; }
    .steuerung .feldfehler { flex-basis: 100%; margin: 0; }
    .abo { display: flex; flex-wrap: wrap; gap: .75rem; align-items: flex-end; }
    .abo p { flex-basis: 100%; margin: 0; }
    .abo .feld { margin: 0; }
    .org { font-weight: 400; font-size: .72rem; color: var(--vp-text-leise); margin-left: .3rem; }
    .chips { list-style: none; display: flex; flex-wrap: wrap; gap: .4rem; padding: 0; margin: 0 0 .75rem; }
    .chips li { display: inline-flex; align-items: center; gap: .25rem; background: var(--vp-primaer-hell); border-radius: 999px; padding: .2rem .3rem .2rem .7rem; font-size: .85rem; }
    .chip-x { border: 0; background: transparent; cursor: pointer; display: inline-flex; padding: .2rem; border-radius: 50%; color: inherit; }
    .chip-x:hover, .chip-x:focus-visible { background: var(--vp-flaeche); }
    .kachel .wert.ohne { color: var(--vp-text-leise); font-size: 1.1rem; }
    .kacheln { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
    .kachel .unter { display: block; }
    .delta { font-weight: 600; white-space: nowrap; }
    .delta.hoch, .delta.runter, .delta.gleich { color: var(--vp-text); }
    .diagramm { width: 100%; height: auto; display: block; }
    .diagramm .gitter { stroke: var(--vp-rand); stroke-width: 1; }
    .diagramm .achse { font-size: 11px; fill: var(--vp-text-leise); }
    .diagramm .s1 { fill: #257de0; }
    .diagramm .leer { fill: #9aa5b1; }
    .diagramm .treffer { fill: transparent; }
    .diagramm .punkt:hover .s1 { fill: #1b64b8; }
    details { margin-top: .5rem; }
    .auf-kopf { display: flex; flex-wrap: wrap; gap: .75rem; align-items: flex-end; justify-content: space-between; margin-bottom: .4rem; }
    .auf-kopf h2 { margin: 0; }
    .feld.inline { margin: 0; }
    .tabellen-rahmen { overflow-x: auto; }
    .mini { display: block; height: 4px; background: var(--vp-hintergrund); border-radius: 2px; margin-top: .2rem; max-width: 12rem; }
    .mini span { display: block; height: 100%; background: #257de0; border-radius: 2px; }
    tr.ausgeblendet th { color: var(--vp-text-leise); }
    td.aktion { text-align: right; white-space: nowrap; }
    .btn.link { background: transparent; border-color: transparent; color: var(--vp-primaer-dunkel); text-decoration: underline; }
    .hinweise { padding-left: 1.1rem; color: var(--vp-text-leise); }
  `],
})
export class BerichtDetailComponent implements OnInit {
  private api = inject(BerichteApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ui = inject(UiService);

  readonly a = signal<Auswertung | null>(null);
  readonly stand = signal<Stand | null>(null);
  readonly katalog = signal<Katalog | null>(null);
  readonly fehler = signal('');
  readonly feldfehler = signal<Record<string, string>>({});
  readonly arbeitet = signal(false);
  readonly aboOffen = signal(false);
  readonly standId = signal('');
  readonly filter = signal<Record<string, string>>({});
  private code = '';
  private nach = '';
  zeitraum = 'LETZTE_30';
  von = '';
  bis = '';
  rhythmus = 'MONATLICH';

  readonly B = 1100;
  readonly H = 220;
  readonly L = 52;

  readonly zeitraeume = computed(() => Object.entries(this.katalog()?.zeitraeume ?? {}));
  readonly rhythmen = computed(() => Object.entries(this.katalog()?.rhythmen ?? {}));
  readonly heute = computed(() => this.katalog()?.heute ?? '');
  readonly filterListe = computed(() => {
    const a = this.a();
    return Object.entries(a?.filter ?? {}).map(([code, wert]) => ({ code, wert, titel: a?.bericht.merkmale.find(m => m.code === code)?.titel ?? code }));
  });
  readonly nachOptionen = computed(() => (this.a()?.bericht.merkmale ?? []).filter(m => !this.a()?.filter[m.code]));
  readonly diagramm = computed(() => {
    const a = this.a();
    return a ? saeulen(a.zeitreihe.punkte, this.B, this.H, this.L, 8, 20) : null;
  });
  readonly hatLeere = computed(() => (this.a()?.zeitreihe.punkte ?? []).some(p => p.wert == null));
  readonly rasterText = computed(() => ({ TAG: 'Tag', WOCHE: 'Woche', MONAT: 'Monat' })[this.a()?.zeitreihe.raster ?? 'MONAT']);
  readonly rasterSpalte = computed(() => ({ TAG: 'Tag', WOCHE: 'Kalenderwoche', MONAT: 'Monat' })[this.a()?.zeitreihe.raster ?? 'MONAT']);

  readonly wert = wertText;
  readonly delta = veraenderung;

  achse(x: number) {
    return achsText(x, this.a()?.zeitreihe.einheit ?? 'ANZAHL');
  }

  anteilText(x: number) {
    return new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(x) + ' %';
  }

  titelVon(code: string) {
    return this.a()?.bericht.merkmale.find(m => m.code === code)?.titel ?? code;
  }

  ngOnInit() {
    this.api.katalog().then(k => this.katalog.set(k)).catch(() => undefined);
    this.route.paramMap.subscribe(p => { this.code = p.get('code') ?? ''; });
    this.route.queryParamMap.subscribe(q => {
      this.standId.set(q.get('stand') ?? '');
      this.zeitraum = q.get('zeitraum') ?? 'LETZTE_30';
      this.von = q.get('von') ?? '';
      this.bis = q.get('bis') ?? '';
      this.nach = q.get('nach') ?? '';
      const f: Record<string, string> = {};
      for (const x of q.getAll('filter')) { const i = x.indexOf(':'); if (i > 0) f[x.slice(0, i)] = x.slice(i + 1); }
      this.filter.set(f);
      this.laden();
    });
  }

  private abfrage(): Abfrage {
    return { zeitraum: this.zeitraum, von: this.von, bis: this.bis, filter: this.filter(), nach: this.nach || undefined };
  }

  async laden() {
    this.feldfehler.set({});
    try {
      if (this.standId()) {
        const s = await this.api.stand(this.standId());
        this.stand.set(s);
        this.a.set(s.ergebnis ?? null);
      } else {
        this.stand.set(null);
        this.a.set(await this.api.auswertung(this.code, this.abfrage()));
      }
      this.fehler.set('');
    } catch (e) {
      const f = fehlerAus(e);
      if (f.feld === 'von' || f.feld === 'bis') this.feldfehler.set({ [f.feld]: f.text });
      else this.fehler.set(f.text);
    }
  }

  /** Zustand in die Adresse schreiben; das Laden folgt aus queryParamMap */
  private navigieren(aenderung: { filter?: Record<string, string>; nach?: string }) {
    const filter = aenderung.filter ?? this.filter();
    const nach = aenderung.nach ?? this.nach;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        zeitraum: this.zeitraum, von: this.zeitraum === 'FREI' ? this.von : null, bis: this.zeitraum === 'FREI' ? this.bis : null,
        filter: Object.entries(filter).map(([k, v]) => `${k}:${v}`), nach: nach || null,
      },
    });
  }

  zeitraumGewaehlt() {
    if (this.zeitraum === 'FREI') {
      const a = this.a();
      if (!this.von && a) { this.von = a.zeitraum.von; this.bis = a.zeitraum.bis; }
      return;
    }
    this.navigieren({});
  }

  anwenden() {
    if (this.zeitraum === 'FREI' && (!this.von || !this.bis)) {
      this.feldfehler.set({ [this.von ? 'bis' : 'von']: 'Bitte geben Sie Beginn und Ende des Zeitraums an.' });
      return;
    }
    this.navigieren({});
  }

  filtern(merkmal: string, wert: string) {
    if (!wert) return;
    this.navigieren({ filter: { ...this.filter(), [merkmal]: wert }, nach: this.nach === merkmal ? '' : this.nach });
  }

  filterEntfernen(merkmal: string) {
    const f = { ...this.filter() };
    delete f[merkmal];
    this.navigieren({ filter: f });
  }

  nachWaehlen(merkmal: string) {
    this.navigieren({ nach: merkmal });
  }

  /** Drill-down: Zeile als Filter, nach dem nächsten Merkmal aufschlüsseln – endet beim Aggregat */
  drill(merkmal: string, z: Zeile) {
    const weiter = this.a()?.aufschluesselung?.weiter ?? '';
    this.navigieren({ filter: { ...this.filter(), [merkmal]: z.wert }, nach: weiter });
  }

  async exportieren() {
    this.arbeitet.set(true);
    try {
      const a = this.a();
      speichern(await this.api.export(this.code, this.abfrage()), `bericht-${this.code.toLowerCase()}-${a?.zeitraum.von}-${a?.zeitraum.bis}.csv`);
      this.ui.erfolg('Der Bericht wurde als CSV-Datei exportiert. Der Export ist im Protokoll vermerkt.');
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async standExportieren() {
    this.arbeitet.set(true);
    try {
      const s = this.stand();
      speichern(await this.api.standExport(this.standId()), `bericht-${(s?.bericht ?? '').toLowerCase()}-${s?.von}-${s?.bis}.csv`);
      this.ui.erfolg('Der abgelegte Bericht wurde als CSV-Datei exportiert.');
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async aboAnlegen() {
    this.arbeitet.set(true);
    try {
      const abo = await this.api.aboAnlegen({ bericht: this.code, rhythmus: this.rhythmus, filter: this.filter() });
      this.aboOffen.set(false);
      this.ui.erfolg(`Berichtsabo angelegt: ${abo.rhythmusText}. Der erste Stand wird am ${abo.naechsterLauf.split('-').reverse().join('.')} abgelegt.`);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

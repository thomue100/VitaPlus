import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Dashboard, dauerText, prozentText, SERVICECENTER_STIL, ServicecenterApi, Servicecenteruebersicht, Zeitraum, Ziele } from './servicecenter-api.service';

const KANAL_TEXT: Record<string, string> = { TELEFON: 'Telefon', EMAIL: 'E-Mail', WEBSITE: 'Website', LIVECHAT: 'Livechat', VIDEO: 'Video',
  DIGITALER_POSTEINGANG: 'Digitaler Posteingang', GESCHAEFTSSTELLE: 'Geschäftsstelle', BRIEF: 'Brief', APP: 'App' };

/** Service-Dashboard (Pflichtenheft 6.3): Kennzahlen im Zeitraum, Livestand der Warteschlangen, Vorgänge, Verlauf und Teamwerte. */
@Component({
  selector: 'vs-sc-dashboard',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="kopfzeile">
      <div class="zeitraum" role="group" aria-label="Zeitraum">
        @for (z of zeitraeume; track z[0]) {
          <button type="button" class="btn klein" [class.primaer]="zeitraum() === z[0]" [attr.aria-pressed]="zeitraum() === z[0]" (click)="waehlen(z[0])">{{ z[1] }}</button>
        }
      </div>
      @if (d(); as d) { <span class="leise klein" role="status">{{ d.von | datum }}@if (d.von !== d.bis) { – {{ d.bis | datum }} } · Ziel Service-Level {{ d.ziele.slProzent }} % in {{ d.ziele.slSekunden }} s</span> }
      <button type="button" class="btn klein rechts" (click)="laden()" [disabled]="laedt()"><vp-symbol name="refresh-cw" [groesse]="15" /> Aktualisieren</button>
    </div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (d(); as d) {
      <section aria-labelledby="kz-titel">
        <h2 id="kz-titel" class="sr-only">Kennzahlen {{ d.zeitraumText }}</h2>
        <div class="kacheln" id="kennzahlen">
          <div class="kachel"><p class="titel">Eingehende Kontakte</p><p class="wert">{{ d.kennzahlen.eingegangen }}</p><p class="unter">davon {{ d.kennzahlen.anrufe }} Anrufe</p></div>
          <div class="kachel"><p class="titel">Bearbeitete Kontakte</p><p class="wert">{{ d.kennzahlen.bearbeitet }}</p><p class="unter">abgeschlossen</p></div>
          <div class="kachel"><p class="titel">Ø Bearbeitungszeit</p><p class="wert">{{ dauer(d.kennzahlen.bearbeitungszeitSek) }}</p><p class="unter">je Gespräch</p></div>
          <div class="kachel"><p class="titel">Ø Wartezeit</p><p class="wert">{{ dauer(d.kennzahlen.wartezeitSek) }}</p><p class="unter">längste {{ dauer(d.kennzahlen.wartezeitMaxSek) }}</p></div>
          <div class="kachel" id="k-sl"><p class="titel">Service-Level</p><p class="wert">{{ prozent(d.kennzahlen.servicelevel) }}</p>
            <p class="unter">@if (d.kennzahlen.servicelevel === null) { keine Anrufe } @else if (d.kennzahlen.servicelevelErfuellt) {
              <span class="ziel-ok"><vp-symbol name="check" [groesse]="13" /> Ziel {{ d.ziele.slProzent }} % erreicht</span> } @else {
              <span class="ziel-nein"><vp-symbol name="triangle-alert" [groesse]="13" /> unter Ziel {{ d.ziele.slProzent }} %</span> }</p></div>
          <div class="kachel" id="k-fcr"><p class="titel">Erstlösungsquote</p><p class="wert">{{ prozent(d.kennzahlen.erstloesungsquote) }}</p>
            <p class="unter">@if (d.kennzahlen.erstloesungsquote === null) { nichts kategorisiert } @else if (d.kennzahlen.erstloesungErfuellt) {
              <span class="ziel-ok"><vp-symbol name="check" [groesse]="13" /> Ziel {{ d.ziele.erstloesungZiel }} % erreicht</span> } @else {
              <span class="ziel-nein"><vp-symbol name="triangle-alert" [groesse]="13" /> unter Ziel {{ d.ziele.erstloesungZiel }} %</span> }</p></div>
          <div class="kachel"><p class="titel">Wiederkontaktquote</p><p class="wert">{{ prozent(d.kennzahlen.wiederkontaktquote) }}</p><p class="unter">erneut binnen {{ d.ziele.wiederkontaktTage }} Tagen</p></div>
          <div class="kachel"><p class="titel">Offene Vorgänge</p><p class="wert">{{ d.vorgaenge.offen }}</p><p class="unter">{{ d.vorgaenge.unzugewiesen }} nicht zugewiesen</p></div>
          <div class="kachel" [class.alarm]="d.vorgaenge.ueberfaellig > 0"><p class="titel">Fristüberschreitung</p><p class="wert">{{ d.vorgaenge.ueberfaellig }}</p>
            <p class="unter"><a routerLink="/vertrieb/vorgaenge" [queryParams]="{ ansicht: 'UEBERFAELLIG' }">Vorgänge ansehen</a></p></div>
        </div>
      </section>

      <div class="raster">
        <section class="vs-box" aria-labelledby="ws-titel">
          <h2 id="ws-titel">Warteschlangen jetzt</h2>
          <table class="vs-tabelle">
            <thead><tr><th scope="col">Warteschlange</th><th scope="col" class="zahl">Wartend</th><th scope="col" class="zahl">Längste Wartezeit</th><th scope="col" class="zahl">Verfügbar</th></tr></thead>
            <tbody>
              @for (w of d.warteschlangen; track w.code) {
                <tr><th scope="row">{{ w.text }}</th><td class="zahl" [class.rot]="w.wartend > 0 && w.verfuegbar === 0">{{ w.wartend }}</td>
                  <td class="zahl">{{ w.wartend ? dauer(w.laengsteWartezeitSek) : '–' }}</td><td class="zahl">{{ w.verfuegbar }}</td></tr>
              }
            </tbody>
          </table>
          <p class="leise klein anw">@for (a of anwesenheitListe(); track a[0]) { <span><span class="status-punkt" [class]="'status-punkt ' + a[0]" aria-hidden="true"></span>{{ a[1] }}: {{ a[2] }}</span> }</p>
        </section>
        <section class="vs-box" aria-labelledby="kanal-titel">
          <h2 id="kanal-titel">Eingänge nach Kanal</h2>
          @if (kanaele().length) {
            <ul class="kanalliste">
              @for (k of kanaele(); track k[0]) {
                <li><span class="name">{{ k[1] }}</span><span class="spur"><span class="fuellung" [style.width.%]="k[3]"></span></span><span class="zahl">{{ k[2] }}</span></li>
              }
            </ul>
          } @else { <p class="leise">Im Zeitraum sind keine Kontakte eingegangen.</p> }
        </section>
      </div>

      @if (d.verlauf.length > 1) {
        <section class="vs-box verlauf" aria-labelledby="vl-titel">
          <h2 id="vl-titel">Service-Level je Tag</h2>
          <svg [attr.viewBox]="'0 0 ' + breite + ' ' + hoehe" role="img" [attr.aria-label]="'Service-Level je Tag, ' + d.zeitraumText + '; Ziel ' + d.ziele.slProzent + ' %. Werte in der Tabelle darunter.'" preserveAspectRatio="none">
            @for (y of [0, 50, 100]; track y) { <line class="gitter" x1="0" [attr.x2]="breite" [attr.y1]="yPos(y)" [attr.y2]="yPos(y)" /> }
            @for (b of balken(); track b.tag) {
              <rect class="bar" [class.unter]="!b.ok" [attr.x]="b.x" [attr.y]="yPos(b.wert)" [attr.width]="b.w" [attr.height]="hoehe - 2 - yPos(b.wert)" rx="2"><title>{{ b.tag | datum }}: {{ b.wert }} %</title></rect>
            }
            <line class="ziel" x1="0" [attr.x2]="breite" [attr.y1]="yPos(d.ziele.slProzent)" [attr.y2]="yPos(d.ziele.slProzent)" />
          </svg>
          <p class="leise klein legende"><span class="lg bar"></span> Ziel erreicht <span class="lg bar unter"></span> unter Ziel <span class="lg ziel"></span> Ziel {{ d.ziele.slProzent }} % · Tage ohne Anrufe fehlen</p>
          <details><summary>Werte als Tabelle</summary>
            <table class="vs-tabelle">
              <thead><tr><th scope="col">Tag</th><th scope="col" class="zahl">Anrufe</th><th scope="col" class="zahl">Service-Level</th><th scope="col" class="zahl">Ø Wartezeit</th><th scope="col" class="zahl">Erstlösung</th><th scope="col" class="zahl">Wiederkontakt</th></tr></thead>
              <tbody>@for (v of d.verlauf; track v.tag) { @if (v.anrufe || v.eingegangen) {
                <tr><th scope="row">{{ v.tag | datum }}</th><td class="zahl">{{ v.anrufe }}</td><td class="zahl">{{ prozent(v.servicelevel) }}</td><td class="zahl">{{ dauer(v.wartezeitSek) }}</td>
                  <td class="zahl">{{ prozent(v.erstloesungsquote) }}</td><td class="zahl">{{ prozent(v.wiederkontaktquote) }}</td></tr> } }</tbody>
            </table>
          </details>
        </section>
      }

      <section class="vs-box" aria-labelledby="tm-titel">
        <h2 id="tm-titel">Teams</h2>
        <p class="leise klein">Zusammengefasste Werte der heutigen Teammitglieder, alphabetisch – keine Rangliste. Teams unter {{ u().grenzen.mindestTeamgroesse }} Mitgliedern zeigen keine Werte, weil sie Rückschlüsse auf Einzelne zuließen.</p>
        <table class="vs-tabelle" id="teamwerte">
          <thead><tr><th scope="col">Team</th><th scope="col">Standort</th><th scope="col" class="zahl">Mitglieder</th><th scope="col" class="zahl">Gespräche</th><th scope="col" class="zahl">Ø Bearbeitungszeit</th><th scope="col" class="zahl">Erstlösung</th></tr></thead>
          <tbody>
            @for (t of d.teams; track t.id) {
              <tr><th scope="row">{{ t.name }}</th><td>{{ t.standortText }}</td><td class="zahl">{{ t.mitglieder }}</td>
                @if (t.zuKlein) { <td colspan="3" class="leise">zu klein für Teamwerte</td> } @else {
                  <td class="zahl">{{ t.angenommen }}</td><td class="zahl">{{ dauer(t.bearbeitungszeitSek) }}</td><td class="zahl">{{ prozent(t.erstloesungsquote) }}</td> }</tr>
            } @empty { <tr><td colspan="6" class="leise">Es gibt noch keine Teams.</td></tr> }
          </tbody>
        </table>
      </section>
    }

    @if (u().rechte.zielePflegen) {
      <section class="vs-box ziele" aria-labelledby="zl-titel">
        <h2 id="zl-titel">Service-Level-Ziele</h2>
        <form class="formular-dicht" (submit)="$event.preventDefault(); zieleSpeichern()" aria-label="Service-Level-Ziele ändern">
          <div class="vier">
            <div class="feld"><label for="zl-sl">Service-Level-Ziel (%)</label><input id="zl-sl" name="slProzent" type="number" min="50" max="100" [(ngModel)]="ziele.slProzent" [attr.aria-invalid]="zFehler()['slProzent'] ? true : null" /></div>
            <div class="feld"><label for="zl-sek">angenommen binnen (Sekunden)</label><input id="zl-sek" name="slSekunden" type="number" min="5" max="120" [(ngModel)]="ziele.slSekunden" [attr.aria-invalid]="zFehler()['slSekunden'] ? true : null" /></div>
            <div class="feld"><label for="zl-fcr">Erstlösungsziel (%)</label><input id="zl-fcr" name="erstloesungZiel" type="number" min="30" max="100" [(ngModel)]="ziele.erstloesungZiel" [attr.aria-invalid]="zFehler()['erstloesungZiel'] ? true : null" /></div>
            <div class="feld"><label for="zl-wk">Wiederkontakt binnen (Tagen)</label><input id="zl-wk" name="wiederkontaktTage" type="number" min="1" max="30" [(ngModel)]="ziele.wiederkontaktTage" [attr.aria-invalid]="zFehler()['wiederkontaktTage'] ? true : null" /></div>
          </div>
          @if (zMeldung()) { <div class="hinweis fehler" role="alert">{{ zMeldung() }}</div> }
          <p class="leise klein">Gilt für neu festgeschriebene Tage und den laufenden Tag; bereits festgeschriebene Tageswerte bleiben unverändert.</p>
          <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Ziele speichern</button>
        </form>
      </section>
    }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, `
    .kopfzeile { display: flex; flex-wrap: wrap; gap: .5rem .75rem; align-items: center; margin-bottom: .75rem; }
    .kopfzeile .rechts { margin-left: auto; }
    .zeitraum { display: inline-flex; gap: .25rem; }
    .kachel.alarm { border-color: var(--vp-fehler); }
    .anw { display: flex; flex-wrap: wrap; gap: .25rem .9rem; margin: .5rem 0 0; }
    .kanalliste { list-style: none; margin: 0; padding: 0; display: grid; gap: .35rem; }
    .kanalliste li { display: grid; grid-template-columns: 10rem 1fr 3rem; gap: .5rem; align-items: center; font-size: .875rem; }
    .spur { background: var(--vp-hintergrund, #f1f4f6); border-radius: 4px; height: .7rem; overflow: hidden; }
    .fuellung { display: block; height: 100%; background: var(--vp-primaer); border-radius: 0 4px 4px 0; }
    .verlauf svg { width: 100%; height: 160px; display: block; }
    .gitter { stroke: var(--vp-rand); stroke-width: 1; vector-effect: non-scaling-stroke; }
    .bar { fill: var(--vp-primaer); }
    .bar.unter { fill: #c9a24a; }
    .bar:hover { opacity: .8; }
    .ziel { stroke: var(--vp-text); stroke-width: 2; stroke-dasharray: 6 4; vector-effect: non-scaling-stroke; }
    .legende { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; }
    .lg { display: inline-block; width: .8rem; height: .8rem; border-radius: 2px; }
    .lg.bar { background: var(--vp-primaer); } .lg.bar.unter { background: #c9a24a; }
    .lg.ziel { height: 0; border-top: 2px dashed var(--vp-text); border-radius: 0; }
    .vs-box + .vs-box, .raster + .vs-box { margin-top: .75rem; }
    .ziele { margin-top: .75rem; }
    .vier { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .5rem; }
    @media (max-width: 760px) { .vier { grid-template-columns: 1fr 1fr; } }
  `],
})
export class ServiceDashboardComponent implements OnInit {
  private api = inject(ServicecenterApi);
  private ui = inject(UiService);
  readonly u = input.required<Servicecenteruebersicht>();
  readonly zieleGeaendert = output<Servicecenteruebersicht>();

  readonly zeitraeume: [Zeitraum, string][] = [['HEUTE', 'Heute'], ['7', '7 Tage'], ['30', '30 Tage'], ['90', '90 Tage']];
  readonly zeitraum = signal<Zeitraum>('HEUTE');
  readonly d = signal<Dashboard | null>(null);
  readonly fehler = signal('');
  readonly laedt = signal(false);
  readonly arbeitet = signal(false);
  readonly zFehler = signal<Record<string, string>>({});
  readonly zMeldung = signal('');
  ziele: Ziele = { slProzent: 80, slSekunden: 20, erstloesungZiel: 70, wiederkontaktTage: 7 };

  readonly breite = 600;
  readonly hoehe = 160;
  readonly dauer = dauerText;
  readonly prozent = prozentText;

  readonly kanaele = computed(() => {
    const k = this.d()?.kennzahlen.kanaele ?? {};
    const max = Math.max(1, ...Object.values(k));
    return Object.entries(k).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).map(e => [e[0], KANAL_TEXT[e[0]] ?? e[0], e[1], Math.round(100 * e[1] / max)] as const);
  });
  readonly anwesenheitListe = computed(() => {
    const a = this.d()?.anwesenheit ?? {};
    return Object.entries(this.u().kataloge.anwesenheit).map(([c, t]) => [c, t, a[c] ?? 0] as const);
  });
  readonly balken = computed(() => {
    const d = this.d();
    if (!d) return [];
    const n = d.verlauf.length, schritt = this.breite / n, w = Math.max(2, schritt - 2);
    return d.verlauf.map((v, i) => ({ tag: v.tag, x: i * schritt + 1, w, wert: v.servicelevel ?? -1, ok: (v.servicelevel ?? 0) >= d.ziele.slProzent }))
      .filter(b => b.wert >= 0);
  });

  ngOnInit() {
    this.ziele = { ...this.u().ziele };
    this.laden();
  }

  yPos(p: number) { return 2 + (this.hoehe - 4) * (1 - p / 100); }

  waehlen(z: Zeitraum) {
    this.zeitraum.set(z);
    this.laden();
  }

  async laden() {
    this.laedt.set(true);
    try {
      this.d.set(await this.api.dashboard(this.zeitraum()));
      this.fehler.set('');
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    } finally {
      this.laedt.set(false);
    }
  }

  async zieleSpeichern() {
    this.arbeitet.set(true);
    this.zFehler.set({});
    this.zMeldung.set('');
    try {
      const u = await this.api.zieleSetzen({ ...this.ziele });
      this.zieleGeaendert.emit(u);
      this.ui.erfolg('Die Service-Level-Ziele sind gespeichert.');
      await this.laden();
    } catch (e) {
      const f = fehlerAus(e);
      this.zFehler.set(f.felder);
      this.zMeldung.set(f.text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

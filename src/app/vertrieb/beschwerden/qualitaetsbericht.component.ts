import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DatumPipe } from '../../shared/pipes';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { BeschwerdenApi, monatText, prozent, Qualitaetsbericht, Verteilungseintrag } from './beschwerden-api.service';

/**
 * Qualitätsbericht des Beschwerdemanagements (Modul 6): Eingang und Abschluss je Monat, Beschwerdequote, Kategorien, Kanäle,
 * Ursachen, Ergebnisse, Fristtreue, Maßnahmen und Zufriedenheit. Ohne Werte je Mitarbeiterin oder Mitarbeiter; die Befragung
 * erst ab der Mindestzahl Antworten.
 */
@Component({
  selector: 'vs-qualitaetsbericht',
  imports: [FormsModule, DatumPipe, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="vs-box formular-dicht zeitraum" (submit)="$event.preventDefault(); laden()" aria-label="Zeitraum des Berichts">
      <div class="feld"><label for="qb-von">Von</label><input id="qb-von" name="von" type="date" [(ngModel)]="von" [attr.aria-invalid]="f()['von'] ? true : null" /></div>
      <div class="feld"><label for="qb-bis">Bis</label><input id="qb-bis" name="bis" type="date" [(ngModel)]="bis" [attr.aria-invalid]="f()['bis'] ? true : null" /></div>
      <button type="submit" class="btn primaer klein">Bericht anzeigen</button>
      @if (f()['von'] || f()['bis']) { <span class="feldfehler">{{ f()['von'] || f()['bis'] }}</span> }
    </form>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (b(); as b) {
      <p class="leise klein" id="qb-zeitraum">Zeitraum {{ b.von | datum }} bis {{ b.bis | datum }} · {{ b.hinweis }}</p>
      <div class="kacheln" id="qb-kennzahlen">
        <div class="kachel"><p class="titel">Eingegangen</p><p class="wert">{{ b.kennzahlen.eingegangen }}</p><p class="unter">{{ b.kennzahlen.abgeschlossen }} abgeschlossen · {{ b.kennzahlen.offen }} offen</p></div>
        <div class="kachel" id="qb-quote"><p class="titel">Beschwerdequote</p><p class="wert">{{ zahl(b.kennzahlen.quote) }}</p><p class="unter">@if (b.kennzahlen.quote == null) { erst ab {{ b.kennzahlen.mindestKontakte }} Kontakten ({{ b.kennzahlen.kontakte }}) } @else { je 1.000 Kontakte ({{ b.kennzahlen.kontakte }}) }</p></div>
        <div class="kachel"><p class="titel">Berechtigt</p><p class="wert">{{ prozent(b.kennzahlen.berechtigtQuote) }}</p><p class="unter">ganz oder teilweise</p></div>
        <div class="kachel" id="qb-bestaetigung"><p class="titel">Bestätigung in Frist</p><p class="wert">{{ prozent(b.kennzahlen.bestaetigungInFrist) }}</p><p class="unter">binnen 2 Arbeitstagen</p></div>
        <div class="kachel" id="qb-antwort"><p class="titel">Antwort in Frist</p><p class="wert">{{ prozent(b.kennzahlen.antwortInFrist) }}</p><p class="unter">Ø {{ zahl(b.kennzahlen.dauerArbeitstage) }} Arbeitstage</p></div>
        <div class="kachel"><p class="titel">Wiederholungen</p><p class="wert">{{ prozent(b.kennzahlen.wiederholungsquote) }}</p><p class="unter">{{ b.kennzahlen.wiederholungen }} Beschwerden</p></div>
        <div class="kachel"><p class="titel">Aufsicht / eskaliert</p><p class="wert">{{ b.kennzahlen.aufsicht }} / {{ b.kennzahlen.eskaliert }}</p><p class="unter">Aufsichtsbeschwerden / Eskalationen</p></div>
      </div>

      <section class="vs-box" aria-labelledby="qb-verlauf">
        <h2 id="qb-verlauf">Eingang und Abschluss je Monat</h2>
        <p class="legende klein"><span class="lg s1" aria-hidden="true"></span> Eingegangen <span class="lg s2" aria-hidden="true"></span> Abgeschlossen</p>
        <svg class="diagramm" [attr.viewBox]="'0 0 ' + B + ' ' + H" role="img" [attr.aria-label]="'Beschwerden je Monat, eingegangen und abgeschlossen. Werte in der Tabelle darunter.'">
          @for (g of gitter(); track g.wert) {
            <line class="gitter" [attr.x1]="L" [attr.x2]="B" [attr.y1]="g.y" [attr.y2]="g.y" />
            <text class="achse" [attr.x]="L - 6" [attr.y]="g.y + 4" text-anchor="end">{{ g.wert }}</text>
          }
          @for (m of balken(); track m.monat) {
            <g>
              <rect class="s1" [attr.x]="m.x" [attr.y]="m.y1" [attr.width]="m.w" [attr.height]="m.h1" rx="3"><title>{{ m.text }}: {{ m.ein }} eingegangen</title></rect>
              <rect class="s2" [attr.x]="m.x + m.w + 2" [attr.y]="m.y2" [attr.width]="m.w" [attr.height]="m.h2" rx="3"><title>{{ m.text }}: {{ m.zu }} abgeschlossen</title></rect>
              <text class="achse" [attr.x]="m.x + m.w + 1" [attr.y]="H - 6" text-anchor="middle">{{ m.kurz }}</text>
            </g>
          }
        </svg>
        <details>
          <summary>Werte als Tabelle</summary>
          <table class="tabelle vs-tabelle" id="qb-monate">
            <caption class="sr-only">Beschwerden je Monat</caption>
            <thead><tr><th scope="col">Monat</th><th scope="col" class="zahl">Eingegangen</th><th scope="col" class="zahl">Abgeschlossen</th></tr></thead>
            <tbody>@for (m of b.monate; track m.monat) { <tr><th scope="row">{{ monat(m.monat) }}</th><td class="zahl">{{ m.eingegangen }}</td><td class="zahl">{{ m.abgeschlossen }}</td></tr> }</tbody>
          </table>
        </details>
      </section>

      <div class="raster">
        <section class="vs-box" aria-labelledby="qb-kat">
          <h2 id="qb-kat">Kategorien</h2>
          <table class="tabelle vs-tabelle" id="qb-kategorien">
            <caption class="sr-only">Beschwerden nach Kategorie</caption>
            <thead><tr><th scope="col">Kategorie</th><th scope="col" class="zahl">Eingang</th><th scope="col" class="zahl">Abgeschl.</th><th scope="col" class="zahl">berechtigt</th></tr></thead>
            <tbody>
              @for (k of b.kategorien; track k.code) {
                <tr><th scope="row">{{ k.text }}<span class="mini" aria-hidden="true"><span [style.width.%]="anteil(k.eingegangen, maxKat())"></span></span></th>
                  <td class="zahl">{{ k.eingegangen }}</td><td class="zahl">{{ k.abgeschlossen }}</td><td class="zahl">{{ prozent(k.berechtigtQuote) }}</td></tr>
              } @empty { <tr><td colspan="4" class="leise">Keine Beschwerden im Zeitraum.</td></tr> }
            </tbody>
          </table>
        </section>
        <section class="vs-box" aria-labelledby="qb-urs">
          <h2 id="qb-urs">Ursachen (abgeschlossene)</h2>
          <ng-container *ngTemplateOutlet="verteilungT; context: { $implicit: b.ursachen, id: 'qb-ursachen', titel: 'Ursachen' }" />
          <h3>Ergebnis der Prüfung</h3>
          <ng-container *ngTemplateOutlet="verteilungT; context: { $implicit: b.ergebnisse, id: 'qb-ergebnisse', titel: 'Ergebnisse' }" />
          <h3>Eingangskanäle</h3>
          <ng-container *ngTemplateOutlet="verteilungT; context: { $implicit: b.kanaele, id: 'qb-kanaele', titel: 'Eingangskanäle' }" />
        </section>
      </div>

      <div class="raster">
        <section class="vs-box" aria-labelledby="qb-zuf" id="qb-zufriedenheit">
          <h2 id="qb-zuf">Zufriedenheit nach dem Abschluss</h2>
          @if (b.zufriedenheit; as z) {
            <p class="klein">{{ z.eingeladen }} eingeladen · {{ z.beantwortet }} Antworten · Rücklauf {{ prozent(z.ruecklaufquote) }}</p>
            @if (z.ausreichend) {
              <p class="gross" id="qb-sterne"><strong>{{ zahl(z.durchschnitt) }}</strong> von 5 Sternen · {{ prozent(z.zufrieden) }} zufrieden oder sehr zufrieden</p>
              <table class="tabelle vs-tabelle">
                <caption class="sr-only">Verteilung der Antworten</caption>
                <thead><tr><th scope="col">Antwort</th><th scope="col" class="zahl">Anzahl</th></tr></thead>
                <tbody>@for (s of z.verteilung; track s.sterne) {
                  <tr><th scope="row">{{ s.sterne }} – {{ s.text }}<span class="mini" aria-hidden="true"><span [style.width.%]="anteil(s.anzahl, z.beantwortet)"></span></span></th><td class="zahl">{{ s.anzahl }}</td></tr>
                }</tbody>
              </table>
              @if (z.texte?.length) {
                <h3>Rückmeldungen</h3>
                <ul class="texte">@for (t of z.texte; track $index) { <li><span class="leise klein">{{ t.sterne }} {{ t.sterne === 1 ? 'Stern' : 'Sterne' }}:</span> „{{ t.text }}“</li> }</ul>
              }
            } @else {
              <p class="hinweis klein" id="qb-zu-wenige">Noch zu wenige Antworten: Ausgewertet wird erst ab {{ z.mindestAntworten }} Antworten, damit keine Rückschlüsse auf einzelne Personen möglich sind.</p>
            }
          }
        </section>
        <section class="vs-box" aria-labelledby="qb-mass">
          <h2 id="qb-mass">Verbesserungsmaßnahmen</h2>
          <ul class="massnahmen" id="qb-massnahmen">
            @for (m of b.massnahmen; track $index) {
              <li><strong>{{ m.massnahme }}</strong><span class="leise klein">{{ monat(m.monat) }} · {{ m.kategorieText }} · Ursache: {{ m.ursacheText }}{{ m.umgesetzt ? '' : ' · Beschwerde noch offen' }}</span></li>
            } @empty { <li class="leise">Keine Maßnahmen im Zeitraum.</li> }
          </ul>
        </section>
      </div>
    } @else if (!fehler()) { <p class="leise" role="status">Bericht wird geladen …</p> }

    <ng-template #verteilungT let-liste let-id="id" let-titel="titel">
      <table class="tabelle vs-tabelle" [id]="id">
        <caption class="sr-only">{{ titel }}</caption>
        <tbody>
          @for (e of liste; track e.code) {
            <tr><th scope="row">{{ e.text }}<span class="mini" aria-hidden="true"><span [style.width.%]="anteil(e.anzahl, summe(liste))"></span></span></th><td class="zahl">{{ e.anzahl }}</td></tr>
          } @empty { <tr><td class="leise">Keine Angaben.</td></tr> }
        </tbody>
      </table>
    </ng-template>
  `,
  styles: [VS_STIL, SERVICECENTER_STIL, `
    .zeitraum { display: flex; flex-wrap: wrap; gap: .75rem; align-items: flex-end; }
    .zeitraum .feld { margin: 0; }
    .diagramm { width: 100%; height: auto; display: block; }
    .diagramm .gitter { stroke: var(--vp-rand); stroke-width: 1; }
    .diagramm .achse { font-size: 11px; fill: var(--vp-text-leise); }
    .diagramm .s1, .lg.s1 { fill: #257de0; background: #257de0; }
    .diagramm .s2, .lg.s2 { fill: #f47230; background: #f47230; }
    .legende { display: flex; align-items: center; gap: .4rem; margin: 0 0 .25rem; }
    .lg { display: inline-block; width: .8rem; height: .8rem; border-radius: 3px; }
    .lg.s2 { margin-left: .6rem; }
    details { margin-top: .5rem; }
    .mini { display: block; height: 4px; background: var(--vp-hintergrund); border-radius: 2px; margin-top: .2rem; max-width: 14rem; }
    .mini span { display: block; height: 100%; background: var(--vp-primaer); border-radius: 2px; }
    .gross { font-size: 1.05rem; }
    .texte, .massnahmen { list-style: none; padding: 0; margin: 0; }
    .texte li, .massnahmen li { padding: .3rem 0; border-bottom: 1px solid var(--vp-rand); display: flex; flex-direction: column; }
    h3 { font-size: .95rem; margin: .8rem 0 .3rem; }
  `],
})
export class QualitaetsberichtComponent implements OnInit {
  private api = inject(BeschwerdenApi);
  private cdr = inject(ChangeDetectorRef);

  readonly b = signal<Qualitaetsbericht | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly f = signal<Record<string, string>>({});
  von = '';
  bis = '';
  readonly prozent = prozent;
  readonly monat = (m: string) => monatText(m);

  /** Diagrammgeometrie (viewBox) */
  readonly B = 1100;
  readonly H = 240;
  readonly L = 30;
  private readonly OBEN = 8;
  private readonly UNTEN = 22;

  readonly maxWert = computed(() => {
    const m = Math.max(1, ...(this.b()?.monate ?? []).flatMap(x => [x.eingegangen, x.abgeschlossen]));
    return m <= 4 ? 4 : Math.ceil(m / 2) * 2;
  });
  readonly maxKat = computed(() => Math.max(1, ...(this.b()?.kategorien ?? []).map(k => k.eingegangen)));
  readonly gitter = computed(() => {
    const m = this.maxWert();
    return [0, m / 2, m].map(w => ({ wert: w, y: this.y(w) }));
  });
  readonly balken = computed(() => {
    const l = this.b()?.monate ?? [];
    const breite = (this.B - this.L - 4) / Math.max(1, l.length);
    const w = Math.max(3, Math.min(28, (breite - 16) / 2));
    return l.map((m, i) => {
      const x = this.L + 4 + i * breite + (breite - 2 * w - 2) / 2;
      return { monat: m.monat, text: monatText(m.monat), kurz: monatText(m.monat, true).replace(/ \d{4}$/, '').replace('.', ''), ein: m.eingegangen, zu: m.abgeschlossen,
        x, w, y1: this.y(m.eingegangen), h1: this.y(0) - this.y(m.eingegangen), y2: this.y(m.abgeschlossen), h2: this.y(0) - this.y(m.abgeschlossen) };
    });
  });

  private y(w: number) {
    return this.OBEN + (this.H - this.OBEN - this.UNTEN) * (1 - w / this.maxWert());
  }

  ngOnInit() {
    this.laden();
  }

  async laden() {
    this.f.set({});
    this.fehler.set(null);
    try {
      const b = await this.api.bericht(this.von, this.bis);
      this.b.set(b);
      this.von = b.von;
      this.bis = b.bis;
    } catch (e) {
      const x = fehlerAus(e);
      if (Object.keys(x.felder).length) this.f.set(x.felder); else this.fehler.set(x.text);
    }
    this.cdr.markForCheck();
  }

  zahl(x: number | null | undefined) {
    return x == null ? '–' : x.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  }

  anteil(n: number, ganz: number) {
    return ganz ? Math.round(100 * n / ganz) : 0;
  }

  summe(l: Verteilungseintrag[]) {
    return l.reduce((s, e) => s + e.anzahl, 0);
  }
}

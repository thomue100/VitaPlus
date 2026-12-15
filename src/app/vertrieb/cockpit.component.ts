import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SymbolComponent } from '../shared/symbol.component';
import { fehlerAus, VS_STIL } from './vertrieb-bausteine';
import { Cockpit, STATUS_REIHE, VertriebApi, Vertriebskataloge } from './vertrieb-api.service';

interface Balken { schluessel: string; name: string; wert: number; anteil: number; hinweis: string }

/** Einfaches Vertriebs-Cockpit über die sichtbaren Leads (Ausbau in einer späteren Phase). */
@Component({
  selector: 'vs-cockpit',
  imports: [RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Cockpit</h1>
      <span class="leise klein">{{ umfang() }} · Stand {{ kat()?.heute }}</span>
    </div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (c(); as c) {
      <div class="kpis">
        <div class="kpi held"><span class="label">Abschlussquote</span>
          <span class="wert">{{ c.abschlussquote === null ? '–' : prozent(c.abschlussquote) }}</span>
          <span class="leise klein">{{ c.gewonnen }} gewonnen von {{ c.gewonnen + c.verloren }} abgeschlossenen Leads</span></div>
        <a class="kpi" routerLink="/vertrieb/leads" [queryParams]="{ status: 'NEU,KONTAKTIERT,QUALIFIZIERT,ANTRAG_LAEUFT' }"><span class="label">Offene Leads</span><span class="wert">{{ c.offen }}</span></a>
        <a class="kpi" routerLink="/vertrieb/leads" [queryParams]="{ status: 'GEWONNEN' }"><span class="label">Gewonnen</span><span class="wert">{{ c.gewonnen }}</span></a>
        <a class="kpi" routerLink="/vertrieb/leads" [queryParams]="{ status: 'VERLOREN' }"><span class="label">Verloren</span><span class="wert">{{ c.verloren }}</span></a>
        <div class="kpi" [class.achtung]="c.wiedervorlagenUeberfaellig > 0"><span class="label">Wiedervorlagen überfällig</span>
          <span class="wert">@if (c.wiedervorlagenUeberfaellig > 0) { <vp-symbol name="circle-alert" [groesse]="20" /> }{{ c.wiedervorlagenUeberfaellig }}</span></div>
        <a class="kpi" [class.achtung]="c.ohneEinwilligung > 0" routerLink="/vertrieb/leads" [queryParams]="{ einwilligung: 'NEIN', status: 'NEU,KONTAKTIERT,QUALIFIZIERT,ANTRAG_LAEUFT' }"><span class="label">Offen ohne Einwilligung</span>
          <span class="wert">@if (c.ohneEinwilligung > 0) { <vp-symbol name="shield-alert" [groesse]="20" /> }{{ c.ohneEinwilligung }}</span></a>
      </div>

      <div class="diagramme">
        <section class="vs-box">
          <h2 id="d-status">Leads je Status</h2>
          <ul class="vs-balken" aria-labelledby="d-status">
            @for (b of jeStatus(); track b.schluessel) {
              <li tabindex="0" [attr.aria-label]="b.name + ': ' + b.wert + ' Leads'" [attr.data-tipp]="b.hinweis">
                <span class="name">{{ b.name }}</span>
                <span class="spur"><span class="fuellung" [style.width.%]="b.anteil"></span><span class="zahl">{{ b.wert }}</span></span>
              </li>
            }
          </ul>
        </section>
        <section class="vs-box">
          <h2 id="d-zugang">Neue Leads der letzten 30 Tage je Quelle</h2>
          <ul class="vs-balken" aria-labelledby="d-zugang">
            @for (b of zugaenge(); track b.schluessel) {
              <li tabindex="0" [attr.aria-label]="b.name + ': ' + b.wert + ' neue Leads'" [attr.data-tipp]="b.hinweis">
                <span class="name">{{ b.name }}</span>
                <span class="spur"><span class="fuellung" [style.width.%]="b.anteil"></span><span class="zahl">{{ b.wert }}</span></span>
              </li>
            }
          </ul>
        </section>
        <section class="vs-box">
          <h2 id="d-quote">Abschlussquote je Quelle</h2>
          <ul class="vs-balken messleiste" aria-labelledby="d-quote">
            @for (b of quoten(); track b.schluessel) {
              <li tabindex="0" [attr.aria-label]="b.name + ': ' + b.hinweis" [attr.data-tipp]="b.hinweis">
                <span class="name">{{ b.name }}</span>
                <span class="spur voll"><span class="fuellung" [style.width.%]="b.anteil"></span></span>
                <span class="zahl aussen">{{ b.wert < 0 ? '–' : prozent(b.wert) }}</span>
              </li>
            }
          </ul>
          <p class="leise klein">Gewonnene Leads geteilt durch abgeschlossene (gewonnen oder verloren).</p>
        </section>
      </div>

      <details class="vs-box tabellenansicht">
        <summary>Als Tabelle anzeigen</summary>
        <table class="tabelle vs-tabelle">
          <caption class="sr-only">Kennzahlen je Quelle</caption>
          <thead><tr><th scope="col">Quelle</th><th scope="col" class="zahl-sp">Neu (30 Tage)</th><th scope="col" class="zahl-sp">Gewonnen</th><th scope="col" class="zahl-sp">Abgeschlossen</th><th scope="col" class="zahl-sp">Quote</th></tr></thead>
          <tbody>
            @for (q of quellenSchluessel(); track q) {
              <tr><th scope="row">{{ kat()?.quellen?.[q] }}</th><td class="zahl-sp">{{ c.zugaenge30Tage[q] ?? 0 }}</td>
                <td class="zahl-sp">{{ c.conversionJeQuelle[q]?.gewonnen ?? 0 }}</td><td class="zahl-sp">{{ c.conversionJeQuelle[q]?.abgeschlossen ?? 0 }}</td>
                <td class="zahl-sp">{{ quote(q) }}</td></tr>
            }
          </tbody>
        </table>
        <table class="tabelle vs-tabelle mt">
          <caption class="sr-only">Leads je Status</caption>
          <thead><tr><th scope="col">Status</th><th scope="col" class="zahl-sp">Leads</th></tr></thead>
          <tbody>@for (b of jeStatus(); track b.schluessel) { <tr><th scope="row">{{ b.name }}</th><td class="zahl-sp">{{ b.wert }}</td></tr> }</tbody>
        </table>
      </details>
    } @else if (!fehler()) { <p class="leise">Cockpit wird geladen …</p> }
  `,
  styles: [VS_STIL, `
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: .6rem; margin-bottom: .75rem; }
    .kpi { background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .6rem .8rem; display: flex; flex-direction: column; gap: .15rem; color: var(--vp-text); text-decoration: none; }
    a.kpi:hover { border-color: var(--vp-primaer); }
    .kpi .label { font-size: .8rem; color: var(--vp-text-leise); font-weight: 600; }
    .kpi .wert { font-size: 1.75rem; font-weight: 600; font-variant-numeric: proportional-nums; display: inline-flex; align-items: center; gap: .3rem; }
    .kpi.held { grid-column: span 2; }
    .kpi.held .wert { font-size: 3rem; line-height: 1.05; color: var(--vp-primaer-dunkel); }
    .kpi.achtung { border-color: var(--vp-fehler); }
    .kpi.achtung .wert { color: var(--vp-fehler); }
    .diagramme { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: .75rem; align-items: start; }
    .vs-balken { list-style: none; margin: 0; padding: 0; display: grid; gap: .3rem; }
    .vs-balken li { display: grid; grid-template-columns: 9rem 1fr; align-items: center; gap: .5rem; padding: .15rem .25rem; border-radius: var(--vp-radius-klein); position: relative; font-size: .85rem; }
    .vs-balken.messleiste li { grid-template-columns: 9rem 1fr 3.5rem; }
    .vs-balken li:hover, .vs-balken li:focus-visible { background: var(--vp-primaer-hell); }
    .vs-balken li[data-tipp]:hover::after, .vs-balken li[data-tipp]:focus-visible::after {
      content: attr(data-tipp); position: absolute; left: 9.5rem; bottom: calc(100% + 2px); z-index: 2; white-space: nowrap;
      background: var(--vp-text); color: #fff; font-size: .78rem; padding: .2rem .45rem; border-radius: var(--vp-radius-klein); pointer-events: none; }
    .name { overflow-wrap: anywhere; }
    .spur { display: flex; align-items: center; gap: .35rem; min-height: 18px; }
    .spur.voll { background: #e3eceb; border-radius: 4px; height: 8px; min-height: 8px; }
    .fuellung { display: block; height: 18px; background: var(--vp-primaer); border-radius: 0 4px 4px 0; min-width: 0; }
    .spur.voll .fuellung { height: 8px; border-radius: 4px; }
    .zahl { font-variant-numeric: tabular-nums; color: var(--vp-text); font-weight: 600; }
    .zahl.aussen { text-align: right; }
    .zahl-sp { text-align: right; font-variant-numeric: tabular-nums; }
    .tabellenansicht { margin-top: .75rem; }
    .tabellenansicht summary { cursor: pointer; font-weight: 600; }
    .tabellenansicht th[scope=row] { background: none; font-weight: 400; }
    @media (forced-colors: active) { .fuellung { background: CanvasText; } .spur.voll { border: 1px solid CanvasText; } }
  `],
})
export class CockpitComponent implements OnInit {
  private api = inject(VertriebApi);
  readonly kat = signal<Vertriebskataloge | null>(null);
  readonly c = signal<Cockpit | null>(null);
  readonly fehler = signal<string | null>(null);

  readonly umfang = computed(() => (this.kat()?.ich.rolle === 'VERTRIEBSLEITUNG' ? 'Alle Leads' : 'Ihre Leads'));
  readonly quellenSchluessel = computed(() => Object.keys(this.kat()?.quellen ?? {}));
  /** Status in fester Pipeline-Reihenfolge (natürliche Ordnung, nicht nach Größe sortiert). */
  readonly jeStatus = computed(() => {
    const c = this.c();
    if (!c) return [];
    const max = Math.max(1, ...STATUS_REIHE.map(s => c.jeStatus[s] ?? 0));
    return STATUS_REIHE.map(s => this.balken(s, this.kat()?.status[s] ?? s, c.jeStatus[s] ?? 0, max, `${c.jeStatus[s] ?? 0} Leads`));
  });
  /** Zugänge je Quelle, größte zuerst. */
  readonly zugaenge = computed(() => {
    const c = this.c();
    if (!c) return [];
    const max = Math.max(1, ...Object.values(c.zugaenge30Tage));
    return this.quellenSchluessel().map(q => this.balken(q, this.kat()?.quellen[q] ?? q, c.zugaenge30Tage[q] ?? 0, max, `${c.zugaenge30Tage[q] ?? 0} neue Leads`))
      .sort((a, b) => b.wert - a.wert);
  });
  /** Quote je Quelle als Messleiste gegen 100 %; Quellen ohne Abschluss am Ende. */
  readonly quoten = computed(() => {
    const c = this.c();
    if (!c) return [];
    return this.quellenSchluessel().map(q => {
      const e = c.conversionJeQuelle[q] ?? { gewonnen: 0, abgeschlossen: 0 };
      const wert = e.abgeschlossen ? Math.round(1000 * e.gewonnen / e.abgeschlossen) / 10 : -1;
      return { schluessel: q, name: this.kat()?.quellen[q] ?? q, wert, anteil: Math.max(0, wert),
        hinweis: e.abgeschlossen ? `${e.gewonnen} von ${e.abgeschlossen} abgeschlossenen gewonnen` : 'noch kein Abschluss' } as Balken;
    }).sort((a, b) => b.wert - a.wert);
  });

  async ngOnInit() {
    try {
      const [k, c] = await Promise.all([this.api.kataloge(), this.api.cockpit()]);
      this.kat.set(k);
      this.c.set(c);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  prozent(w: number) { return w.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' %'; }

  quote(q: string) {
    const e = this.c()?.conversionJeQuelle[q];
    return e?.abgeschlossen ? this.prozent(Math.round(1000 * e.gewonnen / e.abgeschlossen) / 10) : '–';
  }

  private balken(schluessel: string, name: string, wert: number, max: number, hinweis: string): Balken {
    return { schluessel, name, wert, anteil: (wert / max) * 100, hinweis };
  }
}

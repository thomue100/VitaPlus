import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { WISSEN_STIL } from './wissen-stil';
import { WissenApi, Wissensansicht, Wissenskataloge, Wissensliste, ZUSTAND_TEXT } from './wissen-api.service';
import { WissensassistentComponent } from './wissensassistent.component';
import { WissenslueckenComponent } from './wissensluecken.component';

/**
 * Wissensmanagement: Volltextsuche über Titel, Schlagwörter, Fundstelle und Inhalt, Filter nach Art und Bundesland. Lesende sehen
 * gültige Artikel (oder alle freigegebenen Fassungen); die Redaktion hat zusätzlich Arbeitslisten für Entwürfe, Freigaben,
 * fällige Überprüfungen, Meldungen und zurückgezogene Artikel. Ansicht, Suche und Filter stehen in der URL.
 */
@Component({
  selector: 'vs-wissen',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, WissensassistentComponent, WissenslueckenComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Wissen</h1>
      <span class="leise klein">Leistungen, Prozesse, Leitfäden, Arbeitsanweisungen, FAQ, Rechtliches</span>
      <div class="rechts">
        @if (redaktion()) { <a class="btn klein primaer" routerLink="/vertrieb/wissen/neu"><vp-symbol name="plus" [groesse]="15" /> Artikel anlegen</a> }
      </div>
    </div>
    <nav class="ansichten" aria-label="Ansichten des Wissensmanagements">
      @for (a of ansichten(); track a[0]) {
        <a [routerLink]="[]" [queryParams]="{ ansicht: a[0] === 'GUELTIG' ? null : a[0] }" queryParamsHandling="merge" [attr.aria-current]="ansicht() === a[0] ? 'page' : null">
          {{ a[1] }}@if (liste()?.zaehler; as z) { @if (z[a[0]] !== undefined) { <span class="zahl" [class.warn]="z[a[0]] > 0">{{ z[a[0]] }}</span> } }</a>
      }
    </nav>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (ansicht() === 'LUECKEN') {
      <vs-wissensluecken (geaendert)="laden()" />
    } @else {
    @if (ansicht() === 'GUELTIG' || ansicht() === 'ALLE') { <vs-wissensassistent [maxFrage]="katalog()?.grenzen?.frage ?? 300" /> }

    <form class="vs-filter" role="search" (submit)="$event.preventDefault(); filtern()" aria-label="Wissensartikel suchen">
      <div class="feld breit"><label for="wf-q">Suchbegriffe</label>
        <input id="wf-q" name="q" type="search" [(ngModel)]="filter.q" placeholder="z. B. Krankengeld Kind, § 45, Identifikation" /></div>
      <div class="feld"><label for="wf-art">Art</label>
        <select id="wf-art" name="art" [(ngModel)]="filter.art"><option value="">Alle</option>
          @for (a of artenListe(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
      <div class="feld"><label for="wf-region">Bundesland</label>
        <select id="wf-region" name="region" [(ngModel)]="filter.region"><option value="">Alle (bundesweit und regional)</option>
          @for (r of regionenListe(); track r[0]) { <option [value]="r[0]">{{ r[1] }}</option> }</select></div>
      <button type="submit" class="btn klein primaer"><vp-symbol name="search" [groesse]="15" /> Suchen</button>
      @if (filter.q || filter.art || filter.region) { <button type="button" class="btn klein" (click)="zuruecksetzen()">Zurücksetzen</button> }
    </form>

    @if (liste(); as l) {
      <p class="leise klein" role="status">{{ l.artikel.length }} Artikel · {{ ansichtText() }}@if (suchtext()) { · Suche „{{ suchtext() }}“ }</p>
      <ul class="treffer">
        @for (a of l.artikel; track a.id) {
          <li class="vs-box" [class.veraltet]="a.veraltet">
            <div class="kopf">
              <span class="art">{{ a.artText }}</span>
              <a class="titel" [routerLink]="['/vertrieb/wissen', a.id]">{{ a.titel || '(ohne Titel)' }}</a>
              <span class="leise klein">{{ a.id }}@if (a.version) { · Fassung {{ a.version }} }</span>
            </div>
            @if (a.zusammenfassung) { <p class="zf">{{ a.zusammenfassung }}</p> }
            <div class="marken">
              @if (a.zustand !== 'GUELTIG') { <span class="m" [class]="'m z-' + a.zustand">{{ zustandText[a.zustand] }}</span> }
              @if (a.zustand === 'GUELTIG' && a.stand) { <span class="leise klein">Stand {{ a.stand | datum }}</span> }
              @if (a.gueltigBis) { <span class="leise klein">gilt bis {{ a.gueltigBis | datum }}</span> }
              @if (a.zustand === 'GEPLANT') { <span class="leise klein">gilt ab {{ a.gueltigAb | datum }}</span> }
              @if (a.neueFassungAb) { <span class="m z-GEPLANT">Neue Fassung ab {{ a.neueFassungAb | datum }}</span> }
              @if (a.regionen.length) { <span class="m region">Nur {{ regionenText(a.regionen) }}</span> }
              @if (redaktion() && a.rollen.length) { <span class="m">Nur für {{ a.rollen.length }} Rolle{{ a.rollen.length === 1 ? '' : 'n' }}</span> }
              @if (a.pruefungUeberfaellig) { <span class="m warn">Überprüfung überfällig</span> }
              @if (redaktion() && a.offeneMeldungen) { <span class="m warn">{{ a.offeneMeldungen }} offene Meldung{{ a.offeneMeldungen === 1 ? '' : 'en' }}</span> }
              @if (a.offeneFassung; as o) { <span class="m entwurf">Fassung {{ o.nr }}: {{ o.statusText }} ({{ o.autor }})</span> }
            </div>
          </li>
        } @empty {
          <li class="leise">@if (suchtext() || filter.art || filter.region) { Keine Artikel zu dieser Suche. } @else { Keine Artikel in dieser Ansicht. }</li>
        }
      </ul>
    } @else if (!fehler()) { <p class="leise" role="status">Artikel werden geladen …</p> }
    }
  `,
  styles: [VS_STIL, VORGANG_STIL, WISSEN_STIL, `
    .ansichten { display: flex; flex-wrap: wrap; gap: .25rem; border-bottom: 1px solid var(--vp-rand); margin-bottom: .75rem; }
    .ansichten a { display: inline-flex; align-items: center; gap: .3rem; padding: .4rem .75rem; border: 1px solid transparent; border-bottom: none;
      border-radius: var(--vp-radius-klein) var(--vp-radius-klein) 0 0; color: var(--vp-text-leise); text-decoration: none; }
    .ansichten a[aria-current=page] { background: var(--vp-flaeche); border-color: var(--vp-rand); color: var(--vp-text); font-weight: 600; margin-bottom: -1px; }
    .zahl { font-size: .72rem; background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); border-radius: 999px; padding: 0 .4rem; font-weight: 600; }
    .zahl.warn { background: var(--vp-warnung-hell); color: #5c3c00; }
    .vs-filter .feld.breit { flex: 1 1 260px; }
    vs-wissensassistent { display: block; margin-bottom: .75rem; }
    .treffer { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
    .treffer li.veraltet { box-shadow: inset 3px 0 0 var(--vp-warnung, #b7791f); }
    .kopf { display: flex; align-items: baseline; gap: .5rem; flex-wrap: wrap; }
    .titel { font-weight: 600; font-size: 1rem; }
    .zf { margin: .25rem 0; font-size: .9rem; }
  `],
})
export class WissenComponent implements OnInit {
  private api = inject(WissenApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly zustandText = ZUSTAND_TEXT;

  readonly katalog = signal<Wissenskataloge | null>(null);
  readonly liste = signal<Wissensliste | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly ansicht = signal<Wissensansicht>('GUELTIG');
  readonly suchtext = signal('');
  filter = { q: '', art: '', region: '' };

  readonly redaktion = computed(() => !!this.katalog()?.rechte.redaktion);
  readonly ansichten = computed<[Wissensansicht, string][]>(() => {
    const l: [Wissensansicht, string][] = [['GUELTIG', 'Gültige Artikel'], ['ALLE', 'Alle Fassungen']];
    if (this.redaktion()) l.push(['ENTWUERFE', 'Entwürfe'], ['FREIGABE', 'Zur Freigabe'], ['PRUEFUNG', 'Überprüfung fällig'], ['MELDUNGEN', 'Gemeldet'],
      ['ZURUECKGEZOGEN', 'Zurückgezogen'], ['LUECKEN', 'Gemeldete Lücken']);
    return l;
  });
  readonly ansichtText = computed(() => this.ansichten().find(a => a[0] === this.ansicht())?.[1] ?? '');
  readonly artenListe = computed(() => Object.entries(this.katalog()?.arten ?? {}));
  readonly regionenListe = computed(() => Object.entries(this.katalog()?.regionen ?? {}));

  ngOnInit() {
    this.api.kataloge().then(k => this.katalog.set(k)).catch(e => this.fehler.set(fehlerAus(e).text));
    this.route.queryParamMap.subscribe(p => {
      this.ansicht.set((p.get('ansicht') as Wissensansicht | null) ?? 'GUELTIG');
      this.filter = { q: p.get('q') ?? '', art: p.get('art') ?? '', region: p.get('region') ?? '' };
      this.suchtext.set(this.filter.q.trim());
      this.laden();
    });
  }

  async laden() {
    this.fehler.set(null);
    try {
      // Gemeldete Lücken lädt ihre eigene Liste; die Suche liefert hier nur die Zähler
      this.liste.set(await this.api.suche({ ansicht: this.ansicht() === 'LUECKEN' ? 'GUELTIG' : this.ansicht(), ...this.filter }));
    } catch (e) {
      this.liste.set(null);
      this.fehler.set(fehlerAus(e).text);
    }
  }

  filtern() {
    const q: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(this.filter)) q[k] = v.trim() || null;
    this.router.navigate([], { queryParams: q, queryParamsHandling: 'merge' });
  }

  zuruecksetzen() {
    this.filter = { q: '', art: '', region: '' };
    this.filtern();
  }

  regionenText(r: string[]) {
    const k = this.katalog()?.regionen ?? {};
    return r.map(x => k[x] ?? x).join(', ');
  }
}

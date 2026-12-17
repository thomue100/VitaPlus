import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SitzungService } from '../../core/services/sitzung.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Ansicht, fristText, VorgaengeApi, Vorgangskataloge, Vorgangsliste } from './vorgaenge-api.service';
import { VORGANG_STIL } from './vorgang-stil';

/**
 * Arbeitskorb des Vorgangsmanagements: eigene, nicht zugewiesene, überfällige und eskalierte Vorgänge, Wiedervorlagen und
 * Abgeschlossene; Filter nach Art, Priorität, Abteilung, Bearbeitung und Suchbegriff. Ansicht und Filter stehen in der URL.
 * Eskalationsregeln wertet das Backend bei jedem Abruf aus (kein Zeitgeber).
 */
@Component({
  selector: 'vs-vorgaenge',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Vorgänge</h1>
      <span class="leise klein">Vorgangs- und Fallmanagement</span>
      <div class="rechts">
        <a class="btn klein primaer" routerLink="/vertrieb/vorgaenge/neu"><vp-symbol name="plus" [groesse]="15" /> Vorgang anlegen</a>
        <button type="button" class="btn klein" (click)="laden()" [disabled]="arbeitet()"><vp-symbol name="refresh-cw" [groesse]="15" /> Aktualisieren</button>
      </div>
    </div>
    <nav class="ansichten" aria-label="Ansichten des Arbeitskorbs">
      @for (a of ansichten; track a[0]) {
        <a [routerLink]="[]" [queryParams]="{ ansicht: a[0] === start() ? null : a[0] }" queryParamsHandling="merge" [attr.aria-current]="ansicht() === a[0] ? 'page' : null">
          {{ a[1] }}@if (liste()?.zaehler; as z) { @if (a[0] !== 'ALLE' && a[0] !== 'ABGESCHLOSSEN') {
            <span class="zahl" [class.warn]="(a[0] === 'UEBERFAELLIG' || a[0] === 'ESKALIERT') && z[a[0]] > 0">{{ z[a[0]] }}</span> } }</a>
      }
    </nav>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    <form class="vs-filter" (submit)="$event.preventDefault(); filtern()" aria-label="Vorgänge filtern">
      <div class="feld"><label for="vf-art">Vorgangsart</label>
        <select id="vf-art" name="art" [(ngModel)]="filter.art"><option value="">Alle</option>
          @for (a of katalog()?.arten ?? []; track a.code) { <option [value]="a.code">{{ a.name }}</option> }</select></div>
      <div class="feld"><label for="vf-prio">Priorität</label>
        <select id="vf-prio" name="prioritaet" [(ngModel)]="filter.prioritaet"><option value="">Alle</option>
          @for (p of prioListe(); track p[0]) { <option [value]="p[0]">{{ p[1] }}</option> }</select></div>
      <div class="feld"><label for="vf-abt">Abteilung</label>
        <select id="vf-abt" name="abteilung" [(ngModel)]="filter.abteilung"><option value="">Alle</option>
          @for (a of abtListe(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
      <div class="feld"><label for="vf-bearb">Bearbeitung</label>
        <select id="vf-bearb" name="bearbeiter" [(ngModel)]="filter.bearbeiter"><option value="">Alle</option>
          @for (m of katalog()?.mitarbeitende ?? []; track m.id) { <option [value]="m.id">{{ m.name }}</option> }</select></div>
      <div class="feld breit"><label for="vf-q">Suche</label>
        <input id="vf-q" name="q" type="search" [(ngModel)]="filter.q" placeholder="Nummer, Person, Titel, Antrag" /></div>
      <button type="submit" class="btn klein primaer"><vp-symbol name="search" [groesse]="15" /> Anzeigen</button>
    </form>

    <div class="raster">
      <section aria-labelledby="vl-titel">
        <h2 id="vl-titel" class="sr-only">{{ ansichtText() }}</h2>
        @if (liste(); as l) {
          <p class="leise klein" role="status">{{ l.vorgaenge.length }} {{ l.vorgaenge.length === 1 ? 'Vorgang' : 'Vorgänge' }} · {{ ansichtText() }}</p>
          <div class="tabelle-wrapper vs-box" style="padding:0">
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">{{ ansichtText() }}; Eskalierte zuerst, dann nach Frist</caption>
              <thead><tr><th scope="col">Nr.</th><th scope="col">Titel und Person</th><th scope="col">Art</th><th scope="col">Schritt</th><th scope="col">Priorität</th>
                <th scope="col">Zuständig</th><th scope="col">{{ ansicht() === 'ABGESCHLOSSEN' ? 'Abgeschlossen' : 'Frist' }}</th></tr></thead>
              <tbody>
                @for (v of l.vorgaenge; track v.id) {
                  <tr class="klickbar" [class.ueberfaellig]="v.ueberfaellig" (click)="oeffnen(v.id)">
                    <td class="nowrap"><a class="zeile" [routerLink]="['/vertrieb/vorgaenge', v.id]" (click)="$event.stopPropagation()">{{ v.nummer }}</a>
                      @if (v.eskalationOffen) { <span class="marke esk" [title]="'Eskalation Stufe ' + v.eskalationsstufe">Eskaliert {{ v.eskalationsstufe }}</span> }
                      @else if (v.hinweisOffen) { <span class="marke hinweis-m">Hinweis</span> }</td>
                    <td>{{ v.titel }}<br /><span class="leise klein">{{ v.kundenName }} · {{ v.kundenId }}@if (v.fachvorgangNummer) { · Antrag {{ v.fachvorgangNummer }} }</span></td>
                    <td>{{ v.artText }}</td>
                    <td class="nowrap">{{ v.schrittText }}@if (v.offeneAufgaben) { <br /><span class="leise klein">{{ v.offeneAufgaben }} offene Aufgabe{{ v.offeneAufgaben === 1 ? '' : 'n' }}</span> }</td>
                    <td class="nowrap"><span class="prio" [class]="'prio ' + v.prioritaet">{{ v.prioritaetText }}</span></td>
                    <td>@if (v.bearbeiter) { {{ v.bearbeiter }} } @else { <span class="rot">nicht zugewiesen</span> }<br /><span class="leise klein">{{ v.abteilungText }}</span></td>
                    <td class="nowrap">
                      @if (ansicht() === 'ABGESCHLOSSEN') { {{ v.abgeschlossenAm | datum }} }
                      @else {
                        {{ v.frist | datum }}
                        @if (frist(v); as f) { <br /><span class="klein" [class.rot]="v.ueberfaellig" [class.leise]="!v.ueberfaellig">{{ f }}</span> }
                        @if (v.wiedervorlageFaellig) { <br /><span class="klein warn-t">Wiedervorlage fällig</span> }
                      }
                    </td>
                  </tr>
                } @empty { <tr><td colspan="7" class="leise">Keine Vorgänge in dieser Ansicht.</td></tr> }
              </tbody>
            </table>
          </div>
        } @else if (!fehler()) { <p class="leise" role="status">Vorgänge werden geladen …</p> }
      </section>

      <aside class="vs-box" aria-labelledby="ma-titel">
        <h2 id="ma-titel">Meine Aufgaben</h2>
        @if (liste()?.aufgaben; as a) {
          <ul class="aufgaben">
            @for (x of a; track x.vorgangId + x.id) {
              <li [class.ueberfaellig]="x.ueberfaellig">
                <a [routerLink]="['/vertrieb/vorgaenge', x.vorgangId]">{{ x.text }}</a>
                <span class="leise klein">{{ x.nummer }} · {{ x.kundenName }}@if (x.faellig) { · fällig {{ x.faellig | datum }} }</span>
                @if (x.ueberfaellig) { <span class="rot klein">überfällig</span> }
              </li>
            } @empty { <li class="leise">Keine offenen Aufgaben.</li> }
          </ul>
        }
        @if (teamleitung()) {
          <p class="leise klein">Als Teamleitung sehen Sie unter „Eskaliert“ alle Vorgänge, die eine Eskalationsregel ausgelöst hat.</p>
        }
      </aside>
    </div>
  `,
  styles: [VS_STIL, VORGANG_STIL, `
    .ansichten { display: flex; flex-wrap: wrap; gap: .25rem; border-bottom: 1px solid var(--vp-rand); margin-bottom: .75rem; }
    .ansichten a { display: inline-flex; align-items: center; gap: .3rem; padding: .4rem .75rem; border: 1px solid transparent; border-bottom: none;
      border-radius: var(--vp-radius-klein) var(--vp-radius-klein) 0 0; color: var(--vp-text-leise); text-decoration: none; }
    .ansichten a[aria-current=page] { background: var(--vp-flaeche); border-color: var(--vp-rand); color: var(--vp-text); font-weight: 600; margin-bottom: -1px; }
    .zahl { font-size: .72rem; background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); border-radius: 999px; padding: 0 .4rem; font-weight: 600; }
    .zahl.warn { background: var(--vp-fehler-hell, #fde8e8); color: #7a1d1d; }
    .vs-filter .feld.breit { flex: 1 1 220px; }
    .raster { display: grid; grid-template-columns: minmax(0, 1fr) 19rem; gap: .75rem; align-items: start; }
    @media (max-width: 1100px) { .raster { grid-template-columns: 1fr; } }
    tr.ueberfaellig td:first-child { box-shadow: inset 3px 0 0 var(--vp-fehler); }
    .aufgaben { list-style: none; margin: 0; padding: 0; }
    .aufgaben li { display: flex; flex-direction: column; padding: .35rem 0; border-bottom: 1px solid var(--vp-rand); }
    .aufgaben li.ueberfaellig { box-shadow: inset 3px 0 0 var(--vp-fehler); padding-left: .45rem; }
  `],
})
export class VorgaengeComponent implements OnInit {
  private api = inject(VorgaengeApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private sitzung = inject(SitzungService);
  readonly frist = fristText;

  readonly ansichten: [Ansicht, string][] = [['MEINE', 'Meine'], ['UNZUGEWIESEN', 'Nicht zugewiesen'], ['OFFEN', 'Alle offenen'], ['UEBERFAELLIG', 'Überfällig'],
    ['ESKALIERT', 'Eskaliert'], ['WIEDERVORLAGE', 'Wiedervorlage fällig'], ['ABGESCHLOSSEN', 'Abgeschlossen']];
  readonly teamleitung = computed(() => this.sitzung.benutzer()?.rolle === 'TEAMLEITER');
  /** Startansicht: Teamleitung die Eskalationen, sonst die eigenen Vorgänge */
  readonly start = computed<Ansicht>(() => this.teamleitung() ? 'ESKALIERT' : 'MEINE');
  readonly ansicht = signal<Ansicht>('MEINE');
  readonly katalog = signal<Vorgangskataloge | null>(null);
  readonly liste = signal<Vorgangsliste | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly arbeitet = signal(false);
  filter = { art: '', prioritaet: '', abteilung: '', bearbeiter: '', q: '' };

  readonly prioListe = computed(() => Object.entries(this.katalog()?.prioritaeten ?? {}));
  readonly abtListe = computed(() => Object.entries(this.katalog()?.abteilungen ?? {}));
  readonly ansichtText = computed(() => this.ansichten.find(a => a[0] === this.ansicht())?.[1] ?? '');

  ngOnInit() {
    this.api.kataloge().then(k => this.katalog.set(k)).catch(e => this.fehler.set(fehlerAus(e).text));
    this.route.queryParamMap.subscribe(p => {
      const a = p.get('ansicht') as Ansicht | null;
      this.ansicht.set(a && this.ansichten.some(x => x[0] === a) ? a : this.start());
      this.filter = { art: p.get('art') ?? '', prioritaet: p.get('prioritaet') ?? '', abteilung: p.get('abteilung') ?? '', bearbeiter: p.get('bearbeiter') ?? '', q: p.get('q') ?? '' };
      this.laden();
    });
  }

  async laden() {
    this.arbeitet.set(true);
    this.fehler.set(null);
    try {
      this.liste.set(await this.api.liste({ ansicht: this.ansicht(), ...this.filter }));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  filtern() {
    const q: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(this.filter)) q[k] = v || null;
    this.router.navigate([], { queryParams: q, queryParamsHandling: 'merge' });
  }

  oeffnen(id: string) {
    this.router.navigate(['/vertrieb/vorgaenge', id]);
  }
}

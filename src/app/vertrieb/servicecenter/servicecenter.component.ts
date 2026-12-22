import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Anwesenheit, SERVICECENTER_STIL, ServicecenterApi, Servicecenteruebersicht } from './servicecenter-api.service';
import { ServiceDashboardComponent } from './service-dashboard.component';
import { PersonalComponent } from './personal.component';
import { AufgabenverteilungComponent } from './aufgabenverteilung.component';
import { EigeneWerteComponent } from './eigene-werte.component';
import { CoachingComponent } from './coaching.component';
import { PrognoseComponent } from './prognose.component';

type Ansicht = 'DASHBOARD' | 'PERSONAL' | 'VERTEILUNG' | 'PLANUNG' | 'WERTE' | 'COACHING';

/**
 * Servicecenter (Modul 4): Service-Dashboard, Teams und Mitarbeitende, Aufgabenverteilung (Teamleitung), persönliche Kennzahlen
 * und Stichproben-Coaching. Oben stellt jede Mitarbeiterin und jeder Mitarbeiter den eigenen Status ein.
 */
@Component({
  selector: 'vs-servicecenter',
  imports: [FormsModule, RouterLink, ServiceDashboardComponent, PersonalComponent, AufgabenverteilungComponent, EigeneWerteComponent, CoachingComponent, PrognoseComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Servicecenter</h1>
      @if (u()?.ich; as ich) {
        <span class="leise klein">{{ ich.teamName || 'ohne Team' }}@if (ich.standortText) { · {{ ich.standortText }} }</span>
        <div class="rechts status">
          <label for="sc-status"><span class="status-punkt" [class]="'status-punkt ' + ich.anwesenheit" aria-hidden="true"></span>Mein Status</label>
          <select id="sc-status" name="status" [ngModel]="ich.anwesenheit" (ngModelChange)="statusSetzen($event)" [disabled]="arbeitet()">
            @for (a of anwesenheiten(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select>
        </div>
      }
    </div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (u(); as u) {
      <nav class="reiter" aria-label="Bereiche des Servicecenters">
        @for (r of reiter(); track r[0]) {
          <a [routerLink]="[]" [queryParams]="{ ansicht: r[0] === 'DASHBOARD' ? null : r[0] }" [attr.aria-current]="ansicht() === r[0] ? 'page' : null">{{ r[1] }}</a>
        }
      </nav>
      @switch (ansicht()) {
        @case ('PERSONAL') { <vs-sc-personal [u]="u" /> }
        @case ('VERTEILUNG') { <vs-sc-verteilung /> }
        @case ('PLANUNG') { <vs-sc-prognose /> }
        @case ('WERTE') { <vs-sc-werte [u]="u" /> }
        @case ('COACHING') { <vs-sc-coaching [u]="u" /> }
        @default { <vs-sc-dashboard [u]="u" (zieleGeaendert)="u$.set($event)" /> }
      }
    } @else if (!fehler()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, SERVICECENTER_STIL, `
    .status { align-items: center; }
    .status label { font-size: .85rem; font-weight: 600; display: inline-flex; align-items: center; white-space: nowrap; }
    .status select { padding: .3rem .45rem; font-size: .875rem; }
  `],
})
export class ServicecenterComponent implements OnInit {
  private api = inject(ServicecenterApi);
  private route = inject(ActivatedRoute);
  private ui = inject(UiService);

  readonly u$ = signal<Servicecenteruebersicht | null>(null);
  readonly u = this.u$.asReadonly();
  readonly fehler = signal('');
  readonly arbeitet = signal(false);
  private readonly param = signal<string>('');

  readonly reiter = computed<[Ansicht, string][]>(() => {
    const r = this.u()?.rechte;
    const l: [Ansicht, string][] = [['DASHBOARD', 'Service-Dashboard'], ['PERSONAL', 'Teams & Mitarbeitende']];
    if (r?.aufgabenverteilung) l.push(['VERTEILUNG', 'Aufgabenverteilung']);
    if (r?.prognose) l.push(['PLANUNG', 'Prognose & Personalbedarf']);
    if (r?.eigeneWerte) l.push(['WERTE', 'Persönliche Kennzahlen']);
    if (r?.bewertungenSehen) l.push(['COACHING', 'Coaching']);
    return l;
  });
  readonly ansicht = computed<Ansicht>(() => {
    const p = this.param();
    return (this.reiter().find(r => r[0] === p)?.[0]) ?? 'DASHBOARD';
  });
  readonly anwesenheiten = computed(() => Object.entries(this.u()?.kataloge.anwesenheit ?? {}));

  ngOnInit() {
    this.route.queryParamMap.subscribe(q => this.param.set(q.get('ansicht') ?? ''));
    this.laden();
  }

  async laden() {
    try {
      this.u$.set(await this.api.uebersicht());
      this.fehler.set('');
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  async statusSetzen(a: Anwesenheit) {
    const u = this.u();
    if (!u) return;
    this.arbeitet.set(true);
    try {
      const ich = await this.api.anwesenheit(a);
      this.u$.set({ ...u, ich });
      this.ui.erfolg(`Ihr Status: ${ich.anwesenheitText}.`);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

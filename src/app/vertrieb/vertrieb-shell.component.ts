import { ChangeDetectionStrategy, Component, computed, HostListener, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { laufzeit } from '../core/laufzeit';
import { SitzungService } from '../core/services/sitzung.service';
import { UiService } from '../core/services/ui.service';
import { PostausgangComponent } from '../layout/postausgang.component';
import { DokumentBetrachterComponent } from '../shared/dokumente/dokument-betrachter.component';
import { ModalDirective } from '../shared/modal.directive';
import { SymbolComponent } from '../shared/symbol.component';
import { VERTRIEBSGEBIETE, WISSENSROLLEN } from '../core/models';
import { ROLLEN_TEXT } from './vertrieb-api.service';

/** Rahmen von VitaSale: kompakte Kopfleiste mit eigener Navigation, ohne Elemente der Kundensicht. */
@Component({
  selector: 'vs-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SymbolComponent, PostausgangComponent, DokumentBetrachterComponent, ModalDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#vs-inhalt">Zum Inhalt springen</a>
    <header class="vs-kopf">
      <a class="vs-marke" [routerLink]="sitzung.startseite()" aria-label="VitaSale – Startseite">
        <span class="vs-zeichen" aria-hidden="true">V</span><span class="vs-name">Vita<strong>Sale</strong></span>
        <span class="vs-intern">intern</span>
      </a>
      <nav class="vs-nav" aria-label="VitaSale">
        @if (leads()) {
          <a routerLink="/vertrieb" routerLinkActive="aktiv" [routerLinkActiveOptions]="{ exact: true }"><vp-symbol name="layout-dashboard" [groesse]="16" /> Pipeline</a>
          <a routerLink="/vertrieb/leads" routerLinkActive="aktiv" [routerLinkActiveOptions]="{ exact: true }"><vp-symbol name="list-checks" [groesse]="16" /> Leads</a>
          <a routerLink="/vertrieb/cockpit" routerLinkActive="aktiv"><vp-symbol name="gauge" [groesse]="16" /> Cockpit</a>
        }
        @if (partner()) {
          @if (leads()) { <span class="vs-trenner" aria-hidden="true"></span> }
          <a routerLink="/vertrieb/partner" routerLinkActive="aktiv" [routerLinkActiveOptions]="{ exact: true }"><vp-symbol name="briefcase-business" [groesse]="16" /> Partner</a>
          <a routerLink="/vertrieb/partner/uebersicht" routerLinkActive="aktiv"><vp-symbol name="activity" [groesse]="16" /> Partner-Dashboard</a>
          <a routerLink="/vertrieb/portalnachrichten" routerLinkActive="aktiv"><vp-symbol name="mail" [groesse]="16" /> Partnerportal</a>
        }
        @if (verguetung()) {
          @if (leads() || partner()) { <span class="vs-trenner" aria-hidden="true"></span> }
          <a routerLink="/vertrieb/verguetung" routerLinkActive="aktiv"><vp-symbol name="file-text" [groesse]="16" /> Vergütung</a>
        }
        @if (kundenservice()) {
          <a routerLink="/vertrieb/kunden" routerLinkActive="aktiv"><vp-symbol name="users" [groesse]="16" /> Kunden 360°</a>
          <a routerLink="/vertrieb/kontakte" routerLinkActive="aktiv"><vp-symbol name="headset" [groesse]="16" /> Kontakte</a>
          <a routerLink="/vertrieb/vorgaenge" routerLinkActive="aktiv"><vp-symbol name="folder-open" [groesse]="16" /> Vorgänge</a>
        }
        @if (beschwerdemanagement()) { <a routerLink="/vertrieb/vorgaenge" routerLinkActive="aktiv"><vp-symbol name="folder-open" [groesse]="16" /> Vorgänge</a> }
        @if (beschwerdemanagement() || r() === 'TEAMLEITER') { <a routerLink="/vertrieb/beschwerden" routerLinkActive="aktiv"><vp-symbol name="message-square-text" [groesse]="16" /> Beschwerden</a> }
        @if (marketing()) { <a routerLink="/vertrieb/marketing" routerLinkActive="aktiv"><vp-symbol name="megaphone" [groesse]="16" /> Marketing</a> }
        @if (kundenservice() || crmAdmin()) { <a routerLink="/vertrieb/servicecenter" routerLinkActive="aktiv"><vp-symbol name="gauge" [groesse]="16" /> Servicecenter</a> }
        @if (crmAdmin()) { <a routerLink="/vertrieb/einstellungen/vorgaenge" routerLinkActive="aktiv"><vp-symbol name="settings" [groesse]="16" /> Vorgangsmanagement</a> }
        @if (wissen()) { <a routerLink="/vertrieb/wissen" routerLinkActive="aktiv"><vp-symbol name="book-open-text" [groesse]="16" /> Wissen</a> }
        @if (ki()) { <a routerLink="/vertrieb/ki" routerLinkActive="aktiv"><vp-symbol name="sparkles" [groesse]="16" /> KI-Assistenz</a> }
        @if (berichte()) { <a routerLink="/vertrieb/berichte" routerLinkActive="aktiv"><vp-symbol name="bar-chart-3" [groesse]="16" /> Berichte</a> }
        @if (datenschutz()) { <a routerLink="/vertrieb/datenschutz" routerLinkActive="aktiv"><vp-symbol name="shield-check" [groesse]="16" /> Datenschutz</a> }
        @if (protokoll()) { <a routerLink="/vertrieb/protokoll" routerLinkActive="aktiv"><vp-symbol name="scroll-text" [groesse]="16" /> Protokoll</a> }
      </nav>
      @if (leads()) { <a class="btn akzent klein vs-neu" routerLink="/vertrieb/leads/neu"><vp-symbol name="plus" [groesse]="16" /> Neuer Lead</a> }
      @if (partnerAnlegen()) { <a class="btn akzent klein vs-neu" routerLink="/vertrieb/partner/neu"><vp-symbol name="plus" [groesse]="16" /> Neuer Partner</a> }
      <div class="vs-person">
        <span class="vs-wer"><strong>{{ name() }}</strong><span>{{ rolle() }}@if (gebiete()) { · {{ gebiete() }} }</span></span>
        <span class="vs-zeit" [class.warnen]="sitzung.restSekunden() <= 120" title="Abmeldung nach 15 Minuten ohne Aktivität"><vp-symbol name="clock" [groesse]="14" /> {{ restzeit() }}</span>
        <button type="button" class="btn klein vs-ab" (click)="sitzung.abmelden('manuell')"><vp-symbol name="log-out" [groesse]="15" /> Abmelden</button>
      </div>
    </header>
    <main id="vs-inhalt" class="vs-inhalt" tabindex="-1"><router-outlet /></main>
    <vp-dokument-betrachter />
    @if (demo) { <vp-postausgang /> }
    <div class="toasts" aria-live="assertive">
      @for (h of ui.hinweise(); track h.id) {
        <div class="toast {{ h.art }}" role="status"><span>{{ h.text }}</span><button type="button" (click)="ui.schliessen(h.id)" aria-label="Hinweis schließen">×</button></div>
      }
    </div>
    @if (ui.dialog(); as d) {
      <dialog vpModal class="dialog" role="alertdialog" aria-labelledby="dialog-titel" aria-describedby="dialog-text" (vpAbbrechen)="d.aufloesen(false)">
        <h2 id="dialog-titel">{{ d.titel }}</h2>
        <p id="dialog-text">{{ d.text }}</p>
        <div class="aktionen rechts">
          <button type="button" class="btn" (click)="d.aufloesen(false)" [attr.autofocus]="d.gefaehrlich ? '' : null">{{ d.abbrechen }}</button>
          <button type="button" class="btn primaer" [class.gefahr]="d.gefaehrlich" (click)="d.aufloesen(true)" [attr.autofocus]="d.gefaehrlich ? null : ''">{{ d.bestaetigen }}</button>
        </div>
      </dialog>
    }
  `,
  styles: [`
    :host { display: block; min-height: 100vh; background: #eef1f1; font-size: .9375rem; }
    .vs-kopf { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; padding: .45rem 1rem; background: var(--vp-primaer-dunkel); color: #fff; }
    .vs-marke { display: flex; align-items: center; gap: .45rem; color: #fff; text-decoration: none; margin-right: .5rem; }
    .vs-zeichen { width: 1.65rem; height: 1.65rem; border-radius: var(--vp-radius-klein); background: var(--vp-akzent); color: var(--vp-primaer-dunkel); display: grid; place-items: center; font-weight: 800; }
    .vs-name { font-size: 1.1rem; letter-spacing: .01em; }
    .vs-intern { font-size: .7rem; text-transform: uppercase; letter-spacing: .08em; border: 1px solid rgba(255,255,255,.45); border-radius: var(--vp-radius-klein); padding: 0 .35rem; }
    .vs-nav { display: flex; gap: .15rem; }
    .vs-nav a { color: #d7ecea; text-decoration: none; padding: .35rem .65rem; border-radius: var(--vp-radius-klein); display: inline-flex; align-items: center; gap: .35rem; }
    .vs-nav a:hover { background: rgba(255,255,255,.1); color: #fff; }
    .vs-nav a.aktiv { background: #fff; color: var(--vp-primaer-dunkel); font-weight: 600; }
    .vs-trenner { width: 1px; background: rgba(255,255,255,.35); margin: .2rem .35rem; }
    .vs-person { margin-left: auto; display: flex; align-items: center; gap: .75rem; }
    .vs-wer { display: flex; flex-direction: column; line-height: 1.2; font-size: .8125rem; text-align: right; }
    .vs-wer span { color: #cfe5e2; }
    .vs-zeit { font-size: .8125rem; color: #cfe5e2; display: inline-flex; gap: .25rem; align-items: center; }
    .vs-zeit.warnen { color: var(--vp-akzent); font-weight: 700; }
    .vs-ab { background: transparent; color: #fff; border-color: rgba(255,255,255,.5); }
    .vs-ab:hover { background: rgba(255,255,255,.12); }
    .vs-inhalt { padding: 1rem; max-width: 1600px; margin: 0 auto; }
    .vs-inhalt:focus { outline: none; }
  `],
})
export class VertriebShellComponent {
  readonly sitzung = inject(SitzungService);
  /** Bestätigungen und Fehlermeldungen (UiService) – wie im Portal */
  readonly ui = inject(UiService);
  readonly demo = laufzeit.demo;
  readonly name = computed(() => { const b = this.sitzung.benutzer(); return b ? b.vorname + ' ' + b.nachname : ''; });
  readonly rolle = computed(() => ROLLEN_TEXT[this.sitzung.benutzer()?.rolle ?? ''] ?? '');
  readonly r = computed(() => this.sitzung.benutzer()?.rolle ?? '');
  readonly leads = computed(() => ['VERTRIEB', 'AUSSENDIENST', 'VERTRIEBSLEITUNG'].includes(this.r()));
  readonly partner = computed(() => ['PARTNERBETREUER', 'COMPLIANCE', 'VERTRIEBSLEITUNG'].includes(this.r()));
  readonly partnerAnlegen = computed(() => ['PARTNERBETREUER', 'VERTRIEBSLEITUNG'].includes(this.r()));
  readonly verguetung = computed(() => ['ABRECHNUNG', 'COMPLIANCE', 'VERTRIEBSLEITUNG'].includes(this.r()));
  readonly kundenservice = computed(() => ['KUNDENBERATER', 'SERVICECENTER', 'TEAMLEITER'].includes(this.r()));
  readonly crmAdmin = computed(() => this.r() === 'CRM_ADMINISTRATOR');
  readonly beschwerdemanagement = computed(() => this.r() === 'BESCHWERDEMANAGEMENT');
  readonly marketing = computed(() => ['MARKETING', 'COMPLIANCE'].includes(this.r()));
  readonly wissen = computed(() => (WISSENSROLLEN as readonly string[]).includes(this.r()));
  readonly berichte = computed(() => ['VERTRIEBSCONTROLLING', 'TEAMLEITER', 'MARKETING', 'VERTRIEBSLEITUNG', 'BESCHWERDEMANAGEMENT'].includes(this.r()));
  /** KI-Assistenz: alle, die KI-Vorschläge nutzen oder überwachen */
  readonly ki = computed(() => ['KUNDENBERATER', 'SERVICECENTER', 'TEAMLEITER', 'CRM_ADMINISTRATOR', 'COMPLIANCE', 'AUDITOR', 'BESCHWERDEMANAGEMENT', 'WISSENSREDAKTION'].includes(this.r()));
  readonly datenschutz = computed(() => ['DATENSCHUTZ', 'AUDITOR', 'CRM_ADMINISTRATOR'].includes(this.r()));
  readonly protokoll = computed(() => ['AUDITOR', 'COMPLIANCE', 'VERTRIEBSLEITUNG'].includes(this.r()));
  readonly gebiete = computed(() => {
    const g = this.sitzung.benutzer()?.gebiete ?? [];
    if (g.length) return g.map(x => VERTRIEBSGEBIETE[x] ?? x).join(', ');
    return ['VERTRIEBSLEITUNG', 'COMPLIANCE', 'AUDITOR', 'ABRECHNUNG'].includes(this.r()) ? 'alle Gebiete' : '';
  });
  readonly restzeit = computed(() => {
    const s = this.sitzung.restSekunden();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  @HostListener('document:click')
  @HostListener('document:keydown')
  aktivitaet() {
    if (this.sitzung.angemeldet()) this.sitzung.aktivitaet();
  }
}

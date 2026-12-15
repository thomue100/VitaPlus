import { ChangeDetectionStrategy, Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { laufzeit } from '../core/laufzeit';
import { SitzungService } from '../core/services/sitzung.service';
import { PostausgangComponent } from '../layout/postausgang.component';
import { SymbolComponent } from '../shared/symbol.component';
import { ROLLEN_TEXT, VertriebApi } from './vertrieb-api.service';

/** Rahmen von VitaSale: kompakte Kopfleiste mit eigener Navigation, ohne Elemente der Kundensicht. */
@Component({
  selector: 'vs-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SymbolComponent, PostausgangComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#vs-inhalt">Zum Inhalt springen</a>
    <header class="vs-kopf">
      <a class="vs-marke" routerLink="/vertrieb" aria-label="VitaSale – Pipeline">
        <span class="vs-zeichen" aria-hidden="true">V</span><span class="vs-name">Vita<strong>Sale</strong></span>
        <span class="vs-intern">intern</span>
      </a>
      <nav class="vs-nav" aria-label="VitaSale">
        <a routerLink="/vertrieb" routerLinkActive="aktiv" [routerLinkActiveOptions]="{ exact: true }"><vp-symbol name="layout-dashboard" [groesse]="16" /> Pipeline</a>
        <a routerLink="/vertrieb/leads" routerLinkActive="aktiv" [routerLinkActiveOptions]="{ exact: true }"><vp-symbol name="list-checks" [groesse]="16" /> Leads</a>
        <a routerLink="/vertrieb/cockpit" routerLinkActive="aktiv"><vp-symbol name="gauge" [groesse]="16" /> Cockpit</a>
      </nav>
      <a class="btn akzent klein vs-neu" routerLink="/vertrieb/leads/neu"><vp-symbol name="plus" [groesse]="16" /> Neuer Lead</a>
      <div class="vs-person">
        <span class="vs-wer"><strong>{{ name() }}</strong><span>{{ rolle() }}@if (gebiete()) { · {{ gebiete() }} }</span></span>
        <span class="vs-zeit" [class.warnen]="sitzung.restSekunden() <= 120" title="Abmeldung nach 15 Minuten ohne Aktivität"><vp-symbol name="clock" [groesse]="14" /> {{ restzeit() }}</span>
        <button type="button" class="btn klein vs-ab" (click)="sitzung.abmelden('manuell')"><vp-symbol name="log-out" [groesse]="15" /> Abmelden</button>
      </div>
    </header>
    <main id="vs-inhalt" class="vs-inhalt" tabindex="-1"><router-outlet /></main>
    @if (demo) { <vp-postausgang /> }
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
export class VertriebShellComponent implements OnInit {
  readonly sitzung = inject(SitzungService);
  private api = inject(VertriebApi);
  readonly demo = laufzeit.demo;
  readonly name = computed(() => { const b = this.sitzung.benutzer(); return b ? b.vorname + ' ' + b.nachname : ''; });
  readonly rolle = computed(() => ROLLEN_TEXT[this.sitzung.benutzer()?.rolle ?? ''] ?? '');
  readonly gebiete = signal('');
  readonly restzeit = computed(() => {
    const s = this.sitzung.restSekunden();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  async ngOnInit() {
    try {
      const k = await this.api.kataloge(true);
      this.gebiete.set(k.ich.gebiete.map(g => k.gebiete[g]?.split(' (')[0] ?? g).join(', ') || (k.ich.rolle === 'VERTRIEBSLEITUNG' ? 'alle Gebiete' : ''));
    } catch { /* Anzeige ohne Gebiete */ }
  }

  @HostListener('document:click')
  @HostListener('document:keydown')
  aktivitaet() {
    if (this.sitzung.angemeldet()) this.sitzung.aktivitaet();
  }
}

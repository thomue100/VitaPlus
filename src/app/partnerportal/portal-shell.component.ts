import { ChangeDetectionStrategy, Component, computed, effect, HostListener, inject, OnDestroy } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { laufzeit } from '../core/laufzeit';
import { SitzungService } from '../core/services/sitzung.service';
import { PostausgangComponent } from '../layout/postausgang.component';
import { DokumentBetrachterComponent } from '../shared/dokumente/dokument-betrachter.component';
import { SymbolComponent } from '../shared/symbol.component';
import { PortalApi } from './portal-api.service';
import { PortalZustand } from './portal-teile';

/** Rahmen des Partnerportals: eigene Kopfleiste und Navigation für externe Partner, ohne Elemente der Kundensicht oder von VitaSale. */
@Component({
  selector: 'pp-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SymbolComponent, PostausgangComponent, DokumentBetrachterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#pp-inhalt">Zum Inhalt springen</a>
    <header class="pp-leiste">
      <div class="pp-leiste-innen">
        <a class="pp-marke" [routerLink]="drin() ? '/partnerportal' : '/partnerportal/anmelden'" aria-label="Partnerportal der VitaPlus – Startseite">
          <span class="pp-zeichen" aria-hidden="true">V+</span>
          <span class="pp-name">VitaPlus <span>Partnerportal</span></span>
        </a>
        @if (drin()) {
          <div class="pp-person">
            <a class="pp-glocke" routerLink="/partnerportal/benachrichtigungen" [attr.aria-label]="'Benachrichtigungen' + (zustand.ungelesen() ? ', ' + zustand.ungelesen() + ' ungelesen' : '')">
              <vp-symbol name="bell" [groesse]="18" />@if (zustand.ungelesen()) { <span class="pp-zahl" aria-hidden="true">{{ zustand.ungelesen() }}</span> }
            </a>
            <span class="pp-wer"><strong>{{ name() }}</strong><span>{{ rolleText() }}</span></span>
            <span class="pp-zeit" [class.warnen]="sitzung.restSekunden() <= 120" title="Abmeldung nach 15 Minuten ohne Aktivität"><vp-symbol name="clock" [groesse]="14" /> {{ restzeit() }}</span>
            <button type="button" class="btn klein pp-ab" (click)="sitzung.abmelden('manuell')"><vp-symbol name="log-out" [groesse]="15" /> Abmelden</button>
          </div>
        } @else if (sitzung.angemeldet() && sitzung.istPortal()) {
          <div class="pp-person"><button type="button" class="btn klein pp-ab" (click)="sitzung.abmelden('manuell')"><vp-symbol name="log-out" [groesse]="15" /> Abmelden</button></div>
        }
      </div>
      @if (drin()) {
        <nav class="pp-nav" aria-label="Partnerportal">
          <a routerLink="/partnerportal" routerLinkActive="aktiv" [routerLinkActiveOptions]="{ exact: true }"><vp-symbol name="layout-dashboard" [groesse]="16" /> Übersicht</a>
          <a routerLink="/partnerportal/vermittlungen" routerLinkActive="aktiv"><vp-symbol name="users" [groesse]="16" /> Vermittlungen</a>
          <a routerLink="/partnerportal/abrechnungen" routerLinkActive="aktiv"><vp-symbol name="file-text" [groesse]="16" /> Abrechnungen</a>
          <a routerLink="/partnerportal/dokumente" routerLinkActive="aktiv"><vp-symbol name="book-open-text" [groesse]="16" /> Dokumente</a>
          <a routerLink="/partnerportal/nachrichten" routerLinkActive="aktiv"><vp-symbol name="mail" [groesse]="16" /> Nachrichten</a>
          <a routerLink="/partnerportal/unternehmen" routerLinkActive="aktiv"><vp-symbol name="briefcase-business" [groesse]="16" /> {{ unternehmen() ? 'Unternehmen' : 'Meine Angaben' }}</a>
          <a routerLink="/partnerportal/konto" routerLinkActive="aktiv"><vp-symbol name="user-round" [groesse]="16" /> Mein Zugang</a>
        </nav>
      }
    </header>
    <main id="pp-inhalt" class="pp-inhalt" tabindex="-1"><router-outlet /></main>
    <footer class="pp-fuss">
      <span>VitaPlus Krankenkasse · Partnerportal für Vertriebspartner</span>
      <span>Fragen? Ihre Partnerbetreuung hilft gern – im Portal unter „Nachrichten“.</span>
    </footer>
    <vp-dokument-betrachter />
    @if (demo) { <vp-postausgang /> }
  `,
  styles: [`
    :host { display: flex; flex-direction: column; min-height: 100vh; background: #f5f3ee; }
    .pp-leiste { background: #fff; border-bottom: 1px solid var(--vp-rand); }
    .pp-leiste-innen { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; max-width: 1200px; margin: 0 auto; padding: .6rem 1rem; }
    .pp-marke { display: flex; align-items: center; gap: .55rem; text-decoration: none; color: var(--vp-primaer-dunkel); }
    .pp-zeichen { width: 2.1rem; height: 2.1rem; border-radius: 50%; background: var(--vp-primaer); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: .9rem; }
    .pp-name { font-size: 1.15rem; font-weight: 700; }
    .pp-name span { font-weight: 400; color: var(--vp-text-leise); }
    .pp-person { margin-left: auto; display: flex; align-items: center; gap: .9rem; }
    .pp-glocke { position: relative; color: var(--vp-primaer-dunkel); display: inline-flex; padding: .3rem; border-radius: 50%; }
    .pp-glocke:hover { background: var(--vp-primaer-hell); }
    .pp-zahl { position: absolute; top: -.2rem; right: -.35rem; background: var(--vp-fehler); color: #fff; border-radius: 1rem; font-size: .7rem; font-weight: 700; padding: 0 .35rem; }
    .pp-wer { display: flex; flex-direction: column; line-height: 1.2; font-size: .85rem; text-align: right; }
    .pp-wer span { color: var(--vp-text-leise); }
    .pp-zeit { font-size: .82rem; color: var(--vp-text-leise); display: inline-flex; gap: .25rem; align-items: center; }
    .pp-zeit.warnen { color: var(--vp-fehler); font-weight: 700; }
    .pp-nav { display: flex; gap: .25rem; flex-wrap: wrap; max-width: 1200px; margin: 0 auto; padding: 0 1rem; }
    .pp-nav a { color: var(--vp-text); text-decoration: none; padding: .55rem .75rem; border-bottom: 3px solid transparent; display: inline-flex; align-items: center; gap: .35rem; }
    .pp-nav a:hover { color: var(--vp-primaer-dunkel); }
    .pp-nav a.aktiv { border-bottom-color: var(--vp-primaer); color: var(--vp-primaer-dunkel); font-weight: 600; }
    .pp-inhalt { flex: 1; width: 100%; max-width: 1200px; margin: 0 auto; padding: 1.25rem 1rem 2rem; }
    .pp-inhalt:focus { outline: none; }
    .pp-fuss { display: flex; flex-wrap: wrap; gap: .5rem 2rem; justify-content: center; padding: 1rem; font-size: .82rem; color: var(--vp-text-leise); border-top: 1px solid var(--vp-rand); background: #fff; }
  `],
})
export class PortalShellComponent implements OnDestroy {
  readonly sitzung = inject(SitzungService);
  readonly zustand = inject(PortalZustand);
  private api = inject(PortalApi);
  private router = inject(Router);
  readonly demo = laufzeit.demo;
  /** Angemeldet im Portal mit eingerichteter Authenticator-App: Navigation zeigen */
  readonly drin = computed(() => this.sitzung.istPortal() && !!this.sitzung.benutzer()?.zweiFaktorAktiv);
  readonly unternehmen = computed(() => this.sitzung.benutzer()?.rolle === 'EXTERNER_PARTNER');
  readonly name = computed(() => { const b = this.sitzung.benutzer(); return b ? b.vorname + ' ' + b.nachname : ''; });
  readonly rolleText = computed(() => this.unternehmen() ? 'Partnerunternehmen' : 'Vermittler');
  readonly restzeit = computed(() => {
    const s = this.sitzung.restSekunden();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  private timer?: ReturnType<typeof setInterval>;
  private nav = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.zaehlen());

  constructor() {
    effect(() => { if (this.drin()) this.zaehlen(); });
    // Neuigkeiten bei geöffnetem Portal minütlich abfragen (verlängert die Sitzung nicht)
    this.timer = setInterval(() => { if (!document.hidden) this.zaehlen(); }, 60_000);
  }

  private async zaehlen() {
    if (!this.drin()) return;
    try {
      this.zustand.ungelesen.set((await this.api.benachrichtigungen(true)).ungelesen);
    } catch {
      /* Hintergrundabfrage – Fehler ignorieren */
    }
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.nav.unsubscribe();
  }

  @HostListener('document:click')
  @HostListener('document:keydown')
  aktivitaet() {
    if (this.sitzung.angemeldet()) this.sitzung.aktivitaet();
  }
}

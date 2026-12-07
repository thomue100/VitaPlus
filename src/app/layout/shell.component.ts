import { ChangeDetectionStrategy, Component, computed, effect, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Meldung } from '../core/models';
import { Api, BenachrichtigungService } from '../core/services/api.service';
import { PostfachApi } from '../core/services/service-api.service';
import { SitzungService } from '../core/services/sitzung.service';
import { UiService } from '../core/services/ui.service';
import { langsameAnfragen } from '../core/services/server-status';
import { UebersetzungPipe } from '../shared/pipes';
import { ChatComponent } from './chat.component';
import { PostausgangComponent } from './postausgang.component';
import { laufzeit } from '../core/laufzeit';
import { KONTAKT, telLink } from '../core/konfiguration';
import { jetztIso } from '../core/util/datum';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@angular/aria/menu';
import { ModalDirective } from '../shared/modal.directive';
import { CookieHinweisComponent, statistikErlaubt } from './cookie-hinweis.component';
import { DokumentBetrachterComponent } from '../shared/dokumente/dokument-betrachter.component';
import { SymbolComponent } from '../shared/symbol.component';
import { LogoComponent } from '../shared/logo.component';

interface NavEintrag { route: string; symbol: string; schluessel: string; zaehler?: () => number }
interface NavGruppe { schluessel: string; symbol: string; eintraege: NavEintrag[] }

@Component({
  selector: 'vp-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, UebersetzungPipe, ChatComponent, SymbolComponent, LogoComponent, PostausgangComponent, DokumentBetrachterComponent, CookieHinweisComponent, Menu, MenuContent, MenuItem, MenuTrigger, ModalDirective],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent implements OnInit {
  /** Demo-Werkzeuge laut Laufzeitkonfiguration */
  readonly demo = laufzeit.demo;
  /** Kontaktdaten aus der zentralen Konfiguration (wie Kontaktseite und Impressum) */
  readonly kontakt = KONTAKT;
  readonly kontaktTel = telLink(KONTAKT.telefon);
  readonly sitzung = inject(SitzungService);
  readonly ui = inject(UiService);
  /** Anfragen an das echte Backend, die noch auf den Serverstart warten */
  readonly langsameAnfragen = langsameAnfragen;
  private api = inject(Api);
  private router = inject(Router);
  private postfach = inject(PostfachApi);
  private benachrichtigung = inject(BenachrichtigungService);

  readonly meldungen = signal<Meldung[]>([]);
  readonly wartung = signal<string | null>(null);
  readonly ausgeblendet = signal<string[]>(JSON.parse(localStorage.getItem('vp_meldungen_aus') || '[]'));
  /** Aktueller Pfad: allgemeine Hinweise erscheinen nur auf Einstiegsseiten, Störungen überall */
  readonly pfad = signal(location.pathname);
  readonly menueOffen = signal(false);
  readonly navOffen = signal(false);
  suchbegriff = '';

  readonly ungelesen = this.postfach.ungelesen;
  readonly benachrichtigungen = this.benachrichtigung.ungelesen;
  readonly restzeit = computed(() => {
    const s = this.sitzung.restSekunden();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  readonly initialen = computed(() => { const b = this.sitzung.benutzer(); return b ? `${b.vorname?.[0] ?? ''}${b.nachname?.[0] ?? ''}`.toUpperCase() : ''; });
  readonly warnen = computed(() => this.sitzung.angemeldet() && this.sitzung.restSekunden() <= 120);
  readonly sichtbareMeldungen = computed(() => {
    const einstieg = ['/', '/start', '/anmelden'].includes(this.pfad());
    return this.meldungen().filter(m => !this.ausgeblendet().includes(m.id) && (m.typ !== 'INFO' || einstieg)).slice(0, 2);
  });

  /** Immer sichtbare Einträge oberhalb der Gruppen: das, was Versicherte am häufigsten brauchen */
  readonly versichertenSchnellzugriff: NavEintrag[] = [
    { route: '/start', symbol: 'house', schluessel: 'nav.start' },
    { route: '/postfach', symbol: 'inbox', schluessel: 'nav.postfach', zaehler: () => this.ungelesen() },
    { route: '/vorgaenge', symbol: 'list-checks', schluessel: 'nav.vorgaenge' },
  ];

  /** Fachlich gegliederte Gruppen zum Aufklappen */
  readonly versichertenNavigation: NavGruppe[] = [
    { schluessel: 'nav.gruppe.antraege', symbol: 'file-text', eintraege: [
      { route: '/antraege', symbol: 'file-text', schluessel: 'nav.antraege' },
      { route: '/erstattung', symbol: 'receipt-euro', schluessel: 'nav.erstattung' },
      { route: '/krankmeldung', symbol: 'thermometer', schluessel: 'nav.krankmeldung' },
      { route: '/krankengeld', symbol: 'hand-coins', schluessel: 'nav.krankengeld' },
      { route: '/pflege', symbol: 'heart-handshake', schluessel: 'nav.pflege' },
      { route: '/leistungen', symbol: 'book-open-text', schluessel: 'nav.leistungen' },
    ] },
    { schluessel: 'nav.gruppe.versicherung', symbol: 'shield-check', eintraege: [
      { route: '/versicherung', symbol: 'shield-check', schluessel: 'nav.versicherung' },
      { route: '/familie', symbol: 'users', schluessel: 'nav.familie' },
      { route: '/gesundheitskarte', symbol: 'id-card', schluessel: 'nav.karte' },
      { route: '/beitraege', symbol: 'piggy-bank', schluessel: 'nav.beitraege' },
      { route: '/zuzahlungen', symbol: 'wallet', schluessel: 'nav.zuzahlungen' },
    ] },
    { schluessel: 'nav.gruppe.gesundheit', symbol: 'stethoscope', eintraege: [
      { route: '/bonus', symbol: 'trophy', schluessel: 'nav.bonus' },
      { route: '/vorsorge', symbol: 'stethoscope', schluessel: 'nav.vorsorge' },
      { route: '/kurse', symbol: 'dumbbell', schluessel: 'nav.kurse' },
      { route: '/digital', symbol: 'smartphone', schluessel: 'nav.digital' },
      { route: '/arztsuche', symbol: 'map-pin', schluessel: 'nav.arztsuche' },
      { route: '/termine', symbol: 'calendar-clock', schluessel: 'nav.termine' },
    ] },
    { schluessel: 'nav.gruppe.dokumente', symbol: 'folder-open', eintraege: [
      { route: '/dokumente', symbol: 'folder-open', schluessel: 'nav.dokumente' },
      { route: '/epa', symbol: 'folder-heart', schluessel: 'nav.epa' },
      { route: '/patientenquittung', symbol: 'scroll-text', schluessel: 'nav.quittung' },
    ] },
    { schluessel: 'nav.gruppe.konto', symbol: 'user-round', eintraege: [
      { route: '/profil', symbol: 'user-round', schluessel: 'nav.profil' },
      { route: '/vollmachten', symbol: 'key-round', schluessel: 'nav.vollmachten' },
      { route: '/datenschutz-center', symbol: 'lock', schluessel: 'nav.datenschutz' },
      { route: '/einstellungen', symbol: 'settings', schluessel: 'nav.einstellungen' },
    ] },
    { schluessel: 'nav.gruppe.hilfe', symbol: 'life-buoy', eintraege: [
      { route: '/hilfe', symbol: 'life-buoy', schluessel: 'nav.hilfe' },
      { route: '/kontakt', symbol: 'phone', schluessel: 'nav.kontakt' },
    ] },
  ];

  /** Von Hand aufgeklappte Gruppen (bleiben im Browser gespeichert) */
  readonly aufgeklappt = signal<string[]>(this.aufgeklapptLaden());
  /** Gruppe der aktuellen Seite: Sie ist immer offen, damit der aktive Eintrag sichtbar bleibt */
  readonly aktiveGruppe = computed(() => {
    const p = this.pfad();
    return this.versichertenNavigation.find(g => g.eintraege.some(e => p === e.route || p.startsWith(e.route + '/')))?.schluessel ?? null;
  });

  /** Aktive Gruppe, die von Hand zugeklappt wurde (gilt bis zum nächsten Seitenwechsel) */
  readonly zugeklappteAktive = signal<string | null>(null);

  gruppeOffen(g: NavGruppe): boolean {
    const aktiv = this.aktiveGruppe() === g.schluessel && this.zugeklappteAktive() !== g.schluessel;
    return aktiv || this.aufgeklappt().includes(g.schluessel);
  }

  gruppeUmschalten(g: NavGruppe) {
    if (this.gruppeOffen(g)) {
      this.aufgeklappt.update(l => l.filter(x => x !== g.schluessel));
      if (this.aktiveGruppe() === g.schluessel) this.zugeklappteAktive.set(g.schluessel);
    } else {
      this.aufgeklappt.update(l => [...l, g.schluessel]);
      if (this.zugeklappteAktive() === g.schluessel) this.zugeklappteAktive.set(null);
    }
    try {
      localStorage.setItem('vp_nav_offen', JSON.stringify(this.aufgeklappt()));
    } catch {
      // Speicher nicht verfügbar: Zustand gilt nur bis zum Neuladen
    }
  }

  private aufgeklapptLaden(): string[] {
    try {
      const l = JSON.parse(localStorage.getItem('vp_nav_offen') || '[]');
      return Array.isArray(l) ? l.filter((x: unknown) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  readonly sbNavigation = [
    { route: '/sachbearbeitung', symbol: 'inbox', text: 'Postkorb' },
    { route: '/sachbearbeitung/versicherte', symbol: 'search', text: 'Versichertensuche' },
    { route: '/sachbearbeitung/frageboegen', symbol: 'clipboard-list', text: 'Fragebögen' },
  ];

  readonly adminNavigation = [
    { route: '/admin', symbol: 'activity', text: 'Betrieb & Monitoring' },
    { route: '/admin/kennzahlen', symbol: 'gauge', text: 'Service-Kennzahlen' },
    { route: '/admin/mitarbeitende', symbol: 'user-cog', text: 'Mitarbeitende & Rollen' },
    { route: '/admin/inhalte', symbol: 'message-square-text', text: 'Inhalte (FAQ & Meldungen)' },
    { route: '/admin/protokolle', symbol: 'clipboard-list', text: 'Protokolle' },
    { route: '/admin/feedback', symbol: 'star', text: 'Feedback' },
    { route: '/admin/system', symbol: 'server', text: 'System' },
  ];

  constructor() {
    effect(() => {
      const b = this.sitzung.benutzer();
      document.documentElement.dataset['kontrast'] = b?.hoherKontrast ? 'hoch' : 'normal';
      document.documentElement.lang = b?.sprache || 'de';
    });
  }

  private taktStand = '';
  private taktTimer?: ReturnType<typeof setInterval>;

  /** Regelmäßiger Abgleich bei geöffneter Anwendung: neue Bescheide, Rückfragen und Zahlungen sofort sichtbar machen. */
  private async takt() {
    if (this.sitzung.benutzer()?.rolle !== 'VERSICHERTER' || document.hidden) return;
    try {
      const r = await this.api.get<{ ungelesen: number; postfachUngelesen: number; neu: { titel: string; text: string }[]; stand: string }>('/api/takt', { seit: this.taktStand || undefined }, { hintergrund: true });
      if (this.taktStand) for (const n of r.neu) this.ui.info(`${n.titel}: ${n.text}`);
      // Stand in derselben Form wie das Backend (Ortszeit ohne Zone), nicht UTC
      this.taktStand = r.stand || this.taktStand || jetztIso();
      this.benachrichtigung.ungelesen.set(r.ungelesen);
      this.postfach.ungelesen.set(r.postfachUngelesen);
    } catch {
      /* Hintergrundabfrage – Fehler ignorieren */
    }
  }

  ngOnInit() {
    this.meldungenLaden();
    this.takt();
    this.taktTimer = setInterval(() => this.takt(), 15000);
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => {
      this.pfad.set((e as NavigationEnd).urlAfterRedirects.split('?')[0]);
      this.zugeklappteAktive.set(null);
      this.navOffen.set(false);
      this.menueOffen.set(false);
      if (this.sitzung.benutzer()?.rolle === 'VERSICHERTER') {
        this.postfach.zaehlerAktualisieren().catch(() => undefined);
        this.benachrichtigung.aktualisieren();
        if (statistikErlaubt()) this.api.post('/api/analyse', { seite: (e as NavigationEnd).urlAfterRedirects.split('?')[0] }).catch(() => undefined);
      }
      document.getElementById('inhalt')?.focus({ preventScroll: true });
    });
  }

  async meldungenLaden() {
    try {
      const r = await this.api.get<{ meldungen: Meldung[]; wartungsmodus: boolean; wartungstext: string }>('/api/inhalte/meldungen');
      this.meldungen.set(r.meldungen);
      this.wartung.set(r.wartungsmodus ? r.wartungstext : null);
    } catch {
      /* nicht kritisch */
    }
  }

  meldungAusblenden(id: string) {
    this.ausgeblendet.update(l => [...l, id]);
    localStorage.setItem('vp_meldungen_aus', JSON.stringify(this.ausgeblendet()));
  }

  suchen() {
    if (this.suchbegriff.trim().length < 2) return;
    this.router.navigate(['/suche'], { queryParams: { q: this.suchbegriff.trim() } });
  }

  async angemeldetBleiben() {
    await this.api.get('/api/auth/ich').catch(() => undefined);
    this.sitzung.aktivitaet();
  }

  abmelden() {
    this.sitzung.abmelden('manuell');
  }

  /** Sprunglink: Fokus auf den Hauptinhalt der aktuellen Seite, ohne Navigation */
  zumInhalt(e: Event) {
    e.preventDefault();
    const inhalt = document.getElementById('inhalt');
    inhalt?.focus({ preventScroll: true });
    inhalt?.scrollIntoView({ block: 'start' });
  }

  menuepunkt(wert: string | undefined) {
    if (wert === 'abmelden') this.abmelden();
    else if (wert) this.router.navigateByUrl(wert);
  }

  @HostListener('document:keydown', ['$event'])
  tastatur(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      this.menueOffen.set(false);
      this.navOffen.set(false);
    }
  }

  @HostListener('document:click')
  @HostListener('document:keydown')
  aktivitaet() {
    if (this.sitzung.angemeldet()) this.sitzung.aktivitaet();
  }
}

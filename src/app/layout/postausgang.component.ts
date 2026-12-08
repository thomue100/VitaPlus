import { afterNextRender, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, Injector, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AusgehendeNachricht, Kassenwahlmeldung } from '../core/models';
import type { DemoStatus, KassenwahlDemo, Testausweis, ZusatzbeitragErhoehung } from '../core/api-typen';
import { Api } from '../core/services/api.service';
import { fehlertext } from '../core/services/auth.interceptor';
import { UiService } from '../core/services/ui.service';
import { SymbolComponent } from '../shared/symbol.component';
import { pdfHerunterladen } from '../shared/pdf';
import { qrCode } from '../core/util/qr';
import { formatDatum, zeitVersatzSetzen } from '../core/util/datum';
import { anEchtesBackend } from '../core/laufzeit';
import { Tab, TabList, TabPanel, Tabs } from '@angular/aria/tabs';

/**
 * Demo-Umgebung: zeigt, was die Kasse per E-Mail, SMS oder Brief „versendet“ hat
 * (Sicherheitscodes, Links zum Zurücksetzen des Passworts, Aktivierungscodes, Mitgliedsbestätigungen).
 */
@Component({
  selector: 'vp-postausgang',
  imports: [SymbolComponent, Tabs, TabList, Tab, TabPanel],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <button #knopf type="button" class="postausgang-knopf" (click)="umschalten()" [attr.aria-expanded]="offen()" aria-controls="postausgang-liste"
      title="Demo-Umgebung: Hier landen E-Mails, SMS und Briefe, die an Sie verschickt werden.">
      <vp-symbol name="mail" [groesse]="18" /> <span class="text">Demo</span><span class="sr-only">: E-Mail, SMS und Testdaten</span>
      @if (ungelesen()) { <span class="zaehlpunkt">{{ ungelesen() }}</span> }
    </button>
    @if (offen()) {
      <section #panel id="postausgang-liste" class="postausgang-panel" role="dialog" aria-labelledby="demo-titel" (keydown.escape)="schliessen()">
        <header><strong id="demo-titel">Demo-Umgebung</strong><button type="button" class="btn link klein" (click)="schliessen()" aria-label="Demo-Umgebung schließen"><vp-symbol name="x" [groesse]="18" /></button></header>
        <!-- Reiter nach WAI-ARIA (Angular Aria): Pfeiltasten wechseln, Pos1/Ende springen -->
        <div ngTabs>
          <div class="demo-reiter" ngTabList [(selectedTab)]="reiter" selectionMode="follow" aria-label="Bereiche der Demo-Umgebung">
            <button type="button" ngTab value="post" [class.aktiv]="reiter() === 'post'">E-Mail, SMS &amp; Briefe @if (ungelesen()) { ({{ ungelesen() }}) }</button>
            <button type="button" ngTab value="test" [class.aktiv]="reiter() === 'test'">Testdaten</button>
          </div>
        <div ngTabPanel value="test" [hidden]="reiter() !== 'test'">
          <section class="werkzeuge">
            <h3>Hintergrundverarbeitung</h3>
            <p class="klein leise">Anträge werden nach kurzer Zeit automatisch bearbeitet. Mit dem Zeitraffer vergeht für alle offenen Vorgänge sofort eine Stunde.</p>
            @if (status(); as st) { <p class="klein">{{ st.inVerarbeitung }} Vorgang/Vorgänge in Bearbeitung, {{ st.auszahlungOffen }} Auszahlung(en) ausstehend</p> }
            <button type="button" class="btn klein" (click)="zeitraffer()" [disabled]="beschaeftigt()"><vp-symbol name="clock" [groesse]="16" /> Eine Stunde vorspulen</button>

            <h3>Demo-Datum</h3>
            <p class="klein leise">Verschiebt das Datum dieses Testbestands, z. B. um Altersgrenzen, Fristen oder den Jahreswechsel zu prüfen. Anmeldung und Codes bleiben auf der echten Uhr.</p>
            @if (status(); as st) { <p class="klein">Heute in der Demo: <strong>{{ st.heute ? datumText(st.heute) : '–' }}</strong>@if (st.zeitVersatzTage) { (+{{ st.zeitVersatzTage }} Tage) }</p> }
            <div class="werkzeug-liste">
              <button type="button" class="btn klein" (click)="demoZeit({ tage: 30 })" [disabled]="beschaeftigt()">+ 30 Tage</button>
              <button type="button" class="btn klein" (click)="demoZeit({ tage: 365 })" [disabled]="beschaeftigt()">+ 1 Jahr</button>
              <button type="button" class="btn klein" (click)="demoZeit({ bis: jahreswechsel() })" [disabled]="beschaeftigt()">Zum 31.12.</button>
              <button type="button" class="btn klein link" (click)="demoZeit({ zuruecksetzen: true })" [disabled]="beschaeftigt()">Zurück auf heute</button>
            </div>

            <h3>Arztpraxis, Arbeitgeber &amp; Bank</h3>
            @if (echteDemoWerkzeuge) {
              <p class="klein leise">Simuliert, was Praxis, Arbeitgeber und Bank elektronisch übermitteln – für die angemeldete versicherte Person.</p>
              <div class="werkzeug-liste">
                <button type="button" class="btn klein" (click)="demoAktion('/api/demo/eau', { art: 'ERST', tage: 14 }, 'eAU der Praxis eingegangen')" [disabled]="beschaeftigt()">eAU: Erstbescheinigung (14 Tage)</button>
                <button type="button" class="btn klein" (click)="demoAktion('/api/demo/eau', { art: 'ERST', tage: 28 }, 'eAU der Praxis eingegangen')" [disabled]="beschaeftigt()">eAU: Erstbescheinigung (28 Tage)</button>
                <button type="button" class="btn klein" (click)="demoAktion('/api/demo/eau', { art: 'FOLGE', tage: 28 }, 'Folgebescheinigung eingegangen')" [disabled]="beschaeftigt()">eAU: Folgebescheinigung (28 Tage)</button>
                <button type="button" class="btn klein" (click)="demoAktion('/api/demo/entgeltbescheinigung', {}, 'Entgeltbescheinigung des Arbeitgebers eingegangen')" [disabled]="beschaeftigt()">Entgeltbescheinigung des Arbeitgebers</button>
                <button type="button" class="btn klein" (click)="demoAktion('/api/demo/ruecklastschrift', {}, 'Die Bank hat die letzte Lastschrift zurückgegeben')" [disabled]="beschaeftigt()">Bank: Rücklastschrift</button>
              </div>
              <p class="klein leise">Krankengeld gibt es ab der 7. Woche: zweimal 28 Tage bescheinigen (dazwischen Demo-Datum vorstellen), dann Entgeltbescheinigung.</p>
            } @else {
              <p class="klein leise">Nur mit dem echten Backend verfügbar.</p>
            }

            <h3>Andere Krankenkasse <span class="badge blau">Demo</span></h3>
            <p class="klein leise">Simuliert die andere Krankenkasse im elektronischen Meldeverfahren beim Kassenwechsel. Antwortet sie nicht, antwortet sie nach Ablauf der Rückmeldefrist von 14 Tagen von selbst (Demo-Datum vorstellen).</p>
            @for (m of offeneMeldungen(); track m.id) {
              <div class="meldung klein">
                <strong>{{ m.richtung === 'ZUGANG' ? 'Wechsel zur VitaPlus' : 'Wechsel weg' }}: {{ m.name }}</strong><br />
                {{ m.andereKasse }} (Demo) · {{ m.richtung === 'ZUGANG' ? 'Beginn' : 'Ende' }} {{ datumText(m.richtung === 'ZUGANG' ? m.beginnNeu : m.endeBisher) }} · Rückmeldung bis {{ datumText(m.rueckmeldungBis) }}
                <div class="aktionen-klein">
                  <button type="button" class="btn klein" (click)="kassenAntwort(m, 'BESTAETIGEN')" [disabled]="beschaeftigt()">{{ m.richtung === 'ZUGANG' ? 'Kündigungsbestätigung eingehen lassen' : 'Aufnahme bestätigen' }}</button>
                  <button type="button" class="btn klein link" (click)="kassenAntwort(m, 'ABLEHNEN')" [disabled]="beschaeftigt()">Ablehnen</button>
                </div>
              </div>
            } @empty { <p class="klein leise">Keine Meldung wartet auf Antwort. Meldungen entstehen beim Mitgliedsantrag mit bisheriger gesetzlicher Kasse und beim Wechsel eines Mitglieds.</p> }
            @if (kassenwahl(); as kw) { <p class="klein">Zusatzbeitrag der VitaPlus heute: <strong>{{ prozent(kw.zusatzbeitrag) }}</strong></p> }
            <button type="button" class="btn klein" (click)="zusatzbeitragErhoehen()" [disabled]="beschaeftigt()">Zusatzbeitrag zum nächsten Monat erhöhen (+0,3 Punkte)</button>
            <p class="klein leise">Alle Mitglieder erhalten einen Hinweisbrief auf ihr Sonderkündigungsrecht. Arbeitgeber rufen die Mitgliedsbescheinigung elektronisch bei der Krankenkasse ab.</p>

            <h3>Fragebögen per Brief</h3>
            <p class="klein leise">Die Kasse verschickt einen Fragebogen mit Einmal-PIN an die angemeldete versicherte Person. Den Brief mit PIN finden Sie im Postausgang.</p>
            <div class="werkzeug-liste">
              <button type="button" class="btn klein" (click)="demoAktion('/api/demo/einmalformulare', { typ: 'UNFALLFRAGEBOGEN', anlass: 'Uns liegt eine Abrechnung mit dem Hinweis auf einen Unfall vor (Notaufnahme).' }, 'Abrechnung mit Unfallhinweis eingegangen – Fragebogen per Brief verschickt')" [disabled]="beschaeftigt()">Abrechnung mit Unfallhinweis eingegangen</button>
              <button type="button" class="btn klein" (click)="demoAktion('/api/demo/einmalformulare', { typ: 'BESTANDSPRUEFUNG_FAMILIE', anlass: 'Bestandsprüfung der Familienversicherung (anlassbezogen)' }, 'Fragebogen zur Bestandsprüfung per Brief verschickt')" [disabled]="beschaeftigt()">Bestandsprüfung Familienversicherung</button>
              <button type="button" class="btn klein" (click)="demoAktion('/api/demo/einmalformulare', { typ: 'STATUSKLAERUNG', anlass: 'Ihr Arbeitgeber hat Sie zum Ende der Beschäftigung abgemeldet.' }, 'Abmeldung durch den Arbeitgeber – Fragebogen per Brief verschickt')" [disabled]="beschaeftigt()">Abmeldung durch Arbeitgeber</button>
              <button type="button" class="btn klein" (click)="demoAktion('/api/demo/einmalformulare', { typ: 'STATUSKLAERUNG', anlass: 'Die Agentur für Arbeit hat das Ende Ihres Leistungsbezugs gemeldet.' }, 'Ende des Leistungsbezugs – Fragebogen per Brief verschickt')" [disabled]="beschaeftigt()">Ende Leistungsbezug</button>
              <button type="button" class="btn klein" (click)="demoAktion('/api/demo/einmalformulare', { typ: 'EINKOMMENSANFRAGE', anlass: 'Überprüfung Ihrer Beiträge als freiwilliges Mitglied (§ 240 SGB V)' }, 'Einkommensanfrage per Brief verschickt')" [disabled]="beschaeftigt()">Einkommensanfrage (freiwillig Versicherte)</button>
            </div>

            <h3>Testausweise</h3>
            @if (echteDemoWerkzeuge) {
              <p class="klein leise">Für „Mit Online-Ausweis anmelden“ und die GesundheitsID. Drei falsche PINs sperren den Ausweis.</p>
              @if (testausweise().length) {
                <ul class="liste-ohne klein">
                  @for (a of testausweise(); track a.id) {
                    <li class="zeile"><span>{{ a.name }} – PIN <code>{{ a.pin }}</code>@if (a.gesperrt) { <span class="badge rot">gesperrt</span> }</span>
                      @if (a.gesperrt) { <button type="button" class="btn link klein" (click)="ausweisEntsperren(a.id)" [disabled]="beschaeftigt()">Entsperren (PUK)</button> }</li>
                  }
                </ul>
              } @else { <button type="button" class="btn klein" (click)="testausweiseLaden()">Testausweise anzeigen</button> }
            } @else {
              <p class="klein leise">Nur mit dem echten Backend verfügbar.</p>
            }

            <h3>Testfälle vorbereiten</h3>
            @if (status()?.rolle === 'VERSICHERTER') {
              <p class="klein leise">Legt für den angemeldeten Versicherten einen passenden Vorgang an.</p>
              <div class="werkzeug-liste">
                <button type="button" class="btn klein" (click)="szenario('RUECKFRAGE')" [disabled]="beschaeftigt()">Offene Rückfrage (Unterlagen nachreichen)</button>
                <button type="button" class="btn klein" (click)="szenario('ABLEHNUNG')" [disabled]="beschaeftigt()">Ablehnung (Widerspruch möglich)</button>
                <button type="button" class="btn klein" (click)="szenario('AUSZAHLUNG')" [disabled]="beschaeftigt()">Teilerstattung vor Auszahlung</button>
              </div>
            } @else { <p class="klein leise">Melden Sie sich als Versicherte/r an, um Testfälle vorzubereiten.</p> }

            <h3>Störung simulieren</h3>
            <label class="auswahl klein"><input type="checkbox" [checked]="status()?.stoerung" (change)="stoerung($any($event.target).checked)" /> Antragsannahme und Uploads sind „nicht erreichbar“ (HTTP 503)</label>

            <h3>Zurücksetzen</h3>
            <p class="klein leise">Stellt alle Testdaten, Testkonten und Vorgänge auf den Ausgangszustand zurück. Sie werden dabei abgemeldet.</p>
            <button type="button" class="btn klein gefahr" (click)="zuruecksetzen()" [disabled]="beschaeftigt()"><vp-symbol name="refresh-cw" [groesse]="16" /> Testdaten zurücksetzen</button>
          </section>
        </div>
        <div ngTabPanel value="post" [hidden]="reiter() !== 'post'">
        <p class="leise klein">Nachrichten, die die VitaPlus per E-Mail, SMS oder Post verschickt, erscheinen hier.</p>
        @for (n of liste(); track n.id) {
          <article class="ausgang" [class.neu]="!n.gelesen">
            <div class="ausgang-kopf">
              <span class="kanal" [attr.data-kanal]="n.kanal"><vp-symbol [name]="n.kanal === 'SMS' ? 'smartphone' : n.kanal === 'BRIEF' ? 'scroll-text' : 'mail'" [groesse]="16" />
                {{ n.kanal === 'EMAIL' ? 'E-Mail' : n.kanal === 'SMS' ? 'SMS' : 'Brief' }}</span>
              <span class="leise klein">{{ zeit(n.zeitpunkt) }}</span>
            </div>
            <p class="klein leise an">an {{ n.an }}</p>
            <h3>{{ n.betreff }}</h3>
            <p class="ausgang-text">{{ n.text }}</p>
            <div class="aktionen-klein">
              @if (n.link) { <button type="button" class="btn primaer klein" (click)="oeffnen(n)">{{ n.link.text }}</button> }
              @if (n.kanal === 'BRIEF') { <button type="button" class="btn klein" (click)="briefAlsPdf(n)"><vp-symbol name="download" [groesse]="16" /> Brief als PDF</button> }
            </div>
          </article>
        } @empty { <p class="leise">Noch keine Nachrichten.</p> }
        </div>
        </div>
      </section>
    }`,
  styles: [`
    :host { position: fixed; right: 7.25rem; bottom: 1rem; z-index: 650; display: flex; flex-direction: column; align-items: flex-end; }
    .postausgang-knopf { display: inline-flex; align-items: center; gap: .4rem; border: 1px dashed #8aa3a0; background: #fffdf4; color: #4c5a58; border-radius: var(--vp-radius); padding: .6rem .8rem;
      font: inherit; font-size: .9rem; font-weight: 700; cursor: pointer; box-shadow: 0 2px 8px rgba(16,40,44,.15); position: relative; }
    .postausgang-knopf .zaehlpunkt { position: absolute; top: -.4rem; left: -.4rem; }
    .postausgang-panel { position: absolute; right: -6.25rem; bottom: 3.25rem; width: min(420px, calc(100vw - 2rem)); max-height: min(70vh, 640px); overflow: auto; background: #fff;
      border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); box-shadow: 0 12px 36px rgba(16,40,44,.22); padding: 1rem; }
    header { display: flex; justify-content: space-between; align-items: center; }
    .ausgang { border: 1px solid var(--vp-rand); border-radius: 10px; padding: .75rem .9rem; margin-top: .6rem; }
    .ausgang.neu { border-color: var(--vp-primaer); background: #f4fbf9; }
    .ausgang-kopf { display: flex; justify-content: space-between; align-items: center; }
    .kanal { display: inline-flex; gap: .3rem; align-items: center; font-size: .85rem; font-weight: 700; color: var(--vp-primaer); }
    .kanal[data-kanal='SMS'] { color: #7c5cc4; } .kanal[data-kanal='BRIEF'] { color: #b26a00; }
    .an { margin: .15rem 0 0; }
    h3 { font-size: 1rem; margin: .3rem 0; }
    .ausgang-text { white-space: pre-line; font-size: .9rem; margin: 0 0 .6rem; }
    .aktionen-klein { display: flex; gap: .5rem; flex-wrap: wrap; }
    .demo-reiter { display: flex; gap: .25rem; border-bottom: 1px solid var(--vp-rand); margin: .5rem 0 .25rem; }
    .demo-reiter button { background: none; border: none; border-bottom: 3px solid transparent; padding: .4rem .6rem; font: inherit; font-weight: 600; color: var(--vp-text-leise); cursor: pointer; }
    .demo-reiter button.aktiv { color: var(--vp-primaer); border-bottom-color: var(--vp-primaer); }
    .werkzeuge h3 { font-size: .95rem; margin: 1rem 0 .25rem; }
    .werkzeuge p { margin: .2rem 0 .5rem; }
    .meldung { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .4rem .5rem; margin: 0 0 .4rem; }
    .meldung .aktionen-klein { margin-top: .3rem; }
    .werkzeug-liste { display: flex; flex-direction: column; gap: .35rem; align-items: flex-start; }
    .btn.gefahr { border-color: var(--vp-fehler); color: var(--vp-fehler); }
    @media (max-width: 640px) { :host { right: 4.75rem; } .postausgang-panel { right: -3.75rem; } .postausgang-knopf .text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); } }
  `],
})
export class PostausgangComponent implements OnInit, OnDestroy {
  readonly datumText = formatDatum;
  private api = inject(Api);
  private router = inject(Router);
  private ui = inject(UiService);
  readonly offen = signal(false);
  readonly reiter = signal<string | undefined>('post');
  readonly status = signal<DemoStatus | null>(null);
  readonly beschaeftigt = signal(false);
  readonly liste = signal<AusgehendeNachricht[]>([]);
  readonly ungelesen = computed(() => this.liste().filter(n => !n.gelesen).length);
  private timer?: ReturnType<typeof setInterval>;
  private knopf = viewChild<ElementRef<HTMLButtonElement>>('knopf');
  private panel = viewChild<ElementRef<HTMLElement>>('panel');
  private injector = inject(Injector);

  constructor() {
    // Beim Wechsel auf „Testdaten“ den aktuellen Stand laden
    effect(() => { if (this.reiter() === 'test' && this.offen()) { this.statusLaden(); this.kassenwahlLaden(); } });
  }

  ngOnInit() {
    this.laden();
    // Demo-Zeit des Bestands übernehmen (Datumsprüfungen und Grenzwerte im Frontend)
    this.statusLaden();
    this.timer = setInterval(() => this.laden(), 5000);
  }

  ngOnDestroy() {
    clearInterval(this.timer);
  }

  async laden() {
    try {
      this.liste.set(await this.api.get<AusgehendeNachricht[]>('/api/demo/postausgang'));
    } catch {
      /* nicht kritisch */
    }
  }

  /** Schließen per Knopf oder Escape; der Fokus kehrt zum Demo-Knopf zurück */
  schliessen() {
    this.offen.set(false);
    this.knopf()?.nativeElement.focus();
  }

  async umschalten() {
    this.offen.update(o => !o);
    // Fokus auf den aktiven Reiter, damit Tastatur und Screenreader im Bereich landen
    if (this.offen()) afterNextRender(() => this.panel()?.nativeElement.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus(), { injector: this.injector });
    // Beim Öffnen sofort aktualisieren, damit gerade verschickte Codes schon sichtbar sind
    if (this.offen()) await this.laden();
    if (this.offen() && this.ungelesen()) {
      await this.api.post('/api/demo/postausgang/gelesen').catch(() => undefined);
      setTimeout(() => this.laden(), 4000);
    }
  }

  async statusLaden() {
    try {
      const st = await this.api.get<DemoStatus>('/api/demo/status');
      this.status.set(st);
      zeitVersatzSetzen(st.zeitVersatzTage);
    } catch { /* ignorieren */ }
  }

  async zeitraffer() {
    this.beschaeftigt.set(true);
    try {
      const r = await this.api.post<{ schritte: number; hinweis?: string }>('/api/demo/zeitraffer');
      if (r.hinweis) this.ui.info(r.hinweis);
      this.ui.erfolg(r.schritte ? 'Eine Stunde ist vergangen – offene Vorgänge wurden weiterbearbeitet.' : 'Eine Stunde ist vergangen. Es gab nichts weiterzubearbeiten.');
      await this.statusLaden();
      this.neuLadenNachAktion();
    } finally { this.beschaeftigt.set(false); }
  }

  /** Demo-Zeit verschieben: Fälliges (Altersgrenzen, Ausbildungsende, Fragebogen) wird bei den nächsten Anfragen nachgeholt */
  async demoZeit(eingabe: { tage?: number; bis?: string; zuruecksetzen?: boolean }) {
    this.beschaeftigt.set(true);
    try {
      const st = await this.api.post<DemoStatus>('/api/demo/zeit', eingabe);
      this.status.set(st);
      zeitVersatzSetzen(st.zeitVersatzTage);
      this.ui.erfolg(`Demo-Datum: ${formatDatum(st.heute)}`);
      this.neuLadenNachAktion();
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    } finally { this.beschaeftigt.set(false); }
  }

  jahreswechsel(): string {
    const h = this.status()?.heute || new Date().toLocaleDateString('sv-SE');
    return `${h.slice(0, 4)}-12-31`;
  }

  readonly echteDemoWerkzeuge = anEchtesBackend('POST', '/api/demo/eau');

  readonly testausweise = signal<Testausweis[]>([]);

  async testausweiseLaden() {
    try {
      this.testausweise.set(await this.api.get<Testausweis[]>('/api/demo/testausweise'));
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    }
  }

  async ausweisEntsperren(id: string) {
    this.beschaeftigt.set(true);
    try {
      await this.api.post(`/api/demo/testausweise/${id}/entsperren`, {});
      this.ui.erfolg('Testausweis entsperrt.');
      await this.testausweiseLaden();
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    } finally { this.beschaeftigt.set(false); }
  }

  /** Simulierte andere Krankenkasse: Meldungen im Testbestand und heutiger Zusatzbeitrag */
  readonly kassenwahl = signal<KassenwahlDemo | null>(null);
  readonly offeneMeldungen = computed(() => (this.kassenwahl()?.meldungen ?? []).filter(m => m.status === 'GEMELDET'));
  readonly prozent = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';

  async kassenwahlLaden() {
    try {
      this.kassenwahl.set(await this.api.get<KassenwahlDemo>('/api/demo/kassenwahl'));
    } catch { /* nicht kritisch */ }
  }

  async kassenAntwort(m: Kassenwahlmeldung, antwort: 'BESTAETIGEN' | 'ABLEHNEN') {
    this.beschaeftigt.set(true);
    try {
      await this.api.post(`/api/demo/kassenwahl/${m.id}/antwort`, { antwort });
      this.ui.erfolg(antwort === 'ABLEHNEN' ? `Die ${m.andereKasse} (Demo) hat abgelehnt.`
        : m.richtung === 'ZUGANG' ? `Kündigungsbestätigung der ${m.andereKasse} (Demo) eingegangen.` : `Die ${m.andereKasse} (Demo) hat die Aufnahme bestätigt.`);
      await this.kassenwahlLaden();
      this.neuLadenNachAktion();
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    } finally { this.beschaeftigt.set(false); }
  }

  async zusatzbeitragErhoehen() {
    this.beschaeftigt.set(true);
    try {
      const r = await this.api.post<ZusatzbeitragErhoehung>('/api/demo/zusatzbeitrag', {});
      this.ui.erfolg(`Zusatzbeitrag ab ${formatDatum(r.ab)}: ${this.prozent(r.satzNeu)} – ${r.briefe} Hinweisbrief(e), Sonderkündigung bis ${formatDatum(r.sonderkuendigungBis)}.`);
      await this.kassenwahlLaden();
      await this.laden();
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    } finally { this.beschaeftigt.set(false); }
  }

  /** Simulierte Übermittlung von Praxis oder Arbeitgeber */
  async demoAktion(pfad: string, eingabe: object, meldung: string) {
    this.beschaeftigt.set(true);
    try {
      await this.api.post(pfad, eingabe);
      this.ui.erfolg(meldung);
      this.neuLadenNachAktion();
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    } finally { this.beschaeftigt.set(false); }
  }

  async szenario(code: string) {
    this.beschaeftigt.set(true);
    try {
      const r = await this.api.post<{ vorgangId: string; vorgangsnummer: string }>('/api/demo/szenario', { code });
      this.ui.erfolg(`Testfall ${r.vorgangsnummer} angelegt.`);
      this.offen.set(false);
      this.router.navigate(['/vorgaenge', r.vorgangId]);
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    } finally { this.beschaeftigt.set(false); }
  }

  async stoerung(aktiv: boolean) {
    this.status.set(await this.api.post<DemoStatus>('/api/demo/stoerung', { aktiv }));
    this.ui.info(aktiv ? 'Störung aktiv: Anträge und Uploads werden mit „Dienst nicht erreichbar“ abgewiesen.' : 'Störung beendet.');
  }

  async zuruecksetzen() {
    if (!(await this.ui.bestaetigen('Testdaten zurücksetzen?', 'Alle Testkonten, Vorgänge, Nachrichten und Einstellungen werden auf den Ausgangszustand zurückgesetzt. Sie werden abgemeldet.', { bestaetigen: 'Zurücksetzen', gefaehrlich: true }))) return;
    await this.api.post('/api/demo/zuruecksetzen');
    sessionStorage.clear();
    Object.keys(localStorage).filter(k => k.startsWith('vp_entwurf_') || k === 'vp_einwilligung_cookies').forEach(k => localStorage.removeItem(k));
    window.location.href = '/anmelden';
  }

  /** Nach dem Zeitraffer die aktuelle Seite neu laden, damit Statusänderungen sichtbar werden */
  private neuLadenNachAktion() {
    const url = this.router.url;
    this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => this.router.navigateByUrl(url));
  }

  /** Simulierter Brief als PDF: Anschrift, Datum, Text; bei Fragebögen mit QR-Code auf den Link (lokal erzeugt) */
  briefAlsPdf(n: AusgehendeNachricht) {
    const [name, ...anschrift] = n.an.split(', ');
    const zeilen = [name, ...anschrift, '', `Berlin, ${formatDatum(n.zeitpunkt.slice(0, 10))}`, '', ...n.text.split('\n')];
    const ziel = n.link?.ziel ?? '';
    const qr = ziel.startsWith('/fragebogen') ? {
      module: qrCode(location.origin + ziel),
      beschriftung: ['Fragebogen online beantworten:', 'QR-Code scannen oder Adresse eingeben', location.origin + '/fragebogen', 'Die PIN steht im Brief – nie im QR-Code.'],
    } : undefined;
    pdfHerunterladen(n.betreff, zeilen, `Brief_${n.zeitpunkt.slice(0, 10)}.pdf`, qr);
  }

  oeffnen(n: AusgehendeNachricht) {
    this.offen.set(false);
    this.router.navigateByUrl(n.link!.ziel);
  }

  zeit(iso: string) {
    const d = new Date(iso);
    const heute = new Date().toDateString() === d.toDateString();
    return heute ? `heute, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : d.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
  }
}

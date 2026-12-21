import { ChangeDetectionStrategy, Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import qrcode from 'qrcode-generator';
import { laufzeit } from '../core/laufzeit';
import { Api } from '../core/services/api.service';
import { AngemeldeterBenutzer, SitzungService } from '../core/services/sitzung.service';
import { DEMO_TOTP, totp, totpRestSekunden } from '../core/util/totp';
import { SymbolComponent } from '../shared/symbol.component';
import { fehlerAus, PortalApi } from './portal-api.service';
import { PORTAL_STIL } from './portal-teile';

const ZUGANG_STIL = PORTAL_STIL + `
  :host { display: block; }
  .pp-zugang { max-width: 34rem; margin: 1rem auto; }
  .pp-zugang.breit { max-width: 52rem; }
  .pp-zugang h1 { font-size: 1.5rem; margin: 0 0 .5rem; }
  .pp-zugang .einleitung { color: var(--vp-text-leise); margin: 0 0 1rem; }
  .pp-zugang .feld input, .pp-zugang .feld select { width: 100%; }
  .pp-neben { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; max-width: 60rem; margin: 1rem auto; align-items: start; }
  @media (max-width: 800px) { .pp-neben { grid-template-columns: 1fr; } }
  .testzugaenge ul { list-style: none; padding: 0; margin: .5rem 0 0; display: grid; gap: .35rem; }
  .testzugaenge button { width: 100%; text-align: left; background: #fff; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .45rem .6rem; cursor: pointer; font: inherit; }
  .testzugaenge button:hover { border-color: var(--vp-primaer); }
  .testzugaenge code { font-weight: 700; }
  .vorteile { margin: .5rem 0 0; padding-left: 1.2rem; display: grid; gap: .35rem; }
  .qr { display: block; margin: .5rem 0; }
  .codes { columns: 2; font-family: monospace; }
  fieldset { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .75rem 1rem 1rem; margin: 0; display: grid; gap: .75rem; }
  legend { font-weight: 700; padding: 0 .35rem; }
`;

/** Felder mit Fehlern als Liste unter dem Formular (eindeutige Meldungen) */
function liste(f: Record<string, string>): string[] {
  return [...new Set(Object.values(f))];
}

// ================================================================== Anmeldung

/** Anmeldung im Partnerportal: Kennung und Passwort, danach der Code aus der Authenticator-App. */
@Component({
  selector: 'pp-anmelden',
  imports: [FormsModule, RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-neben">
      <section class="pp-box">
        <h1>Anmelden</h1>
        <p class="einleitung">Partnerportal der VitaPlus für Vertriebspartner und ihre Vermittler.</p>
        @if (grund() === 'timeout') { <div class="hinweis info" role="status">Sie wurden nach 15 Minuten ohne Aktivität abgemeldet. Bitte melden Sie sich erneut an.</div> }
        @if (grund() === 'passwort') { <div class="hinweis erfolg" role="status">Ihr Passwort ist geändert. Bitte melden Sie sich mit dem neuen Passwort an.</div> }
        @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}
          @if (code() === 'NICHT_AKTIVIERT') { <div class="klein mt">Keine E-Mail erhalten? Prüfen Sie den Spam-Ordner oder registrieren Sie sich erneut.</div> } </div> }
        @if (!codeSchritt()) {
          <form class="pp-formular" (submit)="$event.preventDefault(); anmelden()" aria-label="Anmeldung">
            <div class="feld"><label for="pp-kennung">E-Mail-Adresse</label>
              <input id="pp-kennung" name="kennung" type="email" autocomplete="username" [(ngModel)]="kennung" required /></div>
            <div class="feld"><label for="pp-passwort">Passwort</label>
              <input id="pp-passwort" name="passwort" type="password" autocomplete="current-password" [(ngModel)]="passwort" required /></div>
            <div class="pp-aktionen">
              <button class="btn primaer" type="submit" [disabled]="laedt()">Anmelden</button>
              <a routerLink="/partnerportal/passwort-vergessen">Passwort vergessen?</a>
            </div>
          </form>
        } @else {
          <form class="pp-formular" (submit)="$event.preventDefault(); bestaetigen()" aria-label="Sicherheitscode">
            <p>Bitte geben Sie den 6-stelligen Code ein, den Ihre Authenticator-App für „VitaPlus“ anzeigt. Haben Sie Ihr Smartphone nicht zur Hand,
              verwenden Sie einen Ihrer Wiederherstellungscodes.</p>
            <div class="feld"><label for="pp-code">Code aus der App</label>
              <input id="pp-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="20" [(ngModel)]="einmalcode" required /></div>
            @if (demoCode()) { <p class="hinweis info klein">Demo: Der aktuelle Code dieses Testzugangs lautet <strong>{{ demoCode() }}</strong>.</p> }
            <div class="pp-aktionen">
              <button class="btn primaer" type="submit" [disabled]="laedt()">Bestätigen</button>
              <button class="btn link" type="button" (click)="zurueck()">Abbrechen</button>
            </div>
          </form>
        }
        @if (demo && !codeSchritt()) {
          <details class="testzugaenge mt">
            <summary><vp-symbol name="users" [groesse]="18" /> Testzugänge für die Demo</summary>
            <p class="leise klein">Ein Klick trägt die Zugangsdaten ein. Der Code wechselt alle 30 Sekunden (noch {{ rest() }} s) und gilt nur einmal.</p>
            <ul>
              @for (t of testzugaenge; track t.kennung) {
                <li><button type="button" (click)="kennung = t.kennung; passwort = t.passwort">
                  <strong>{{ t.name }}</strong> · <span class="leise">{{ t.rolle }}</span>
                  @if (codes()[t.kennung]) { <span class="klein"> · Code <code>{{ codes()[t.kennung] }}</code></span> }
                </button></li>
              }
            </ul>
          </details>
        }
      </section>
      <section class="pp-box">
        <h2>Noch kein Zugang?</h2>
        <p>Sie möchten Interessenten an die VitaPlus vermitteln? Registrieren Sie Ihr Unternehmen oder sich selbst als Partner.</p>
        <ul class="vorteile">
          <li>Interessenten mit Einwilligung sicher übermitteln</li>
          <li>Stand jeder Vermittlung und der Vergütung verfolgen</li>
          <li>Abrechnungen, Verträge und Unterlagen an einem Ort</li>
        </ul>
        <p class="mt"><a class="btn primaer-umriss" routerLink="/partnerportal/registrieren">Als Partner registrieren</a></p>
        <p class="klein leise">Vermittler eines bereits registrierten Unternehmens erhalten ihren Zugang per Einladung des Unternehmens.</p>
      </section>
    </div>
  `,
  styles: [ZUGANG_STIL],
})
export class PortalAnmeldenComponent implements OnInit, OnDestroy {
  private sitzung = inject(SitzungService);
  private router = inject(Router);
  readonly grund = input<string>();
  readonly ziel = input<string>();
  readonly demo = laufzeit.demo;
  readonly fehler = signal<string | null>(null);
  readonly code = signal<string | undefined>(undefined);
  readonly laedt = signal(false);
  readonly codeSchritt = signal(false);
  readonly codes = signal<Record<string, string>>({});
  readonly rest = signal(totpRestSekunden());
  readonly demoCode = computed(() => this.codeSchritt() ? this.codes()[this.kennung.trim().toLowerCase()] : undefined);
  kennung = '';
  passwort = '';
  einmalcode = '';
  private timer?: ReturnType<typeof setInterval>;

  readonly testzugaenge = [
    { name: 'Claudia Reuter', rolle: 'Unternehmen Finanzberatung Rhein', kennung: 'c.reuter@finanzberatung-rhein.example', passwort: 'Portal#Claudia1' },
    { name: 'Stefan Lorenz', rolle: 'Vermittler bei Finanzberatung Rhein', kennung: 's.lorenz@finanzberatung-rhein.example', passwort: 'Portal#Stefan1' },
    { name: 'Petra Lange', rolle: 'Einzelvermittlerin', kennung: 'petra.lange@example.de', passwort: 'Portal#Petra1' },
    { name: 'Rico Neumann', rolle: 'Unternehmen Elbe Vertrieb (Zugang gesperrt)', kennung: 'r.neumann@elbe-vertrieb.example', passwort: 'Portal#Rico1' },
  ];

  ngOnInit() {
    if (!this.demo) return;
    const aktualisieren = async () => {
      this.rest.set(totpRestSekunden());
      const c: Record<string, string> = {};
      for (const t of this.testzugaenge) if (DEMO_TOTP[t.kennung]) c[t.kennung] = await totp(DEMO_TOTP[t.kennung]);
      this.codes.set(c);
    };
    aktualisieren();
    this.timer = setInterval(aktualisieren, 1000);
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private weiter() {
    if (!this.sitzung.istPortal()) { this.router.navigateByUrl(this.sitzung.startseite()); return; }
    if (!this.sitzung.benutzer()?.zweiFaktorAktiv) { this.router.navigate(['/partnerportal/einrichtung']); return; }
    const z = this.ziel();
    this.router.navigateByUrl(z && z.startsWith('/partnerportal') ? z : '/partnerportal');
  }

  async anmelden() {
    this.fehler.set(null);
    if (!this.kennung.trim() || !this.passwort) { this.fehler.set('Bitte geben Sie E-Mail-Adresse und Passwort ein.'); return; }
    this.laedt.set(true);
    try {
      const a = await this.sitzung.anmelden(this.kennung.trim(), this.passwort, 'PARTNERPORTAL');
      if (a.zweiFaktorErforderlich) {
        this.codeSchritt.set(true);
        setTimeout(() => document.getElementById('pp-code')?.focus());
      } else {
        this.weiter();
      }
    } catch (e) {
      const f = fehlerAus(e);
      this.fehler.set(f.text);
      this.code.set(f.code);
      this.passwort = '';
    } finally {
      this.laedt.set(false);
    }
  }

  async bestaetigen() {
    this.fehler.set(null);
    this.laedt.set(true);
    try {
      await this.sitzung.codeBestaetigen(this.einmalcode.replace(/\s/g, ''));
      this.weiter();
    } catch (e) {
      const f = fehlerAus(e);
      this.fehler.set(f.text);
      this.einmalcode = '';
      if (f.code === 'SITZUNG_ABGELAUFEN') this.zurueck();
    } finally {
      this.laedt.set(false);
    }
  }

  zurueck() {
    this.sitzung.zweiFaktorAbbrechen();
    this.codeSchritt.set(false);
    this.passwort = this.einmalcode = '';
  }
}

// ================================================================== Registrierung

/** Online-Registrierung als Partner (Unternehmenskonto); danach E-Mail bestätigen, anmelden, App einrichten, Nachweise hochladen. */
@Component({
  selector: 'pp-registrieren',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pp-zugang breit pp-box">
      @if (fertig()) {
        <h1>Fast geschafft</h1>
        <div class="hinweis erfolg" role="status" tabindex="-1" id="reg-fertig">{{ fertig() }}</div>
        <p>So geht es weiter:</p>
        <ol class="vorteile">
          <li>E-Mail-Adresse über den Link in unserer E-Mail bestätigen (innerhalb von 7 Tagen).</li>
          <li>Anmelden und die Authenticator-App einrichten.</li>
          <li>Unter „Unternehmen“ die verlangten Nachweise hochladen und die Registrierung einreichen.</li>
          <li>Ihre Partnerbetreuung prüft die Angaben. Nach der Freigabe können Sie Interessenten übermitteln.</li>
        </ol>
        <p class="mt"><a class="btn primaer" routerLink="/partnerportal/anmelden">Zur Anmeldung</a></p>
      } @else {
        <h1>Als Partner registrieren</h1>
        <p class="einleitung">Mit der Registrierung legen Sie den Zugang für Ihr Unternehmen an. Felder mit * sind Pflicht.</p>
        @if (meldung()) { <div class="hinweis fehler" role="alert" tabindex="-1" id="reg-meldung">{{ meldung() }}
          @if (fehlerListe().length > 1) { <ul>@for (f of fehlerListe(); track f) { <li>{{ f }}</li> }</ul> } </div> }
        <form class="pp-formular" (submit)="$event.preventDefault(); senden()" aria-label="Registrierung" novalidate>
          <fieldset>
            <legend>Wie möchten Sie vermitteln? *</legend>
            @for (t of typen(); track t.schluessel) {
              <label class="check"><input type="radio" name="typ" [value]="t.schluessel" [(ngModel)]="d.typ" />
                <span><strong>{{ t.name }}</strong>@if (t.beschreibung) { <br /><span class="klein leise">{{ t.beschreibung }}</span> }</span></label>
            }
            @if (f()['typ']) { <p class="feldfehler">{{ f()['typ'] }}</p> }
          </fieldset>
          <fieldset>
            <legend>Unternehmen bzw. Partner</legend>
            <div class="pp-reihe">
              <div class="feld"><label for="r-name">Name (Firma oder Ihr Name) *</label><input id="r-name" name="name" [(ngModel)]="d.name" [attr.aria-invalid]="!!f()['name']" />
                @if (f()['name']) { <span class="feldfehler">{{ f()['name'] }}</span> }</div>
              <div class="feld"><label for="r-rf">Rechtsform{{ rechtsformPflicht() ? ' *' : '' }}</label><input id="r-rf" name="rechtsform" [(ngModel)]="d.rechtsform" [attr.aria-invalid]="!!f()['rechtsform']" />
                @if (f()['rechtsform']) { <span class="feldfehler">{{ f()['rechtsform'] }}</span> }</div>
            </div>
            <div class="pp-reihe">
              <div class="feld"><label for="r-str">Straße und Hausnummer *</label><input id="r-str" name="strasse" autocomplete="street-address" [(ngModel)]="d.strasse" [attr.aria-invalid]="!!f()['strasse']" />
                @if (f()['strasse']) { <span class="feldfehler">{{ f()['strasse'] }}</span> }</div>
              <div class="feld"><label for="r-plz">PLZ *</label><input id="r-plz" name="plz" inputmode="numeric" maxlength="5" autocomplete="postal-code" [(ngModel)]="d.plz" [attr.aria-invalid]="!!f()['plz']" />
                @if (f()['plz']) { <span class="feldfehler">{{ f()['plz'] }}</span> }</div>
              <div class="feld"><label for="r-ort">Ort *</label><input id="r-ort" name="ort" autocomplete="address-level2" [(ngModel)]="d.ort" [attr.aria-invalid]="!!f()['ort']" />
                @if (f()['ort']) { <span class="feldfehler">{{ f()['ort'] }}</span> }</div>
            </div>
            <div class="pp-reihe">
              <div class="feld"><label for="r-tel">Telefon</label><input id="r-tel" name="telefon" type="tel" [(ngModel)]="d.telefon" /></div>
              <div class="feld"><label for="r-web">Website</label><input id="r-web" name="website" [(ngModel)]="d.website" /></div>
            </div>
          </fieldset>
          <fieldset>
            <legend>Ihre Angaben (Zugang)</legend>
            <div class="pp-reihe">
              <div class="feld"><label for="r-vn">Vorname *</label><input id="r-vn" name="vorname" autocomplete="given-name" [(ngModel)]="d.vorname" [attr.aria-invalid]="!!f()['vorname']" />
                @if (f()['vorname']) { <span class="feldfehler">{{ f()['vorname'] }}</span> }</div>
              <div class="feld"><label for="r-nn">Nachname *</label><input id="r-nn" name="nachname" autocomplete="family-name" [(ngModel)]="d.nachname" [attr.aria-invalid]="!!f()['nachname']" />
                @if (f()['nachname']) { <span class="feldfehler">{{ f()['nachname'] }}</span> }</div>
            </div>
            <div class="pp-reihe">
              <div class="feld"><label for="r-fn">Funktion</label><input id="r-fn" name="funktion" placeholder="z. B. Geschäftsführung" [(ngModel)]="d.funktion" /></div>
              <div class="feld"><label for="r-ptel">Telefon (persönlich)</label><input id="r-ptel" name="ptelefon" type="tel" [(ngModel)]="d.ptelefon" /></div>
            </div>
            <div class="feld"><label for="r-mail">E-Mail-Adresse (Ihre Anmeldung) *</label><input id="r-mail" name="email" type="email" autocomplete="email" [(ngModel)]="d.email" [attr.aria-invalid]="!!f()['email']" />
              @if (f()['email']) { <span class="feldfehler">{{ f()['email'] }}</span> }</div>
            <div class="feld"><label for="r-pw">Passwort *</label><input id="r-pw" name="passwort" type="password" autocomplete="new-password" [(ngModel)]="d.passwort" aria-describedby="r-pw-hilfe" [attr.aria-invalid]="!!f()['passwort']" />
              <span id="r-pw-hilfe" class="klein leise">Mindestens 10 Zeichen mit Groß- und Kleinbuchstaben, Ziffer und Sonderzeichen; ohne Ihren Namen.</span>
              @if (f()['passwort']) { <span class="feldfehler">{{ f()['passwort'] }}</span> }</div>
          </fieldset>
          <label class="check"><input type="checkbox" name="datenschutz" [(ngModel)]="d.datenschutz" />
            <span>Ich habe die <a routerLink="/info/datenschutz" target="_blank">Datenschutzhinweise</a> gelesen. *</span></label>
          @if (f()['datenschutz']) { <p class="feldfehler">{{ f()['datenschutz'] }}</p> }
          <label class="check"><input type="checkbox" name="richtigkeit" [(ngModel)]="d.richtigkeit" />
            <span>Meine Angaben sind richtig, und ich darf für das Unternehmen handeln. *</span></label>
          @if (f()['richtigkeit']) { <p class="feldfehler">{{ f()['richtigkeit'] }}</p> }
          <div class="pp-aktionen">
            <button class="btn primaer" type="submit" [disabled]="laedt()">Registrieren</button>
            <a routerLink="/partnerportal/anmelden">Ich habe schon einen Zugang</a>
          </div>
        </form>
      }
    </section>
  `,
  styles: [ZUGANG_STIL],
})
export class PortalRegistrierenComponent implements OnInit {
  private api = inject(PortalApi);
  readonly typen = signal<{ schluessel: string; name: string; beschreibung: string; rechtsformPflicht: boolean }[]>([]);
  readonly f = signal<Record<string, string>>({});
  readonly fehlerListe = computed(() => liste(this.f()));
  readonly meldung = signal<string | null>(null);
  readonly fertig = signal<string | null>(null);
  readonly laedt = signal(false);
  d = { typ: '', name: '', rechtsform: '', strasse: '', plz: '', ort: '', telefon: '', website: '', vorname: '', nachname: '', funktion: '', ptelefon: '', email: '',
    passwort: '', datenschutz: false, richtigkeit: false };

  rechtsformPflicht() {
    return this.typen().find(t => t.schluessel === this.d.typ)?.rechtsformPflicht ?? false;
  }

  async ngOnInit() {
    try {
      this.typen.set(await this.api.typen());
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    }
  }

  async senden() {
    this.f.set({});
    this.meldung.set(null);
    this.laedt.set(true);
    const d = this.d;
    try {
      const r = await this.api.registrieren({
        typ: d.typ, name: d.name, rechtsform: d.rechtsform, telefon: d.telefon, website: d.website,
        anschrift: { strasse: d.strasse, plz: d.plz, ort: d.ort },
        person: { vorname: d.vorname, nachname: d.nachname, email: d.email, telefon: d.ptelefon, funktion: d.funktion },
        passwort: d.passwort, datenschutz: d.datenschutz, richtigkeit: d.richtigkeit,
      });
      this.fertig.set(r.meldung);
      setTimeout(() => document.getElementById('reg-fertig')?.focus());
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.meldung.set(x.text);
      setTimeout(() => document.getElementById('reg-meldung')?.focus());
    } finally {
      this.laedt.set(false);
    }
  }
}

// ================================================================== Aktivierung, Einladung, Passwort

/** Bestätigung der E-Mail-Adresse über den Link aus der Registrierung. */
@Component({
  selector: 'pp-aktivieren',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pp-zugang pp-box">
      <h1>E-Mail-Adresse bestätigen</h1>
      @if (ok()) {
        <div class="hinweis erfolg" role="status">Vielen Dank – Ihre E-Mail-Adresse {{ ok() }} ist bestätigt. Melden Sie sich jetzt an und richten Sie die Authenticator-App ein.</div>
        <p class="mt"><a class="btn primaer" routerLink="/partnerportal/anmelden">Zur Anmeldung</a></p>
      } @else if (fehler()) {
        <div class="hinweis fehler" role="alert">{{ fehler() }}</div>
        <p class="mt"><a routerLink="/partnerportal/registrieren">Erneut registrieren</a></p>
      } @else { <p class="leise">Wird geprüft …</p> }
    </section>
  `,
  styles: [ZUGANG_STIL],
})
export class PortalAktivierenComponent implements OnInit {
  private api = inject(PortalApi);
  readonly token = input<string>();
  readonly ok = signal<string | null>(null);
  readonly fehler = signal<string | null>(null);

  async ngOnInit() {
    if (!this.token()) { this.fehler.set('Der Link ist unvollständig. Bitte öffnen Sie ihn direkt aus unserer E-Mail.'); return; }
    try {
      this.ok.set((await this.api.aktivieren(this.token()!)).kennung);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }
}

/** Einladung annehmen (Vermittler oder Unternehmenskonto): Passwort festlegen. */
@Component({
  selector: 'pp-einladung',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pp-zugang pp-box">
      <h1>Einladung annehmen</h1>
      @if (ok()) {
        <div class="hinweis erfolg" role="status">Ihr Zugang ist eingerichtet. Melden Sie sich mit {{ ok() }} an; danach richten Sie die Authenticator-App ein.</div>
        <p class="mt"><a class="btn primaer" routerLink="/partnerportal/anmelden">Zur Anmeldung</a></p>
      } @else if (e(); as e) {
        <p>Guten Tag {{ e.vorname }} {{ e.nachname }}, Sie wurden als <strong>{{ e.rolle }}</strong>@if (e.partner) { für <strong>{{ e.partner }}</strong> } in das
          Partnerportal der VitaPlus eingeladen. Bitte legen Sie Ihr Passwort fest.</p>
        @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
        <form class="pp-formular" (submit)="$event.preventDefault(); annehmen()" aria-label="Einladung annehmen">
          <div class="feld"><label for="ei-mail">E-Mail-Adresse</label><input id="ei-mail" name="email" [value]="e.email" readonly autocomplete="username" /></div>
          <div class="feld"><label for="ei-pw">Passwort</label><input id="ei-pw" name="passwort" type="password" autocomplete="new-password" [(ngModel)]="passwort" [attr.aria-invalid]="!!f()['passwort']" />
            <span class="klein leise">Mindestens 10 Zeichen mit Groß- und Kleinbuchstaben, Ziffer und Sonderzeichen; ohne Ihren Namen.</span>
            @if (f()['passwort']) { <span class="feldfehler">{{ f()['passwort'] }}</span> }</div>
          <label class="check"><input type="checkbox" name="datenschutz" [(ngModel)]="datenschutz" />
            <span>Ich habe die <a routerLink="/info/datenschutz" target="_blank">Datenschutzhinweise</a> gelesen.</span></label>
          @if (f()['datenschutz']) { <p class="feldfehler">{{ f()['datenschutz'] }}</p> }
          <div class="pp-aktionen"><button class="btn primaer" type="submit">Zugang einrichten</button></div>
        </form>
      } @else if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> } @else { <p class="leise">Wird geladen …</p> }
    </section>
  `,
  styles: [ZUGANG_STIL],
})
export class PortalEinladungComponent implements OnInit {
  private api = inject(PortalApi);
  readonly token = input<string>();
  readonly e = signal<{ vorname: string; nachname: string; email: string; partner: string; rolle: string } | null>(null);
  readonly ok = signal<string | null>(null);
  readonly meldung = signal<string | null>(null);
  readonly f = signal<Record<string, string>>({});
  passwort = '';
  datenschutz = false;

  async ngOnInit() {
    try {
      this.e.set(await this.api.einladung(this.token() ?? ''));
    } catch (x) {
      this.meldung.set(fehlerAus(x).text);
    }
  }

  async annehmen() {
    this.f.set({});
    this.meldung.set(null);
    try {
      this.ok.set((await this.api.einladungAnnehmen({ token: this.token(), passwort: this.passwort, datenschutz: this.datenschutz })).kennung);
    } catch (x) {
      const r = fehlerAus(x);
      this.f.set(r.felder);
      this.meldung.set(r.text);
    }
  }
}

@Component({
  selector: 'pp-passwort-vergessen',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pp-zugang pp-box">
      <h1>Passwort vergessen</h1>
      @if (ok()) {
        <div class="hinweis erfolg" role="status">{{ ok() }}</div>
        <p class="mt"><a routerLink="/partnerportal/anmelden">Zur Anmeldung</a></p>
      } @else {
        <p class="einleitung">Wir senden Ihnen einen Link, mit dem Sie ein neues Passwort festlegen. Ein nach Fehlversuchen gesperrter Zugang wird dabei entsperrt.</p>
        @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
        <form class="pp-formular" (submit)="$event.preventDefault(); senden()" aria-label="Passwort vergessen">
          <div class="feld"><label for="pv-mail">E-Mail-Adresse</label><input id="pv-mail" name="email" type="email" autocomplete="username" [(ngModel)]="email" /></div>
          <div class="pp-aktionen"><button class="btn primaer" type="submit">Link anfordern</button><a routerLink="/partnerportal/anmelden">Zurück</a></div>
        </form>
      }
    </section>
  `,
  styles: [ZUGANG_STIL],
})
export class PortalPasswortVergessenComponent {
  private api = inject(PortalApi);
  readonly ok = signal<string | null>(null);
  readonly meldung = signal<string | null>(null);
  email = '';

  async senden() {
    this.meldung.set(null);
    try {
      this.ok.set((await this.api.passwortVergessen(this.email.trim())).meldung);
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    }
  }
}

@Component({
  selector: 'pp-passwort-neu',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pp-zugang pp-box">
      <h1>Neues Passwort festlegen</h1>
      @if (ok()) {
        <div class="hinweis erfolg" role="status">Ihr neues Passwort gilt. Bitte melden Sie sich mit {{ ok() }} an.</div>
        <p class="mt"><a class="btn primaer" routerLink="/partnerportal/anmelden">Zur Anmeldung</a></p>
      } @else {
        @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
        <form class="pp-formular" (submit)="$event.preventDefault(); senden()" aria-label="Neues Passwort">
          <div class="feld"><label for="pn-pw">Neues Passwort</label><input id="pn-pw" name="passwort" type="password" autocomplete="new-password" [(ngModel)]="passwort" />
            <span class="klein leise">Mindestens 10 Zeichen mit Groß- und Kleinbuchstaben, Ziffer und Sonderzeichen; ohne Ihren Namen.</span></div>
          <div class="pp-aktionen"><button class="btn primaer" type="submit">Speichern</button></div>
        </form>
      }
    </section>
  `,
  styles: [ZUGANG_STIL],
})
export class PortalPasswortNeuComponent {
  private api = inject(PortalApi);
  readonly token = input<string>();
  readonly ok = signal<string | null>(null);
  readonly meldung = signal<string | null>(null);
  passwort = '';

  async senden() {
    this.meldung.set(null);
    try {
      this.ok.set((await this.api.passwortNeu(this.token() ?? '', this.passwort)).kennung);
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    }
  }
}

// ================================================================== Authenticator-App

/** Pflicht-Einrichtung der Authenticator-App bei der ersten Anmeldung; vorher stehen keine Funktionen zur Verfügung. */
@Component({
  selector: 'pp-einrichtung',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pp-zugang pp-box">
      <h1>Authenticator-App einrichten</h1>
      @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
      @switch (schritt()) {
        @case ('scannen') {
          <ol class="vorteile">
            <li>Installieren Sie eine Authenticator-App auf Ihrem Smartphone, z. B. Google Authenticator, Microsoft Authenticator oder FreeOTP.</li>
            <li>Scannen Sie in der App diesen QR-Code:
              <img class="qr" [src]="qr()" width="200" height="200" alt="QR-Code zum Einrichten der Authenticator-App" />
              <details><summary>QR-Code lässt sich nicht scannen?</summary>
                <p class="klein">Geben Sie in der App diesen Schlüssel ein (zeitbasiert, 6 Ziffern):</p>
                <p><code id="pp-schluessel">{{ schluessel() }}</code></p></details></li>
            <li>Geben Sie den Code ein, den die App für „VitaPlus“ anzeigt.</li>
          </ol>
          <form class="pp-formular mt" (submit)="$event.preventDefault(); bestaetigen()" aria-label="Code bestätigen">
            <div class="feld"><label for="pp-ecode">Code aus der App</label><input id="pp-ecode" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" [(ngModel)]="code" /></div>
            <div class="pp-aktionen"><button class="btn primaer" type="submit" [disabled]="code.length !== 6">Bestätigen</button></div>
          </form>
        }
        @case ('codes') {
          <div class="hinweis erfolg" role="status">Die Authenticator-App ist eingerichtet. Hier Ihre Wiederherstellungscodes – nur jetzt sichtbar.</div>
          <p>Mit jedem Code können Sie sich einmal anmelden, falls Sie Ihr Smartphone nicht zur Hand haben. Bewahren Sie sie sicher und getrennt vom Smartphone auf.</p>
          <ul class="codes">@for (c of codes(); track c) { <li>{{ c }}</li> }</ul>
          <div class="pp-aktionen mt"><button class="btn primaer" type="button" (click)="fertig()">Ich habe die Codes gesichert – weiter zum Portal</button></div>
        }
        @default {
          <p>Zum Schutz der Daten Ihrer Vermittlungen ist die Anmeldung mit Authenticator-App im Partnerportal Pflicht. Bei jeder Anmeldung geben Sie nach dem
            Passwort einen 6-stelligen Code aus der App ein.</p>
          <form class="pp-formular" (submit)="$event.preventDefault(); starten()" aria-label="Einrichtung beginnen">
            <div class="feld"><label for="pp-epw">Zur Bestätigung: Ihr Passwort</label><input id="pp-epw" name="passwort" type="password" autocomplete="current-password" [(ngModel)]="passwort" /></div>
            <div class="pp-aktionen"><button class="btn primaer" type="submit">Einrichtung beginnen</button></div>
          </form>
        }
      }
    </section>
  `,
  styles: [ZUGANG_STIL],
})
export class PortalEinrichtungComponent {
  private api = inject(Api);
  private sitzung = inject(SitzungService);
  private router = inject(Router);
  readonly schritt = signal<'start' | 'scannen' | 'codes'>('start');
  readonly meldung = signal<string | null>(null);
  readonly qr = signal('');
  readonly schluessel = signal('');
  readonly codes = signal<string[]>([]);
  passwort = '';
  code = '';

  async starten() {
    this.meldung.set(null);
    try {
      const r = await this.api.post<{ schluessel: string; uri: string }>('/api/profil/zwei-faktor/einrichten', { passwort: this.passwort });
      const q = qrcode(0, 'M');
      q.addData(r.uri);
      q.make();
      this.qr.set(q.createDataURL(5, 4));
      this.schluessel.set(r.schluessel);
      this.passwort = '';
      this.schritt.set('scannen');
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    }
  }

  async bestaetigen() {
    this.meldung.set(null);
    try {
      const r = await this.api.post<{ benutzer: AngemeldeterBenutzer; wiederherstellungscodes: string[] }>('/api/profil/zwei-faktor/bestaetigen', { code: this.code });
      this.code = '';
      this.codes.set(r.wiederherstellungscodes);
      this.schluessel.set('');
      this.qr.set('');
      this.schritt.set('codes');
      // Erst nach dem Sichern der Codes freischalten: die Shell zeigt die Navigation, sobald die App aktiv ist
      this.neu = r.benutzer;
    } catch (e) {
      this.code = '';
      this.meldung.set(fehlerAus(e).text);
    }
  }

  private neu?: AngemeldeterBenutzer;

  fertig() {
    if (this.neu) this.sitzung.setzen(this.neu);
    this.router.navigate(['/partnerportal']);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { apiFehler } from '../core/api-typen';
import { laufzeit } from '../core/laufzeit';
import { fehlertext } from '../core/services/auth.interceptor';
import { SitzungService } from '../core/services/sitzung.service';
import { DEMO_TOTP, totp, totpRestSekunden } from '../core/util/totp';
import { SymbolComponent } from '../shared/symbol.component';

/** Testzugänge von VitaSale (nur im Demo-Betrieb sichtbar) */
const TESTZUGAENGE = [
  { name: 'Lena Vogt', rolle: 'Vertrieb Innendienst, Gebiet Ost', kennung: 'lena.vogt@vitaplus.de', passwort: 'Vertrieb#Lena1' },
  { name: 'Tobias Brandt', rolle: 'Vertrieb Innendienst, Gebiete Nord und West', kennung: 'tobias.brandt@vitaplus.de', passwort: 'Vertrieb#Tobias1' },
  { name: 'Miriam Schäfer', rolle: 'Vertrieb Innendienst, Gebiet Süd', kennung: 'miriam.schaefer@vitaplus.de', passwort: 'Vertrieb#Miriam1' },
  { name: 'Jan Kowalski', rolle: 'Außendienst, Gebiet Ost', kennung: 'jan.kowalski@vitaplus.de', passwort: 'Aussendienst#Jan1' },
  { name: 'Petra Albrecht', rolle: 'Vertriebsleitung, alle Gebiete', kennung: 'petra.albrecht@vitaplus.de', passwort: 'Vertriebsleitung#1' },
  { name: 'Svenja Krämer', rolle: 'Partnerbetreuung, Regionen Ost und Nord', kennung: 'svenja.kraemer@vitaplus.de', passwort: 'Partner#Svenja1' },
  { name: 'Malte Jansen', rolle: 'Partnerbetreuung, Regionen West und Süd', kennung: 'malte.jansen@vitaplus.de', passwort: 'Partner#Malte1' },
  { name: 'Hanna Berger', rolle: 'Compliance – Prüfung und Freigabe von Partnern', kennung: 'hanna.berger@vitaplus.de', passwort: 'Compliance#Hanna1' },
  { name: 'Robert Kühn', rolle: 'Compliance – zweite Person für Vier-Augen-Freigaben', kennung: 'robert.kuehn@vitaplus.de', passwort: 'Compliance#Robert1' },
  { name: 'Ingrid Vossberg', rolle: 'Revision (Auditor) – liest nur Protokolle', kennung: 'ingrid.vossberg@vitaplus.de', passwort: 'Revision#Ingrid1' },
  { name: 'Katrin Lorenz', rolle: 'Abrechnung – Vergütungs- und Rechnungsprüfung', kennung: 'katrin.lorenz@vitaplus.de', passwort: 'Abrechnung#Katrin1' },
  { name: 'Oliver Brandes', rolle: 'Abrechnung – zweite Person für Zahlungsfreigaben', kennung: 'oliver.brandes@vitaplus.de', passwort: 'Abrechnung#Oliver1' },
  { name: 'Lisa Hoffmann', rolle: 'Kundenberatung – Versichertenübersicht mit Leistungsbezug', kennung: 'lisa.hoffmann@vitaplus.de', passwort: 'Kundenberatung#Lisa1' },
  { name: 'Deniz Yildiz', rolle: 'Kundenberatung – zweite Person, z. B. für Wiedervorlagen', kennung: 'deniz.yildiz@vitaplus.de', passwort: 'Kundenberatung#Deniz1' },
  { name: 'Mona Fischer', rolle: 'Servicecenter – Versichertenübersicht ohne Leistungsbezug', kennung: 'mona.fischer@vitaplus.de', passwort: 'Servicecenter#Mona1' },
  { name: 'Thomas Reuter', rolle: 'Teamleitung Kundenservice – Vorgänge, Eskalationen, Fristen', kennung: 'thomas.reuter@vitaplus.de', passwort: 'Teamleitung#Thomas1' },
  { name: 'Carina Wolff', rolle: 'CRM-Administration – Vorgangsarten, Workflows, Eskalationsregeln', kennung: 'carina.wolff@vitaplus.de', passwort: 'CrmAdmin#Carina1' },
  { name: 'Jana Köhler', rolle: 'Wissensredaktion – Wissensartikel, Fassungen, Freigaben', kennung: 'jana.koehler@vitaplus.de', passwort: 'Wissen#Jana1' },
  { name: 'Sabine Krause', rolle: 'Beschwerdemanagement – Beschwerden, Ursachen, Qualitätsbericht', kennung: 'sabine.krause@vitaplus.de', passwort: 'Beschwerde#Sabine1' },
  { name: 'Vanessa Kessler', rolle: 'Marketing – Kampagnen, Zielgruppen, Strecken; Freigabe durch Compliance', kennung: 'vanessa.kessler@vitaplus.de', passwort: 'Marketing#Vanessa1' },
  { name: 'Nora Brückner', rolle: 'Vertriebscontrolling – alle Berichte, Dashboard, Berichtsabos', kennung: 'nora.brueckner@vitaplus.de', passwort: 'Controlling#Nora1' },
  { name: 'Eva Winkler', rolle: 'Datenschutz – Löschkonzept, Berechtigungskonzept, Anfragen von Betroffenen', kennung: 'eva.winkler@vitaplus.de', passwort: 'Datenschutz#Eva1' },
];

/**
 * Eigener Einstieg von VitaSale: Anmeldung der internen Rollen mit Passwort und Code aus der Authenticator-App (Pflicht).
 * Konten der Online-Geschäftsstelle und des Partnerportals weist das Backend hier ab.
 */
@Component({
  selector: 'vs-anmelden',
  imports: [FormsModule, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <a class="skip-link" href="#vs-anmeldung">Zum Inhalt springen</a>
    <header class="vs-kopf">
      <span class="vs-marke"><span class="vs-zeichen" aria-hidden="true">V</span><span class="vs-name">Vita<strong>Sale</strong></span><span class="vs-intern">intern</span></span>
    </header>
    <main id="vs-anmeldung" class="vs-buehne" tabindex="-1">
      <section class="karte vs-karte" aria-labelledby="vs-anmelden-titel">
        <h1 id="vs-anmelden-titel">Anmelden</h1>
        <p class="leise">Interner Bereich für Vertrieb, Partnermanagement, Kundenservice, Marketing und Controlling.</p>
        @if (grund() === 'timeout') { <div class="hinweis warnung" role="status">Sie wurden aus Sicherheitsgründen nach 15 Minuten Inaktivität abgemeldet.</div> }
        @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
        @if (!codeSchritt()) {
          <form (submit)="$event.preventDefault(); anmelden()" aria-label="Anmeldung" novalidate>
            <div class="feld mb"><label for="kennung" class="pflicht">Dienstliche E-Mail-Adresse</label>
              <input id="kennung" name="kennung" type="email" autocomplete="username" [(ngModel)]="kennung" /></div>
            <div class="feld mb"><label for="passwort" class="pflicht">Passwort</label>
              <input id="passwort" name="passwort" type="password" autocomplete="current-password" [(ngModel)]="passwort" /></div>
            <button class="btn primaer breit" type="submit" [disabled]="laedt()">{{ laedt() ? 'Anmeldung läuft …' : 'Anmelden' }}</button>
          </form>
        } @else {
          <form (submit)="$event.preventDefault(); bestaetigen()" aria-label="Sicherheitscode" novalidate>
            <p>Geben Sie den 6-stelligen Code aus Ihrer Authenticator-App ein. Ohne Smartphone verwenden Sie einen Ihrer Wiederherstellungscodes.</p>
            <div class="feld mb"><label for="code" class="pflicht">Code aus der App</label>
              <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="11" [(ngModel)]="einmalcode" /></div>
            @if (demoCode()) { <p class="hinweis info klein">Demo: Der aktuelle Code dieses Testzugangs lautet <strong>{{ demoCode() }}</strong>.</p> }
            <div class="aktionen">
              <button class="btn primaer" type="submit" [disabled]="laedt()">Bestätigen</button>
              <button class="btn link" type="button" (click)="zurueck()">Abbrechen</button>
            </div>
          </form>
        }
        <p class="klein leise mt">Bei Problemen mit der Anmeldung wenden Sie sich an den IT-Service.</p>
        @if (demo && !codeSchritt()) {
          <details class="testzugaenge">
            <summary><vp-symbol name="users" [groesse]="18" /> Testzugänge für die Demo</summary>
            <p class="leise klein">Ein Klick trägt die Zugangsdaten ein. Danach fragt VitaSale den Code der Authenticator-App ab – hier steht der aktuelle
              (wechselt alle 30 Sekunden, noch {{ rest() }} s; jeder Code gilt nur einmal).</p>
            <ul>
              @for (t of testzugaenge; track t.kennung) {
                <li><button type="button" class="testzugang" (click)="eintragen(t.kennung, t.passwort)">
                  <span><strong>{{ t.name }}</strong><span class="leise klein">{{ t.rolle }}</span>
                    @if (codes()[t.kennung]) { <span class="klein">Code <code class="code">{{ codes()[t.kennung] }}</code></span> }</span>
                </button></li>
              }
            </ul>
          </details>
        }
      </section>
    </main>
  `,
  styles: [`
    :host { display: block; min-height: 100vh; background: #eef1f1; font-size: .9375rem; }
    .vs-kopf { display: flex; align-items: center; padding: .55rem 1rem; background: var(--vp-primaer-dunkel); color: #fff; }
    .vs-marke { display: flex; align-items: center; gap: .45rem; }
    .vs-zeichen { width: 1.65rem; height: 1.65rem; border-radius: var(--vp-radius-klein); background: var(--vp-akzent); color: var(--vp-primaer-dunkel); display: grid; place-items: center; font-weight: 800; }
    .vs-name { font-size: 1.1rem; letter-spacing: .01em; }
    .vs-intern { font-size: .7rem; text-transform: uppercase; letter-spacing: .08em; border: 1px solid rgba(255,255,255,.45); border-radius: var(--vp-radius-klein); padding: 0 .35rem; }
    .vs-buehne { padding: 2rem 1rem; display: flex; justify-content: center; }
    .vs-buehne:focus { outline: none; }
    .vs-karte { width: 100%; max-width: 30rem; padding: 1.5rem 1.75rem; border-top: 4px solid var(--vp-primaer-dunkel); }
    .vs-karte h1 { margin: 0 0 .25rem; font-size: 1.5rem; }
    .vs-karte input { width: 100%; }
    .breit { width: 100%; justify-content: center; }
    .testzugaenge { margin-top: 1.25rem; border: 1px dashed #9fb7b3; border-radius: var(--vp-radius); padding: .6rem .9rem; background: #fbfdfc; }
    .testzugaenge summary { cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: .4rem; color: var(--vp-primaer); }
    .testzugaenge ul { list-style: none; padding: 0; margin: .5rem 0 0; display: grid; gap: .35rem; }
    .testzugang { display: block; width: 100%; text-align: left; background: #fff; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .45rem .6rem; font: inherit; cursor: pointer; }
    .testzugang:hover { border-color: var(--vp-primaer); }
    .testzugang > span { display: flex; flex-direction: column; line-height: 1.25; }
    .testzugang .code { font-weight: 700; letter-spacing: .08em; }
  `],
})
export class VertriebAnmeldenComponent implements OnInit, OnDestroy {
  private sitzung = inject(SitzungService);
  private router = inject(Router);
  readonly grund = input<string>();
  readonly ziel = input<string>();
  readonly demo = laufzeit.demo;
  readonly testzugaenge = TESTZUGAENGE;
  readonly fehler = signal<string | null>(null);
  readonly laedt = signal(false);
  readonly codeSchritt = signal(false);
  readonly codes = signal<Record<string, string>>({});
  readonly rest = signal(totpRestSekunden());
  private readonly angemeldetAls = signal('');
  readonly demoCode = computed(() => this.codeSchritt() ? this.codes()[this.angemeldetAls()] : undefined);
  kennung = '';
  passwort = '';
  einmalcode = '';
  private timer?: ReturnType<typeof setInterval>;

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

  eintragen(kennung: string, passwort: string) {
    this.kennung = kennung;
    this.passwort = passwort;
    this.fehler.set(null);
    document.getElementById('passwort')?.focus();
  }

  private weiter() {
    const z = this.ziel();
    this.router.navigateByUrl(z && z.startsWith('/vertrieb') && !z.startsWith('/vertrieb/anmelden') ? z : this.sitzung.startseite());
  }

  async anmelden() {
    this.fehler.set(null);
    if (!this.kennung.trim() || !this.passwort) { this.fehler.set('Bitte geben Sie E-Mail-Adresse und Passwort ein.'); return; }
    this.laedt.set(true);
    try {
      const a = await this.sitzung.anmelden(this.kennung.trim(), this.passwort, 'VITASALE');
      if (a.zweiFaktorErforderlich) {
        this.angemeldetAls.set(this.kennung.trim().toLowerCase());
        this.codeSchritt.set(true);
        setTimeout(() => document.getElementById('code')?.focus());
      } else {
        this.weiter();
      }
    } catch (ausnahme) {
      this.fehler.set(fehlertext(apiFehler(ausnahme), 'Die Anmeldung ist fehlgeschlagen.'));
      this.passwort = '';
    } finally {
      this.laedt.set(false);
    }
  }

  async bestaetigen() {
    this.fehler.set(null);
    if (!this.einmalcode.trim()) { this.fehler.set('Bitte geben Sie den Code aus Ihrer Authenticator-App ein.'); return; }
    this.laedt.set(true);
    try {
      await this.sitzung.codeBestaetigen(this.einmalcode.replace(/\s/g, ''));
      this.weiter();
    } catch (ausnahme) {
      const e = apiFehler(ausnahme);
      this.fehler.set(fehlertext(e, 'Der Code konnte nicht geprüft werden.'));
      this.einmalcode = '';
      if (e?.error?.code === 'SITZUNG_ABGELAUFEN') this.zurueck(false);
    } finally {
      this.laedt.set(false);
    }
  }

  zurueck(fehlerLeeren = true) {
    this.sitzung.zweiFaktorAbbrechen();
    this.codeSchritt.set(false);
    this.passwort = this.einmalcode = '';
    if (fehlerLeeren) this.fehler.set(null);
  }
}

import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SitzungService } from '../core/services/sitzung.service';
import { DatumPipe } from '../shared/pipes';
import { fehlerAus, PortalApi, PortalBenachrichtigung, PortalIch } from './portal-api.service';
import { PORTAL_STIL, PortalZustand } from './portal-teile';

/** Mein Zugang: Konto, Authenticator-App, Passwort ändern. */
@Component({
  selector: 'pp-konto',
  imports: [FormsModule, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-kopf"><h1>Mein Zugang</h1></div>
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert">{{ m.text }}</div> }
    <div class="pp-spalten">
      <section class="pp-box">
        <h2>Zugang</h2>
        @if (ich(); as i) {
          <dl class="pp-daten">
            <dt>Name</dt><dd>{{ i.konto.name }}</dd>
            <dt>E-Mail-Adresse</dt><dd>{{ i.konto.email }}</dd>
            <dt>Art</dt><dd>{{ i.konto.rolleText }}</dd>
            <dt>Partner</dt><dd>{{ i.partner.name }} ({{ i.partner.id }})</dd>
            @if (i.vermittler) { <dt>Vermittler-ID</dt><dd>{{ i.vermittler.id }}</dd> }
            <dt>Authenticator-App</dt><dd>{{ i.konto.zweiFaktor ? 'eingerichtet' : 'nicht eingerichtet' }}</dd>
            @if (i.konto.letzteAnmeldung) { <dt>Letzte Anmeldung</dt><dd>{{ i.konto.letzteAnmeldung | datum: true }}</dd> }
          </dl>
          <p class="klein leise mt">Die Authenticator-App ist im Partnerportal Pflicht. Neues Smartphone? Melden Sie sich mit einem Wiederherstellungscode an und
            bitten Sie Ihre Partnerbetreuung über „Nachrichten“, die App zurückzusetzen.</p>
        }
      </section>
      <section class="pp-box">
        <h2>Passwort ändern</h2>
        <form class="pp-formular" (submit)="$event.preventDefault(); aendern()" aria-label="Passwort ändern">
          <div class="feld"><label for="k-alt">Aktuelles Passwort</label><input id="k-alt" name="alt" type="password" autocomplete="current-password" [(ngModel)]="alt" [attr.aria-invalid]="!!f()['altesPasswort']" />
            @if (f()['altesPasswort']) { <span class="feldfehler">{{ f()['altesPasswort'] }}</span> }</div>
          <div class="feld"><label for="k-neu">Neues Passwort</label><input id="k-neu" name="neu" type="password" autocomplete="new-password" [(ngModel)]="neu" [attr.aria-invalid]="!!f()['neuesPasswort']" />
            <span class="klein leise">Mindestens 10 Zeichen mit Groß- und Kleinbuchstaben, Ziffer und Sonderzeichen; ohne Ihren Namen.</span>
            @if (f()['neuesPasswort']) { <span class="feldfehler">{{ f()['neuesPasswort'] }}</span> }</div>
          <div class="pp-aktionen"><button class="btn primaer" type="submit">Passwort ändern</button></div>
          <p class="klein leise">Danach melden Sie sich mit dem neuen Passwort erneut an.</p>
        </form>
      </section>
    </div>
  `,
  styles: [PORTAL_STIL],
})
export class PortalKontoComponent implements OnInit {
  private api = inject(PortalApi);
  private sitzung = inject(SitzungService);
  private router = inject(Router);
  readonly ich = signal<PortalIch | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly f = signal<Record<string, string>>({});
  alt = '';
  neu = '';

  async ngOnInit() {
    try {
      this.ich.set(await this.api.ich());
    } catch (e) {
      this.meldung.set({ text: fehlerAus(e).text, fehler: true });
    }
  }

  async aendern() {
    this.f.set({});
    this.meldung.set(null);
    try {
      await this.api.passwortAendern(this.alt, this.neu);
      // Alle Sitzungen sind beendet: neu anmelden
      this.sitzung.lokalBeenden();
      this.router.navigate(['/partnerportal/anmelden'], { queryParams: { grund: 'passwort' } });
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.meldung.set({ text: x.text, fehler: true });
    }
  }
}

/** Benachrichtigungen des Kontos (neue Nachrichten, Stand der Vergütung, Abrechnungen, Dokumente). */
@Component({
  selector: 'pp-benachrichtigungen',
  imports: [RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-kopf"><h1>Benachrichtigungen</h1>
      <div class="rechts">@if (zustand.ungelesen()) { <button type="button" class="btn klein" (click)="gelesen('alle')">Alle als gelesen markieren</button> }</div></div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <section class="pp-box">
      <ul class="liste">
        @for (b of liste(); track b.id) {
          <li [class.neu]="!b.gelesen">
            <div><strong>{{ b.titel }}</strong>@if (!b.gelesen) { <span class="pp-plakette warn">neu</span> }<div>{{ b.text }}</div>
              <div class="klein leise">{{ b.zeitpunkt | datum: true }}</div></div>
            <div class="pp-aktionen">
              @if (b.link) { <a class="btn klein" [routerLink]="b.link" (click)="gelesen(b.id, false)">Öffnen</a> }
              @if (!b.gelesen) { <button type="button" class="btn link klein" (click)="gelesen(b.id)">Gelesen</button> }
            </div>
          </li>
        } @empty { <li class="pp-leer">Keine Benachrichtigungen.</li> }
      </ul>
    </section>
    <p class="klein leise mt">Bei Neuigkeiten erhalten Sie zusätzlich eine E-Mail – ohne Inhalte, nur mit dem Hinweis, sich anzumelden.</p>
  `,
  styles: [PORTAL_STIL, `
    .liste { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
    .liste li { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; align-items: center; padding: .6rem .75rem; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); }
    .liste li.neu { border-left: 4px solid var(--vp-akzent); background: #fffdf3; }
    .pp-plakette { margin-left: .4rem; }
  `],
})
export class PortalBenachrichtigungenComponent implements OnInit {
  private api = inject(PortalApi);
  readonly zustand = inject(PortalZustand);
  readonly liste = signal<PortalBenachrichtigung[]>([]);
  readonly fehler = signal<string | null>(null);

  async ngOnInit() {
    try {
      const r = await this.api.benachrichtigungen();
      this.liste.set(r.eintraege);
      this.zustand.ungelesen.set(r.ungelesen);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  async gelesen(id: string, anzeigen = true) {
    try {
      const r = await this.api.gelesen(id);
      this.zustand.ungelesen.set(r.ungelesen);
      if (anzeigen) this.liste.set(r.eintraege);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }
}

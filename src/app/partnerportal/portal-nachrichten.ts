import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../shared/pipes';
import { SymbolComponent } from '../shared/symbol.component';
import { fehlerAus, PortalApi, PortalNachricht, THEMEN } from './portal-api.service';
import { gewaehlt, hochladenMit, oeffnen, PORTAL_STIL } from './portal-teile';

// ================================================================== Liste

@Component({
  selector: 'pp-nachrichten',
  imports: [RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-kopf"><h1>Nachrichten</h1>
      <div class="rechts"><a class="btn primaer" routerLink="/partnerportal/nachrichten/neu"><vp-symbol name="plus" [groesse]="16" /> Neue Nachricht</a></div></div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <section class="pp-box">
      @if (liste().length) {
        <table class="tabelle pp-tabelle"><caption class="sr-only">Nachrichten mit der VitaPlus</caption>
          <thead><tr><th scope="col">Betreff</th><th scope="col">Thema</th><th scope="col">Bezug</th><th scope="col">Stand</th><th scope="col">Letzte Änderung</th></tr></thead>
          <tbody>
            @for (n of liste(); track n.id) {
              <tr [class.ungelesen]="n.ungelesen">
                <td><a class="zeile" [routerLink]="['/partnerportal/nachrichten', n.id]">{{ n.betreff }}</a>@if (n.ungelesen) { <span class="pp-plakette warn">neu</span> }
                  <div class="klein leise">{{ n.id }} · {{ n.anzahl }} {{ n.anzahl === 1 ? 'Beitrag' : 'Beiträge' }}</div></td>
                <td>{{ n.themaText }}</td><td>{{ n.bezug ?? '–' }}</td>
                <td>{{ n.letzteSeite === 'INTERN' && n.status !== 'ERLEDIGT' ? 'Antwort der VitaPlus' : n.statusText }}</td>
                <td>{{ (n.geaendertAm ?? n.erstelltAm) | datum: true }}</td>
              </tr>
            }
          </tbody>
        </table>
      } @else if (geladen()) { <p class="pp-leer">Noch keine Nachrichten. Schreiben Sie Ihrer Partnerbetreuung, wenn Sie Fragen haben.</p> }
    </section>
  `,
  styles: [PORTAL_STIL, `tr.ungelesen td { background: #fffbea; } .pp-plakette { margin-left: .4rem; }`],
})
export class PortalNachrichtenComponent implements OnInit {
  private api = inject(PortalApi);
  readonly liste = signal<PortalNachricht[]>([]);
  readonly geladen = signal(false);
  readonly fehler = signal<string | null>(null);

  async ngOnInit() {
    try {
      const l = await this.api.nachrichten();
      this.liste.set([...l].sort((a, b) => (b.geaendertAm ?? b.erstelltAm).localeCompare(a.geaendertAm ?? a.erstelltAm)));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    } finally {
      this.geladen.set(true);
    }
  }
}

// ================================================================== Neue Nachricht

@Component({
  selector: 'pp-nachricht-schreiben',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-kopf"><h1>Neue Nachricht</h1><div class="rechts"><a class="btn link" routerLink="/partnerportal/nachrichten">Abbrechen</a></div></div>
    @if (meldung()) { <div class="hinweis fehler" role="alert" tabindex="-1" id="ns-meldung">{{ meldung() }}</div> }
    <section class="pp-box">
      <form class="pp-formular" (submit)="$event.preventDefault(); senden()" aria-label="Neue Nachricht" novalidate>
        <div class="pp-reihe">
          <div class="feld"><label for="ns-thema">Thema</label>
            <select id="ns-thema" name="thema" [(ngModel)]="d.thema" [attr.aria-invalid]="!!f()['thema']">
              @for (t of themen; track t[0]) { <option [value]="t[0]">{{ t[1] }}</option> }
            </select>
            <span class="klein leise">Rückfrage = Frage zu einer Vermittlung oder Abrechnung; Support = Hilfe zum Portal.</span></div>
          <div class="feld"><label for="ns-bezug">Bezug{{ d.thema === 'RUECKFRAGE' ? ' *' : ' (optional)' }}</label>
            <input id="ns-bezug" name="bezug" placeholder="z. B. VN-0903 oder AB-…" [(ngModel)]="d.bezug" [attr.aria-invalid]="!!f()['bezug']" />
            @if (f()['bezug']) { <span class="feldfehler">{{ f()['bezug'] }}</span> }</div>
        </div>
        <div class="feld"><label for="ns-betreff">Betreff *</label><input id="ns-betreff" name="betreff" maxlength="120" [(ngModel)]="d.betreff" [attr.aria-invalid]="!!f()['betreff']" />
          @if (f()['betreff']) { <span class="feldfehler">{{ f()['betreff'] }}</span> }</div>
        <div class="feld"><label for="ns-text">Nachricht *</label><textarea id="ns-text" name="text" rows="7" maxlength="4000" [(ngModel)]="d.text" [attr.aria-invalid]="!!f()['text']"></textarea>
          @if (f()['text']) { <span class="feldfehler">{{ f()['text'] }}</span> }</div>
        <div class="feld"><label for="ns-datei">Anhang (optional, PDF, JPG oder PNG)</label><input id="ns-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="datei = gewaehlt($event)" />
          @if (f()['datei']) { <span class="feldfehler">{{ f()['datei'] }}</span> }</div>
        <p class="klein leise">Bitte schicken Sie keine Gesundheitsdaten von Interessenten über das Portal.</p>
        <div class="pp-aktionen"><button class="btn primaer" type="submit" [disabled]="laedt()">Senden</button></div>
      </form>
    </section>
  `,
  styles: [PORTAL_STIL],
})
export class PortalNachrichtSchreibenComponent implements OnInit {
  private api = inject(PortalApi);
  private router = inject(Router);
  readonly bezug = input<string>();
  readonly themen = Object.entries(THEMEN);
  readonly meldung = signal<string | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly laedt = signal(false);
  readonly gewaehlt = gewaehlt;
  d = { thema: 'KONTAKT', bezug: '', betreff: '', text: '' };
  datei: File | null = null;

  ngOnInit() {
    if (this.bezug()) {
      this.d.bezug = this.bezug()!;
      this.d.thema = 'RUECKFRAGE';
      this.d.betreff = (this.bezug()!.startsWith('AB-') ? 'Frage zur Abrechnung ' : 'Frage zur Vermittlung ') + this.bezug();
    }
  }

  async senden() {
    this.f.set({});
    this.meldung.set(null);
    this.laedt.set(true);
    try {
      const up = await hochladenMit(x => this.api.hochladen(x), this.datei);
      if (up.fehler) { this.f.set({ datei: up.fehler }); this.meldung.set(up.fehler); return; }
      const n = await this.api.nachrichtSenden({ ...this.d, dateiId: up.id ?? '' });
      this.router.navigate(['/partnerportal/nachrichten', n.id], { state: { neu: true } });
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.meldung.set(x.text);
      setTimeout(() => document.getElementById('ns-meldung')?.focus());
    } finally {
      this.laedt.set(false);
    }
  }
}

// ================================================================== Unterhaltung

@Component({
  selector: 'pp-nachricht',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/partnerportal/nachrichten">Zu den Nachrichten</a></div> }
    @if (n(); as n) {
      <div class="pp-kopf">
        <h1>{{ n.betreff }}</h1>
        <span class="pp-plakette">{{ n.statusText }}</span>
        <span class="leise">{{ n.id }} · {{ n.themaText }}@if (n.bezug) { · Bezug
          @if (n.bezug.startsWith('AB-')) { <a [routerLink]="['/partnerportal/abrechnungen', n.bezug]">{{ n.bezug }}</a> } @else { <a [routerLink]="['/partnerportal/vermittlungen', n.bezug]">{{ n.bezug }}</a> } }</span>
        <div class="rechts"><a class="btn link klein" routerLink="/partnerportal/nachrichten">Zur Liste</a></div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="nd-meldung">{{ m.text }}</div> }
      <ol class="beitraege">
        @for (b of n.beitraege ?? []; track $index) {
          <li [class.intern]="b.seite === 'INTERN'">
            <div class="kopf"><strong>{{ b.seite === 'INTERN' ? b.von + ' (VitaPlus)' : b.von }}</strong> · {{ b.zeitpunkt | datum: true }}</div>
            <div class="text">{{ b.text }}</div>
            @if (b.dateiId) { <button type="button" class="btn link klein" (click)="anhang(b.dateiId, b.dateiname ?? 'Anhang')"><vp-symbol name="paperclip" [groesse]="14" /> {{ b.dateiname }}</button> }
          </li>
        }
      </ol>
      <section class="pp-box mt">
        <h2>Antworten</h2>
        <form class="pp-formular" (submit)="$event.preventDefault(); antworten()" aria-label="Antworten">
          <div class="feld"><label for="nd-text">Ihre Antwort</label><textarea id="nd-text" name="text" rows="4" maxlength="4000" [(ngModel)]="text"></textarea></div>
          <div class="feld"><label for="nd-datei">Anhang (optional)</label><input id="nd-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="datei = gewaehlt($event)" /></div>
          <div class="pp-aktionen"><button class="btn primaer" type="submit" [disabled]="!text.trim()">Antwort senden</button></div>
        </form>
      </section>
    } @else if (!fehlerSeite()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [PORTAL_STIL, `
    .beitraege { list-style: none; padding: 0; margin: 0; display: grid; gap: .75rem; }
    .beitraege li { background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .75rem 1rem; margin-right: 15%; }
    .beitraege li.intern { margin-right: 0; margin-left: 15%; background: var(--vp-primaer-hell); }
    .beitraege .kopf { font-size: .85rem; color: var(--vp-text-leise); margin-bottom: .25rem; }
    .beitraege .text { white-space: pre-wrap; }
  `],
})
export class PortalNachrichtComponent implements OnInit {
  private api = inject(PortalApi);
  readonly id = input.required<string>();
  readonly n = signal<PortalNachricht | null>(null);
  readonly fehlerSeite = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly gewaehlt = gewaehlt;
  text = '';
  datei: File | null = null;

  async ngOnInit() {
    try {
      this.n.set(await this.api.nachricht(this.id()));
      if (history.state?.neu) this.zeigen('Ihre Nachricht ist bei Ihrer Partnerbetreuung eingegangen.');
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('nd-meldung')?.focus());
  }

  async antworten() {
    const up = await hochladenMit(x => this.api.hochladen(x), this.datei);
    if (up.fehler) { this.zeigen(up.fehler, true); return; }
    try {
      this.n.set(await this.api.antworten(this.id(), { text: this.text, dateiId: up.id ?? '' }));
      this.text = '';
      this.datei = null;
      const feld = document.getElementById('nd-datei') as HTMLInputElement | null;
      if (feld) feld.value = '';
      this.zeigen('Ihre Antwort ist gesendet.');
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  async anhang(dateiId: string, name: string) {
    const f = await oeffnen(() => this.api.anhang(this.id(), dateiId), name, name);
    if (f) this.zeigen(f, true);
  }
}

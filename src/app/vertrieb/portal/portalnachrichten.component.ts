import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { dokumentAnzeigen } from '../../shared/dokumente/vorschau';
import { DatumPipe } from '../../shared/pipes';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Portalnachricht, PortalInternApi } from './portal-intern-api.service';

/** Nachrichteneingang aus dem Partnerportal (Partnerbetreuung, Compliance, Vertriebsleitung). */
@Component({
  selector: 'vs-portalnachrichten',
  imports: [FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Nachrichten aus dem Partnerportal</h1>
      <span class="leise">{{ offen() }} offen</span>
      <div class="rechts"><a class="btn link klein" routerLink="/vertrieb/portaldokumente">Bibliothek des Portals</a></div></div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <div class="vs-filter">
      <div class="feld"><label for="pn-status">Status</label>
        <select id="pn-status" name="status" [(ngModel)]="statusFilter" (ngModelChange)="sf.set($event)">
          <option value="OFFEN">offen</option><option value="BEANTWORTET">beantwortet</option><option value="ERLEDIGT">erledigt</option><option value="">alle</option>
        </select></div>
    </div>
    <table class="tabelle vs-tabelle"><caption class="sr-only">Nachrichten aus dem Partnerportal</caption>
      <thead><tr><th scope="col">Nr.</th><th scope="col">Betreff</th><th scope="col">Partner</th><th scope="col">Thema</th><th scope="col">Bezug</th><th scope="col">Status</th><th scope="col">Geändert</th></tr></thead>
      <tbody>
        @for (n of gefiltert(); track n.id) {
          <tr [class.ungelesen]="n.ungelesen"><td>{{ n.id }}</td>
            <td><a class="zeile" [routerLink]="['/vertrieb/portalnachrichten', n.id]">{{ n.betreff }}</a>@if (n.ungelesen) { <span class="neu">neu</span> }</td>
            <td><a [routerLink]="['/vertrieb/partner', n.partnerId]">{{ n.partnerName ?? n.partnerId }}</a>@if (n.vermittlerId) { <div class="leise klein">{{ n.vermittlerId }}</div> }</td>
            <td>{{ n.themaText }}</td><td>{{ n.bezug ?? '–' }}</td><td>{{ n.statusText }}</td><td class="nowrap">{{ (n.geaendertAm ?? n.erstelltAm) | datum: true }}</td></tr>
        } @empty { <tr><td colspan="7" class="leise">Keine Nachrichten.</td></tr> }
      </tbody>
    </table>
  `,
  styles: [VS_STIL, `tr.ungelesen td { font-weight: 600; } .neu { margin-left: .4rem; font-size: .72rem; background: var(--vp-akzent); padding: 0 .3rem; border-radius: 3px; }`],
})
export class PortalnachrichtenComponent implements OnInit {
  private api = inject(PortalInternApi);
  readonly liste = signal<Portalnachricht[]>([]);
  readonly fehler = signal<string | null>(null);
  readonly sf = signal('OFFEN');
  statusFilter = 'OFFEN';
  readonly offen = computed(() => this.liste().filter(n => n.status === 'OFFEN').length);
  readonly gefiltert = computed(() => this.liste().filter(n => !this.sf() || n.status === this.sf()));

  async ngOnInit() {
    try {
      const l = await this.api.eingang();
      this.liste.set([...l].sort((a, b) => (b.geaendertAm ?? b.erstelltAm).localeCompare(a.geaendertAm ?? a.erstelltAm)));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }
}

/** Unterhaltung mit einem Partner: antworten, als erledigt markieren. */
@Component({
  selector: 'vs-portalnachricht',
  imports: [FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/vertrieb/portalnachrichten">Zum Eingang</a></div> }
    @if (n(); as n) {
      <div class="vs-seitenkopf">
        <h1>{{ n.betreff }}</h1><span class="leise">{{ n.id }} · {{ n.themaText }} · {{ n.statusText }}</span>
        <div class="rechts">
          @if (n.status !== 'ERLEDIGT') { <button type="button" class="btn klein" (click)="erledigt()">Als erledigt markieren</button> }
          <a class="btn link klein" routerLink="/vertrieb/portalnachrichten">Zum Eingang</a></div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="pn-meldung">{{ m.text }}</div> }
      <div class="spalten">
        <section class="vs-box">
          <h2>Verlauf</h2>
          <ol class="historie">
            @for (b of n.beitraege ?? []; track $index) {
              <li [class.STATUS]="b.seite === 'INTERN'"><div class="kopfzeile">{{ b.zeitpunkt | datum: true }} · {{ b.von }} {{ b.seite === 'INTERN' ? '(VitaPlus)' : '(Partnerportal)' }}</div>
                <div class="text">{{ b.text }}</div>
                @if (b.dateiId) { <button type="button" class="btn link klein" (click)="anhang(b.dateiId, b.dateiname ?? 'Anhang')">{{ b.dateiname }}</button> }</li>
            }
          </ol>
        </section>
        <div class="stapel">
          <section class="vs-box">
            <h2>Partner</h2>
            <dl class="daten">
              <dt>Partner</dt><dd><a [routerLink]="['/vertrieb/partner', n.partnerId]">{{ n.partnerName ?? n.partnerId }}</a></dd>
              @if (n.vermittlerId) { <dt>Vermittler</dt><dd><a [routerLink]="['/vertrieb/vermittler', n.vermittlerId]">{{ n.vermittlerId }}</a></dd> }
              @if (n.erstelltVon) { <dt>Begonnen von</dt><dd>{{ n.erstelltVon }}</dd> }
              @if (n.bezug) { <dt>Bezug</dt><dd>@if (n.bezug.startsWith('AB-')) { <a [routerLink]="['/vertrieb/verguetung/abrechnungen', n.bezug]">{{ n.bezug }}</a> }
                @else { <a [routerLink]="['/vertrieb/verguetung/vermittlungen', n.bezug]">{{ n.bezug }}</a> }</dd> }
            </dl>
          </section>
          <section class="vs-box">
            <h2>Antworten</h2>
            <form class="formular" (submit)="$event.preventDefault(); antworten()" aria-label="Antworten">
              <div class="feld"><label for="pa-text">Antwort</label><textarea id="pa-text" name="text" rows="5" [(ngModel)]="text"></textarea></div>
              <div class="feld"><label for="pa-datei">Anhang (optional)</label><input id="pa-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="datei = $any($event.target).files?.[0] ?? null" /></div>
              <label class="klein"><input type="checkbox" name="erledigt" [(ngModel)]="erledigtNachAntwort" /> Mit der Antwort erledigt</label>
              <div class="knopfreihe"><button type="submit" class="btn primaer klein" [disabled]="!text.trim()">Antwort senden</button></div>
              <p class="hilfe">Keine Gesundheits- oder Mitgliedsdaten von Interessenten an Partner.</p>
            </form>
          </section>
        </div>
      </div>
    } @else if (!fehlerSeite()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, PARTNER_STIL, `.formular { display: grid; gap: .5rem; } .historie .text { white-space: pre-wrap; }`],
})
export class PortalnachrichtComponent implements OnInit {
  private api = inject(PortalInternApi);
  readonly id = input.required<string>();
  readonly n = signal<Portalnachricht | null>(null);
  readonly fehlerSeite = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  text = '';
  datei: File | null = null;
  erledigtNachAntwort = false;

  async ngOnInit() {
    try {
      this.n.set(await this.api.nachricht(this.id()));
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('pn-meldung')?.focus());
  }

  async antworten() {
    try {
      const dateiId = this.datei ? (await this.api.hochladen(this.datei)).id : undefined;
      this.n.set(await this.api.antworten(this.id(), { text: this.text, dateiId, erledigt: this.erledigtNachAntwort }));
      this.text = '';
      this.datei = null;
      const feld = document.getElementById('pa-datei') as HTMLInputElement | null;
      if (feld) feld.value = '';
      this.zeigen('Antwort gesendet; der Partner wird benachrichtigt.');
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  async erledigt() {
    try {
      this.n.set(await this.api.erledigt(this.id()));
      this.zeigen('Als erledigt markiert.');
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  async anhang(dateiId: string, name: string) {
    try {
      dokumentAnzeigen(name, await this.api.anhang(this.id(), dateiId), name);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}

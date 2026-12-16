import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../shared/pipes';
import { SymbolComponent } from '../shared/symbol.component';
import { fehlerAus, PortalAbrechnung, PortalAbrechnungen, PortalApi } from './portal-api.service';
import { gewaehlt, hochladenMit, oeffnen, PORTAL_STIL } from './portal-teile';

function statusKlasse(s: string): string {
  return s === 'BEZAHLT' || s === 'VERRECHNET' ? 'gut' : s === 'ERSTELLT' ? 'warn' : '';
}

// ================================================================== Übersicht

@Component({
  selector: 'pp-abrechnungen',
  imports: [RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-kopf"><h1>Abrechnungen</h1></div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (a(); as a) {
      @if (!a.unternehmen) { <div class="hinweis info" role="status">Sie sehen die Positionen Ihrer eigenen Vermittlungen. Rechnungen und Zahlungen regelt Ihr Partnerunternehmen.</div> }
      <div class="pp-spalten">
        <section class="pp-box">
          <h2>Abrechnungen</h2>
          @if (a.abrechnungen.length) {
            <table class="tabelle pp-tabelle"><caption class="sr-only">Abrechnungen</caption>
              <thead><tr><th scope="col">Nummer</th><th scope="col">Zeitraum</th><th scope="col">Stand</th><th scope="col" class="rechts">{{ a.unternehmen ? 'Summe' : 'Ihre Positionen' }}</th></tr></thead>
              <tbody>
                @for (x of a.abrechnungen; track x.id) {
                  <tr><td><a class="zeile" [routerLink]="['/partnerportal/abrechnungen', x.id]">{{ x.id }}</a></td><td>{{ x.periode }}</td>
                    <td><span class="pp-plakette" [class]="'pp-plakette ' + klasse(x.status)">{{ x.statusText }}</span>@if (x.bezahltAm) { <span class="klein leise"> am {{ x.bezahltAm | datum }}</span> }</td>
                    <td class="rechts">{{ x.summe }}</td></tr>
                }
              </tbody>
            </table>
          } @else { <p class="pp-leer">Noch keine Abrechnungen. Freigegebene Vergütungen werden zum Monatsanfang abgerechnet.</p> }
        </section>
        <div class="pp-stapel">
          <section class="pp-box">
            <h2>Freigegeben für die nächste Abrechnung</h2>
            @if (a.offen.length) {
              <ul class="posten">@for (p of a.offen; track $index) {
                <li><span>@if (p.vermittlungId) { <a [routerLink]="['/partnerportal/vermittlungen', p.vermittlungId]">{{ p.interessent }}</a> <span class="klein leise">{{ p.art }}</span> } @else { {{ p.text }} }</span>
                  <span>{{ p.betrag }}</span></li> }
              </ul>
              <p class="summe">Summe {{ a.offenSumme }}</p>
            } @else { <p class="pp-leer">Zurzeit nichts.</p> }
          </section>
          <section class="pp-box">
            <h2>In Prüfung</h2>
            @if (a.inPruefung.length) {
              <ul class="posten">@for (p of a.inPruefung; track p.vermittlungId) {
                <li><span><a [routerLink]="['/partnerportal/vermittlungen', p.vermittlungId]">{{ p.interessent }}</a>@if (a.unternehmen) { <span class="klein leise"> {{ p.vermittlerName }}</span> }</span><span>{{ p.betrag }}</span></li> }
              </ul>
              <p class="summe">Summe {{ a.inPruefungSumme }}</p>
            } @else { <p class="pp-leer">Zurzeit nichts.</p> }
            <p class="klein leise">Vergütungsfähige Vermittlungen prüft die VitaPlus, bevor sie sie zur Abrechnung freigibt.</p>
          </section>
        </div>
      </div>
    } @else if (!fehler()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [PORTAL_STIL, `
    .posten { list-style: none; padding: 0; margin: 0; display: grid; gap: .4rem; }
    .posten li { display: flex; justify-content: space-between; gap: 1rem; border-bottom: 1px dashed var(--vp-rand); padding-bottom: .3rem; }
    .summe { text-align: right; font-weight: 700; margin: .5rem 0 0; }
  `],
})
export class PortalAbrechnungenComponent implements OnInit {
  private api = inject(PortalApi);
  readonly a = signal<PortalAbrechnungen | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly klasse = statusKlasse;

  async ngOnInit() {
    try {
      this.a.set(await this.api.abrechnungen());
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }
}

// ================================================================== Detail

@Component({
  selector: 'pp-abrechnung',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/partnerportal/abrechnungen">Zu den Abrechnungen</a></div> }
    @if (a(); as a) {
      <div class="pp-kopf">
        <h1>Abrechnung {{ a.id }}</h1>
        <span class="pp-plakette" [class]="'pp-plakette ' + klasse(a.status)">{{ a.statusText }}</span>
        <span class="leise">{{ a.periode }}</span>
        <div class="rechts">
          <button type="button" class="btn klein" (click)="beleg()"><vp-symbol name="download" [groesse]="16" /> {{ a.auszug ? 'Auszug als PDF' : 'Beleg als PDF' }}</button>
          <a class="btn klein" routerLink="/partnerportal/nachrichten/neu" [queryParams]="{ bezug: a.id }">Rückfrage stellen</a>
          <a class="btn link klein" routerLink="/partnerportal/abrechnungen">Zur Liste</a>
        </div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="ab-meldung">{{ m.text }}</div> }
      @if (a.auszug) { <div class="hinweis info" role="status">Auszug mit den Positionen Ihrer eigenen Vermittlungen.</div> }
      <div class="pp-spalten">
        <section class="pp-box">
          <h2>Positionen</h2>
          <table class="tabelle pp-tabelle"><caption class="sr-only">Positionen der Abrechnung</caption>
            <thead><tr><th scope="col">Art</th><th scope="col">Vermittlung</th><th scope="col" class="rechts">Betrag</th></tr></thead>
            <tbody>
              @for (p of a.positionen; track $index) {
                <tr><td>{{ p.art }}</td>
                  <td>@if (p.vermittlungId) { <a [routerLink]="['/partnerportal/vermittlungen', p.vermittlungId]">{{ p.interessent }}</a> <span class="klein leise">{{ p.vermittlerName }}</span> } @else { {{ p.text }} }</td>
                  <td class="rechts">{{ p.betrag }}</td></tr>
              }
              <tr class="summe"><td colspan="2">Summe</td><td class="rechts">{{ a.summe }}</td></tr>
            </tbody>
          </table>
        </section>
        <div class="pp-stapel">
          <section class="pp-box">
            <h2>Rechnung und Zahlung</h2>
            <dl class="pp-daten">
              <dt>Abrechnungsweg</dt><dd>{{ a.abrechnungswegText }}</dd>
              <dt>Erstellt am</dt><dd>{{ a.erstelltAm | datum }}</dd>
              @if (a.rechnung; as r) { <dt>Ihre Rechnung</dt><dd>{{ r.nummer }} vom {{ r.datum | datum }} über {{ r.betrag }}@if (r.dateiname) { ({{ r.dateiname }}) }
                <br /><span class="klein">{{ r.geprueft ? 'geprüft' : 'in Prüfung' }}</span></dd> }
              @if (a.gutschrift; as g) { <dt>Gutschrift</dt><dd>{{ g.nummer }} vom {{ g.datum | datum }} über {{ g.betrag }}</dd> }
              @if (a.zahlung; as z) { <dt>Zahlung</dt><dd>an {{ z.kontoinhaber }} ({{ z.ibanMaskiert }})@if (z.datum) { – ausgeführt am {{ z.datum | datum }} } @else { – angewiesen }</dd> }
              @for (r of a.zurueckgewiesen ?? []; track $index) { <dt>Zurückgewiesen</dt><dd>Rechnung {{ r.nummer }}: {{ r.grund }}</dd> }
            </dl>
          </section>
          @if (a.rechnungMoeglich && a.rechnungAn; as an) {
            <section class="pp-box">
              <h2>Rechnung hochladen</h2>
              <p>Bitte stellen Sie <strong>{{ an.betrag }}</strong> in Rechnung an: {{ an.empfaenger }}.</p>
              <p class="klein leise">{{ an.hinweis }}</p>
              <form class="pp-formular" (submit)="$event.preventDefault(); rechnung()" aria-label="Rechnung hochladen">
                <div class="pp-reihe">
                  <div class="feld"><label for="r-nr">Rechnungsnummer</label><input id="r-nr" name="nr" [(ngModel)]="r.rechnungsnummer" [attr.aria-invalid]="!!f()['rechnungsnummer']" />
                    @if (f()['rechnungsnummer']) { <span class="feldfehler">{{ f()['rechnungsnummer'] }}</span> }</div>
                  <div class="feld"><label for="r-dat">Rechnungsdatum</label><input id="r-dat" name="datum" type="date" [(ngModel)]="r.rechnungsdatum" [attr.aria-invalid]="!!f()['rechnungsdatum']" />
                    @if (f()['rechnungsdatum']) { <span class="feldfehler">{{ f()['rechnungsdatum'] }}</span> }</div>
                  <div class="feld"><label for="r-betrag">Betrag (€)</label><input id="r-betrag" name="betrag" inputmode="decimal" [(ngModel)]="r.betrag" [attr.aria-invalid]="!!f()['betrag']" />
                    @if (f()['betrag']) { <span class="feldfehler">{{ f()['betrag'] }}</span> }</div>
                </div>
                <div class="feld"><label for="r-datei">Rechnung (PDF, JPG oder PNG)</label><input id="r-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="datei = gewaehlt($event)" [attr.aria-invalid]="!!f()['datei']" />
                  @if (f()['datei']) { <span class="feldfehler">{{ f()['datei'] }}</span> }</div>
                <div class="pp-aktionen"><button class="btn primaer" type="submit">Rechnung einreichen</button></div>
              </form>
            </section>
          }
        </div>
      </div>
    } @else if (!fehlerSeite()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [PORTAL_STIL, `tr.summe td { font-weight: 700; border-top: 2px solid var(--vp-rand); }`],
})
export class PortalAbrechnungComponent implements OnInit {
  private api = inject(PortalApi);
  readonly id = input.required<string>();
  readonly a = signal<PortalAbrechnung | null>(null);
  readonly fehlerSeite = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly klasse = statusKlasse;
  readonly gewaehlt = gewaehlt;
  r = { rechnungsnummer: '', rechnungsdatum: '', betrag: '' };
  datei: File | null = null;

  async ngOnInit() {
    try {
      this.a.set(await this.api.abrechnung(this.id()));
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('ab-meldung')?.focus());
  }

  async beleg() {
    const f = await oeffnen(() => this.api.beleg(this.id()), 'Abrechnung ' + this.id(), 'Abrechnung_' + this.id() + '.pdf');
    if (f) this.zeigen(f, true);
  }

  async rechnung() {
    this.f.set({});
    const up = await hochladenMit(x => this.api.hochladen(x), this.datei);
    if (up.fehler) { this.f.set({ datei: up.fehler }); this.zeigen(up.fehler, true); return; }
    try {
      this.a.set(await this.api.rechnung(this.id(), { ...this.r, dateiId: up.id ?? '' }));
      this.zeigen('Vielen Dank – Ihre Rechnung ist eingegangen und wird geprüft.');
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.zeigen(x.text, true);
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { dokumentAnzeigen } from '../../shared/dokumente/vorschau';
import { DatumPipe } from '../../shared/pipes';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Abrechnung, VerguetungApi } from './verguetung-api.service';
import { VerguetungNavComponent, VStatusComponent } from './verguetung-bausteine';

/** Abrechnung eines Partners für einen Monat: Positionen, Rechnung oder Gutschrift, Prüfung, Zahlungsfreigabe (zweite Person), Zahlung. */
@Component({
  selector: 'vs-abrechnung-detail',
  imports: [FormsModule, RouterLink, DatumPipe, VerguetungNavComponent, VStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <vs-verguetung-nav />
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/vertrieb/verguetung/abrechnungen">Zu den Abrechnungen</a></div> }
    @if (a(); as a) {
      <div class="vs-seitenkopf">
        <h1>Abrechnung {{ a.id }}</h1>
        <vs-vstatus [status]="a.status" [text]="a.statusText" />
        <span class="leise">{{ a.partnerName }} · {{ a.periodeText }}</span>
        <div class="rechts"><a class="btn link klein" routerLink="/vertrieb/verguetung/abrechnungen">Zur Liste</a></div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
      <div class="spalten">
        <div class="stapel">
          <section class="vs-box">
            <h2>Positionen</h2>
            <table class="tabelle vs-tabelle"><caption class="sr-only">Buchungen der Abrechnung</caption>
              <thead><tr><th scope="col">Nr.</th><th scope="col">Art</th><th scope="col">Vermittlung</th><th scope="col" class="rechts">Betrag</th></tr></thead>
              <tbody>
                @for (b of a.buchungen ?? []; track b.nr) {
                  <tr><td>{{ b.nr }}</td><td>{{ b.artText }}<div class="leise klein">{{ b.text }}</div></td>
                    <td>@if (b.vermittlungId) { <a [routerLink]="['/vertrieb/verguetung/vermittlungen', b.vermittlungId]">{{ b.vermittlungId }}</a> } @else { – }</td>
                    <td class="rechts nowrap">{{ b.betrag }}</td></tr>
                }
                <tr class="summe"><td colspan="3">Summe</td><td class="rechts nowrap">{{ a.summe }}</td></tr>
              </tbody>
            </table>
          </section>
          <section class="vs-box">
            <h2>Zahlungsempfänger</h2>
            <dl class="daten">
              <dt>Partner</dt><dd>{{ a.partnerName }} ({{ a.partnerId }}) · <span [class.mangel]="a.partnerStatus === 'GESPERRT'">{{ a.partnerStatusText }}</span></dd>
              <dt>Bankverbindung</dt><dd>@if (a.bank?.ibanMaskiert) { {{ a.bank?.kontoinhaber }}, {{ a.bank?.ibanMaskiert }} } @else { <span class="mangel">keine hinterlegt</span> }
                @if (a.bank?.freigabeOffen) { <div class="mangel klein">geändert von {{ a.bank?.geaendertVon }} – noch nicht freigegeben
                  (<a routerLink="/vertrieb/verguetung/abrechnungen">Freigabe in der Übersicht</a>)</div> }</dd>
              <dt>Abrechnungsweg</dt><dd>{{ a.abrechnungswegText }}</dd>
            </dl>
          </section>
        </div>
        <div class="stapel">
          <section class="vs-box">
            <h2>Beleg und Zahlung</h2>
            <dl class="daten">
              @if (a.rechnung; as r) {
                <dt>Rechnung</dt><dd>{{ r.nummer }} vom {{ r.datum | datum }} über {{ r.betrag }}
                  @if (r.dateiId) { · <button type="button" class="btn link klein" (click)="zeigeDatei(r.dateiId, r.dateiname ?? 'Rechnung')">{{ r.dateiname }}</button> }
                  <div class="leise klein">erfasst von {{ r.erfasstVon }}{{ r.geprueftVon ? ', geprüft von ' + r.geprueftVon : '' }}</div></dd>
              }
              @if (a.gutschrift; as g) { <dt>Gutschrift</dt><dd>{{ g.nummer }} vom {{ g.datum | datum }} über {{ g.betrag }}<div class="leise klein">erstellt von {{ g.erstelltVon }}</div></dd> }
              @if (a.zahlung; as z) {
                <dt>Zahlung</dt><dd>freigegeben von {{ z.freigegebenVon }} am {{ z.freigegebenAm | datum }} an {{ z.kontoinhaber }} ({{ z.ibanMaskiert }})
                  @if (z.datum) { <div class="gut">ausgeführt am {{ z.datum | datum }}</div> }</dd>
              }
              @for (r of a.zurueckgewiesen ?? []; track $index) { <dt>Zurückgewiesen</dt><dd>Rechnung {{ r.nummer }} über {{ r.betrag }}: {{ r.grund }}</dd> }
            </dl>
            @if (rolle() === 'ABRECHNUNG') {
              @switch (a.status) {
                @case ('ERSTELLT') {
                  @if (a.abrechnungsweg === 'GUTSCHRIFT') {
                    <p class="klein">Die Kasse erstellt eine Gutschrift über {{ a.summe }}.</p>
                    <button type="button" class="btn primaer klein" (click)="schritt({ aktion: 'GUTSCHRIFT' }, 'Gutschrift erstellt. Die Zahlung gibt eine zweite Person frei.')">Gutschrift erstellen</button>
                  } @else {
                    <form class="formular" (submit)="$event.preventDefault(); rechnung()" aria-label="Rechnungseingang">
                      <p class="klein">Rechnung des Partners über {{ a.summe }} erfassen.</p>
                      <div class="inline">
                        <div class="feld"><label for="ab-nr">Rechnungsnummer</label><input id="ab-nr" name="nr" [(ngModel)]="r.rechnungsnummer" [attr.aria-invalid]="!!felder()['rechnungsnummer']" /></div>
                        <div class="feld"><label for="ab-datum">Rechnungsdatum</label><input id="ab-datum" name="datum" type="date" [(ngModel)]="r.rechnungsdatum" [attr.aria-invalid]="!!felder()['rechnungsdatum']" /></div>
                        <div class="feld"><label for="ab-betrag">Betrag (€)</label><input id="ab-betrag" name="betrag" inputmode="decimal" [(ngModel)]="r.betrag" [attr.aria-invalid]="!!felder()['betrag']" /></div>
                      </div>
                      <div class="feld"><label for="ab-datei">Rechnung (PDF, JPG oder PNG)</label>
                        <input id="ab-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="datei = $any($event.target).files?.[0] ?? null" [attr.aria-invalid]="!!felder()['datei']" /></div>
                      @for (f of fehlerListe(); track f) { <p class="feldfehler">{{ f }}</p> }
                      <button type="submit" class="btn primaer klein">Rechnung erfassen</button>
                    </form>
                  }
                }
                @case ('RECHNUNG_EINGEGANGEN') {
                  <div class="knopfreihe">
                    <button type="button" class="btn primaer klein" (click)="schritt({ aktion: 'PRUEFEN' }, 'Rechnung geprüft. Die Zahlung gibt eine zweite Person frei.')">Rechnung prüfen</button>
                    <button type="button" class="btn klein" (click)="zurueck.set(true)">Rechnung zurückweisen</button>
                  </div>
                  @if (zurueck()) {
                    <form class="formular" (submit)="$event.preventDefault(); schritt({ aktion: 'ZURUECKWEISEN', grund: grund }, 'Rechnung zurückgewiesen.')" aria-label="Rechnung zurückweisen">
                      <div class="feld"><label for="ab-grund">Grund</label><textarea id="ab-grund" name="grund" rows="2" [(ngModel)]="grund"></textarea></div>
                      @for (f of fehlerListe(); track f) { <p class="feldfehler">{{ f }}</p> }
                      <button type="submit" class="btn klein">Zurückweisen</button>
                    </form>
                  }
                }
                @case ('GEPRUEFT') {
                  <button type="button" class="btn primaer klein" [disabled]="a.rechnung?.geprueftVonId === ich()"
                    (click)="schritt({ aktion: 'ZAHLUNG_FREIGEBEN' }, 'Zahlung freigegeben.')">Zahlung freigeben</button>
                  @if (a.rechnung?.geprueftVonId === ich()) { <p class="leise klein">Sie haben die Rechnung geprüft – die Zahlung gibt eine zweite Person frei.</p> }
                }
                @case ('GUTSCHRIFT_ERSTELLT') {
                  <button type="button" class="btn primaer klein" [disabled]="a.gutschrift?.erstelltVonId === ich()"
                    (click)="schritt({ aktion: 'ZAHLUNG_FREIGEBEN' }, 'Zahlung freigegeben.')">Zahlung freigeben</button>
                  @if (a.gutschrift?.erstelltVonId === ich()) { <p class="leise klein">Sie haben die Gutschrift erstellt – die Zahlung gibt eine zweite Person frei.</p> }
                }
                @case ('ZAHLUNG_FREIGEGEBEN') {
                  <form class="inline" (submit)="$event.preventDefault(); schritt({ aktion: 'BEZAHLT', zahlungsdatum: zahlungsdatum }, 'Zahlung gebucht.')" aria-label="Zahlung buchen">
                    <div class="feld"><label for="ab-zahlung">Zahlungsdatum</label><input id="ab-zahlung" name="zahlungsdatum" type="date" [(ngModel)]="zahlungsdatum" /></div>
                    <button type="submit" class="btn primaer klein">Als bezahlt buchen</button>
                  </form>
                }
              }
            }
          </section>
          <section class="vs-box">
            <h2>Verlauf</h2>
            <ol class="historie">@for (e of verlauf(); track $index) { <li><div class="kopfzeile">{{ e.zeitpunkt | datum: true }} · {{ e.wer }}</div>{{ e.text }}</li> }</ol>
          </section>
        </div>
      </div>
    } @else if (!fehlerSeite()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    th.rechts, td.rechts { text-align: right; }
    tr.summe td { font-weight: 700; border-top: 2px solid var(--vp-rand); }
    .formular { display: grid; gap: .5rem; margin-top: .5rem; }
    .feldfehler { color: var(--vp-fehler); font-size: .8rem; margin: 0; }
  `],
})
export class AbrechnungDetailComponent implements OnInit {
  private api = inject(VerguetungApi);
  private ui = inject(UiService);
  readonly id = input.required<string>();
  readonly a = signal<Abrechnung | null>(null);
  readonly rolle = signal('');
  readonly ich = signal('');
  readonly fehlerSeite = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly felder = signal<Record<string, string>>({});
  readonly zurueck = signal(false);
  readonly verlauf = computed(() => [...(this.a()?.verlauf ?? [])].reverse());
  readonly fehlerListe = computed(() => [...new Set(Object.values(this.felder()))]);
  r = { rechnungsnummer: '', rechnungsdatum: '', betrag: '' };
  datei: File | null = null;
  grund = '';
  zahlungsdatum = '';

  async ngOnInit() {
    try {
      const [k, a] = await Promise.all([this.api.kataloge(), this.api.abrechnung(this.id())]);
      this.rolle.set(k.rolle);
      this.ich.set(k.ich);
      this.a.set(a);
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
  }

  async schritt(d: Record<string, unknown>, erfolg: string) {
    this.felder.set({});
    try {
      this.a.set(await this.api.schritt(this.a()!.id, d));
      this.zurueck.set(false);
      this.grund = '';
      this.zeigen(erfolg);
    } catch (e) {
      const f = fehlerAus(e);
      this.felder.set(f.felder);
      this.zeigen(f.text, true);
    }
  }

  async rechnung() {
    let dateiId = '';
    if (this.datei) {
      try {
        dateiId = (await this.api.hochladen(this.datei)).id;
      } catch (e) {
        this.zeigen(fehlerAus(e).text, true);
        return;
      }
    }
    await this.schritt({ aktion: 'RECHNUNG', ...this.r, dateiId }, 'Rechnung erfasst.');
  }

  async zeigeDatei(id: string, name: string) {
    try {
      dokumentAnzeigen(name, await this.api.datei(id), name);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    }
  }
}

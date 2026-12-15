import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { AUFFAELLIGKEIT_TEXT, Kontrollen, VerguetungApi } from './verguetung-api.service';
import { VerguetungNavComponent } from './verguetung-bausteine';

type Auffaelligkeit = Kontrollen['auffaelligkeiten'][number];

/** Compliance-Kontrollen: Kennzahlen, auffällige Muster, Werbebudget und dokumentierte Prüfungen. */
@Component({
  selector: 'vs-kontrollen',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, VerguetungNavComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Compliance-Kontrollen</h1></div>
    <vs-verguetung-nav />
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
    @if (k(); as k) {
      <div class="kennzahlen">
        <div class="kennzahl"><div class="wert">{{ k.kennzahlen.ausgezahlt }}</div><div class="bez">ausgezahlt</div></div>
        <div class="kennzahl"><div class="wert">{{ k.kennzahlen.offen }}</div><div class="bez">offen für die nächste Abrechnung</div></div>
        <div class="kennzahl" [class.warn]="k.kennzahlen.klaerung > 0"><div class="wert">{{ k.kennzahlen.klaerung }}</div><div class="bez">Zuordnungen in Klärung</div></div>
        <div class="kennzahl"><div class="wert">{{ k.kennzahlen.modelleOffen }}</div><div class="bez">Modelle zur Freigabe</div></div>
        <div class="kennzahl"><div class="wert">{{ k.kennzahlen.korrekturenOffen }}</div><div class="bez">Korrekturen zur Freigabe</div></div>
        <div class="kennzahl"><div class="wert">{{ k.kennzahlen.bankfreigabenOffen }}</div><div class="bez">Bankverbindungen zur Freigabe</div></div>
      </div>
      <div class="spalten">
        <div class="stapel">
          <section class="vs-box">
            <h2>Auffälligkeiten</h2>
            @if (k.auffaelligkeiten.length) {
              <ul class="auff">
                @for (a of k.auffaelligkeiten; track $index) {
                  <li>
                    <div><strong>{{ artText(a.art) }}</strong>@if (a.partnerName) { · {{ a.partnerName }} }</div>
                    <div>{{ a.text }}</div>
                    @if (a.vermittlungen.length) {
                      <div class="klein">@for (v of a.vermittlungen; track v) { <a [routerLink]="['/vertrieb/verguetung/vermittlungen', v]">{{ v }}</a>{{ $last ? '' : ', ' }} }</div>
                    }
                    @if (rolle() === 'COMPLIANCE') { <button type="button" class="btn link klein" (click)="vorbelegen(a)">Prüfung dokumentieren</button> }
                  </li>
                }
              </ul>
            } @else { <p class="gut mit-symbol"><vp-symbol name="circle-check" [groesse]="16" /> Keine Auffälligkeiten.</p> }
            <p class="leise klein">Geprüft werden: Häufung je Vermittler (ab 5 in 30 Tagen), gleiche Kontaktdaten bei verschiedenen Interessenten oder mit dem Vermittler,
              Stornoquote je Partner (ab 30 % bei mindestens 3 vergüteten Vermittlungen), wiederholte Versuche über gesperrte oder nicht freigegebene Partner
              (ab 3 in 30 Tagen) und das Werbebudget.</p>
          </section>
          @if (rolle() === 'COMPLIANCE') {
            <form class="vs-box formular" (submit)="$event.preventDefault(); dokumentieren()" aria-label="Prüfung dokumentieren">
              <h2>Prüfung dokumentieren</h2>
              <div class="feld"><label for="ko-text">Prüfung und Ergebnis</label>
                <textarea id="ko-text" name="text" rows="3" [(ngModel)]="d.text" [attr.aria-invalid]="!!felder()['text']"></textarea>
                @if (felder()['text']) { <span class="feldfehler">{{ felder()['text'] }}</span> }</div>
              @if (d.partnerId) { <p class="leise klein">Partner {{ d.partnerId }} · {{ artText(d.art) }}</p> }
              <button type="submit" class="btn primaer klein">Ins Prüfprotokoll</button>
            </form>
          }
        </div>
        <div class="stapel">
          <section class="vs-box">
            <h2>Werbebudget {{ k.werbebudget.jahr }}</h2>
            <dl class="daten">
              <dt>Budget</dt><dd>{{ k.werbebudget.budget }}</dd>
              <dt>Laienwerber</dt><dd>{{ k.werbebudget.laienwerber }} ({{ k.werbebudget.anteilProzent }} % des Budgets)</dd>
            </dl>
            <p class="leise klein">{{ k.werbebudget.herleitung }}. Entschädigungen der Laienwerber zählen zum Werbebudget, Vergütungen gewerblicher Vermittler nicht.</p>
            @if (rolle() === 'COMPLIANCE') {
              <form class="inline" (submit)="$event.preventDefault(); mitglieder()" aria-label="Mitgliederzahl für das Werbebudget">
                <div class="feld"><label for="ko-mitglieder">Mitglieder</label><input id="ko-mitglieder" name="mitglieder" inputmode="numeric" [(ngModel)]="anzahl" /></div>
                <button type="submit" class="btn klein">Übernehmen</button>
              </form>
            }
          </section>
          <section class="vs-box">
            <h2>Vermittlungen nach Status</h2>
            <table class="tabelle vs-tabelle"><caption class="sr-only">Vermittlungen nach Status</caption>
              <tbody>@for (s of status(k); track s[0]) { <tr><td>{{ s[0] }}</td><td class="rechts">{{ s[1] }}</td></tr> }</tbody></table>
          </section>
          <section class="vs-box">
            <h2>Dokumentierte Prüfungen</h2>
            <ol class="historie">
              @for (e of k.dokumentiert; track e.nr) { <li><div class="kopfzeile">{{ e.zeitpunkt | datum: true }} · {{ e.wer }}{{ e.partnerId ? ' · ' + e.partnerId : '' }}</div>{{ e.text }}</li> }
              @empty { <li class="leise">Noch keine.</li> }
            </ol>
          </section>
        </div>
      </div>
    } @else { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    .auff { list-style: none; margin: 0 0 .5rem; padding: 0; display: grid; gap: .6rem; font-size: .9rem; }
    .auff li { border-left: 3px solid var(--vp-fehler); padding-left: .55rem; display: grid; gap: .15rem; }
    .formular { display: grid; gap: .5rem; }
    .feldfehler { color: var(--vp-fehler); font-size: .8rem; }
    td.rechts { text-align: right; }
    .kennzahl .wert { font-size: 1.3rem; }
  `],
})
export class KontrollenComponent implements OnInit {
  private api = inject(VerguetungApi);
  readonly k = signal<Kontrollen | null>(null);
  readonly rolle = signal('');
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly felder = signal<Record<string, string>>({});
  private texte: Record<string, string> = {};
  d = { text: '', partnerId: '', art: '' };
  anzahl = '';

  async ngOnInit() {
    try {
      const kat = await this.api.kataloge();
      this.rolle.set(kat.rolle);
      this.texte = kat.vermittlungsstatus;
      await this.laden();
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  private async laden() {
    const k = await this.api.kontrollen();
    this.k.set(k);
    this.anzahl = String(k.werbebudget.mitglieder);
  }

  artText(a: string) { return AUFFAELLIGKEIT_TEXT[a] ?? a; }
  status(k: Kontrollen) { return Object.entries(k.kennzahlen.jeStatus).map(([s, n]) => [this.texte[s] ?? s, n] as [string, number]); }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
  }

  vorbelegen(a: Auffaelligkeit) {
    this.d = { text: `${this.artText(a.art)} geprüft: `, partnerId: a.partnerId ?? '', art: a.art };
    setTimeout(() => document.getElementById('ko-text')?.focus());
  }

  async dokumentieren() {
    this.felder.set({});
    try {
      await this.api.kontrolleDokumentieren(this.d);
      this.d = { text: '', partnerId: '', art: '' };
      await this.laden();
      this.zeigen('Prüfung im Prüfprotokoll dokumentiert.');
    } catch (e) {
      const f = fehlerAus(e);
      this.felder.set(f.felder);
      this.zeigen(f.text, true);
    }
  }

  async mitglieder() {
    try {
      await this.api.mitglieder(this.anzahl);
      await this.laden();
      this.zeigen('Mitgliederzahl übernommen.');
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}

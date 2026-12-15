import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VerguetungApi, Vermittlung } from './verguetung-api.service';
import { euro, VerguetungNavComponent, VStatusComponent } from './verguetung-bausteine';

type Formular = '' | 'ZURUECKWEISEN' | 'STORNIEREN' | 'BESTAETIGEN' | 'VERWERFEN' | 'KORRIGIEREN';

/**
 * Vermittlung im Detail: Zuordnung mit Herkunft, Stand bei der Übermittlung, Voraussetzungen, Berechnungsgrundlage, Buchungen und
 * Verlauf; Prüfung und Freigabe (zwei Personen), Zurückweisung, Storno, Klärung und Korrektur der Zuordnung.
 */
@Component({
  selector: 'vs-vermittlung-detail',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, VerguetungNavComponent, VStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <vs-verguetung-nav />
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/vertrieb/verguetung">Zu den Vermittlungen</a></div> }
    @if (v(); as v) {
      <div class="vs-seitenkopf">
        <h1>Vermittlung {{ v.id }}</h1>
        <vs-vstatus [status]="v.status" [text]="v.statusText" />
        <span class="leise">{{ v.leadStatus }}</span>
        <div class="rechts"><a class="btn link klein" routerLink="/vertrieb/verguetung">Zur Liste</a></div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
      @if (v.zuordnung === 'KLAERUNG') {
        <div class="hinweis mit-symbol" role="note"><vp-symbol name="circle-alert" [groesse]="18" />
          <div><p><strong>Zuordnung in Klärung.</strong> Die Compliance entscheidet, ob die Vermittlung so zugeordnet bleibt.</p>
            <ul>@for (h of v.hinweise; track h) { <li>{{ h }}</li> }</ul></div></div>
      }
      <div class="spalten">
        <div class="stapel">
          <section class="vs-box">
            <h2>Zuordnung</h2>
            <dl class="daten">
              <dt>Interessent</dt><dd>{{ v.interessent }} · Lead {{ v.leadNummer ?? v.leadId }}</dd>
              <dt>Partner</dt><dd>{{ v.partnerName }} ({{ v.partnerId }})</dd>
              <dt>Vermittler</dt><dd>{{ v.vermittlerName }} ({{ v.vermittlerId }})</dd>
              <dt>Übermittelt am</dt><dd>{{ v.uebermitteltAm | datum: true }}</dd>
              <dt>Herkunft</dt><dd>{{ v.herkunft.quelle }}{{ v.herkunft.kanal ? ' · ' + v.herkunft.kanal : '' }}, erfasst von {{ v.herkunft.erfasstVon }}</dd>
              <dt>Zuordnung</dt><dd>{{ zuordnungText(v.zuordnung) }}</dd>
              @if (v.korrektur; as k) {
                <dt>Entscheidung</dt><dd>{{ k.entschiedenVon }} am {{ k.entschiedenAm | datum }}: {{ k.grund }}
                  @if (k.vorherVermittler) { <div class="leise klein">vorher {{ k.vorherVermittler }} ({{ k.vorherVermittlerId }}), {{ k.vorherPartner }}</div> }</dd>
              }
              @if (v.versichertennummer) { <dt>Versichertennummer</dt><dd>{{ v.versichertennummer }}</dd> }
              @if (v.mitgliedAb) { <dt>Mitglied seit</dt><dd>{{ v.mitgliedAb | datum }}</dd> }
            </dl>
          </section>
          <section class="vs-box">
            <h2>Stand bei der Übermittlung</h2>
            @if (v.stand.hinweis) { <p class="leise klein">{{ v.stand.hinweis }}</p> }
            <dl class="daten">
              <dt>Partnertyp</dt><dd>{{ v.stand.typName }} · {{ v.klasseText }}</dd>
              <dt>Partner</dt><dd [class.mangel]="!erlaubt(v.stand.partnerStatus)">{{ v.stand.partnerStatus }}</dd>
              <dt>Vermittler</dt><dd [class.mangel]="!erlaubt(v.stand.vermittlerStatus)">{{ v.stand.vermittlerStatus }}</dd>
              <dt>Vertrag</dt><dd>{{ v.stand.vertragsstatus }}{{ v.stand.vertragVersion ? ' (Version ' + v.stand.vertragVersion + ')' : '' }}</dd>
              <dt>Nachweise</dt><dd>@if (v.stand.nachweisMaengel.length) { <span class="mangel">{{ v.stand.nachweisMaengel.join('; ') }}</span> } @else { <span class="gut">vollständig</span> }</dd>
              @if (v.stand.klasse === 'GEWERBLICH') { <dt>Erlaubnis § 34d GewO</dt><dd [class.gut]="v.stand.erlaubnis" [class.mangel]="!v.stand.erlaubnis">{{ v.stand.erlaubnis ? 'liegt vor' : 'fehlt' }}</dd> }
            </dl>
          </section>
        </div>
        <div class="stapel">
          <section class="vs-box">
            <h2>Vergütung</h2>
            @if (v.maengel?.length) {
              <p class="mangel">Nicht vergütungsfähig:</p>
              <ul class="maengel">@for (m of v.maengel; track m) { <li>{{ m }}</li> }</ul>
            }
            @if (v.grundlage; as g) {
              <dl class="daten">
                <dt>Betrag</dt><dd><strong>{{ euro(g.betragCent) }}</strong>@if (g.gekappt) { <span class="leise"> (auf den Höchstbetrag begrenzt)</span> }</dd>
                <dt>Modell</dt><dd>{{ g.modellId }}, gültig ab {{ g.modellGueltigAb | datum }}: {{ euro(g.modellBetragCent) }}</dd>
                <dt>Höchstbetrag</dt><dd>{{ g.herleitung }}</dd>
                <dt>Stichtag</dt><dd>Beginn der Mitgliedschaft {{ g.stichtag | datum }}</dd>
                <dt>Haftungszeit</dt><dd>{{ g.haftungMonate }} Monate (bis {{ g.haftungBis | datum }})</dd>
                <dt>Abrechnung</dt><dd>{{ g.abrechnungsweg === 'GUTSCHRIFT' ? 'Gutschrift durch die Kasse' : 'Rechnung des Partners' }}
                  @if (v.abrechnungId) { · <a [routerLink]="['/vertrieb/verguetung/abrechnungen', v.abrechnungId]">{{ v.abrechnungId }}</a> }</dd>
              </dl>
            } @else if (!v.maengel?.length) {
              <p class="leise">Bewertet wird, sobald das führende System die Mitgliedschaft bestätigt (Antrag genehmigt, Beginn erreicht).</p>
            }
            @if (v.pruefung) { <p class="klein">Geprüft von {{ v.pruefung.geprueftVon }} am {{ v.pruefung.geprueftAm | datum: true }}</p> }
            @if (v.freigabe) { <p class="klein">Freigegeben von {{ v.freigabe.freigegebenVon }} am {{ v.freigabe.freigegebenAm | datum: true }}</p> }
            @if (v.stornoGrund) { <p class="klein mangel">Storniert: {{ v.stornoGrund }}</p> }

            <div class="knopfreihe">
              @if (rolle() === 'ABRECHNUNG' && v.status === 'VERGUETUNGSFAEHIG') { <button type="button" class="btn primaer klein" (click)="aktion('PRUEFEN')">Prüfen</button> }
              @if ((rolle() === 'ABRECHNUNG' || rolle() === 'COMPLIANCE') && v.status === 'GEPRUEFT') {
                <button type="button" class="btn primaer klein" (click)="aktion('FREIGEBEN')" [disabled]="v.pruefung?.geprueftVonId === ich()">Freigeben</button>
              }
              @if ((rolle() === 'ABRECHNUNG' || rolle() === 'COMPLIANCE') && (v.status === 'VERGUETUNGSFAEHIG' || v.status === 'GEPRUEFT')) {
                <button type="button" class="btn klein" (click)="oeffnen('ZURUECKWEISEN')">Zurückweisen</button>
              }
              @if (rolle() === 'ABRECHNUNG' && verguetet().includes(v.status)) { <button type="button" class="btn klein" (click)="oeffnen('STORNIEREN')">Stornieren</button> }
              @if ((rolle() === 'ABRECHNUNG' || rolle() === 'COMPLIANCE') && v.status === 'NICHT_VERGUETUNGSFAEHIG' && v.zuordnung !== 'VERWORFEN') {
                <button type="button" class="btn klein" (click)="neuBewerten()">Neu bewerten</button>
              }
            </div>
            @if (v.status === 'GEPRUEFT' && v.pruefung?.geprueftVonId === ich()) {
              <p class="leise klein">Sie haben geprüft – die Freigabe erteilt eine zweite Person (Vier-Augen-Prinzip).</p>
            }
          </section>
          @if (rolle() === 'COMPLIANCE' && klaerbar()) {
            <section class="vs-box">
              <h2>Zuordnung klären</h2>
              @if (v.korrektur) { <p class="leise">Die Zuordnung wurde bereits entschieden und ist gesperrt.</p> }
              @else {
                <div class="knopfreihe">
                  <button type="button" class="btn klein" (click)="oeffnen('BESTAETIGEN')">Zuordnung bestätigen</button>
                  <button type="button" class="btn klein" (click)="oeffnen('KORRIGIEREN')">Zuordnung korrigieren</button>
                  <button type="button" class="btn klein" (click)="oeffnen('VERWERFEN')">Zuordnung verwerfen</button>
                </div>
              }
            </section>
          }
          @if (formular()) {
            <form class="vs-box" (submit)="$event.preventDefault(); absenden()" [attr.aria-label]="formularTitel()">
              <h2>{{ formularTitel() }}</h2>
              @if (formular() === 'KORRIGIEREN') {
                <div class="feld"><label for="vd-vermittler">Richtige Vermittler-ID</label>
                  <input id="vd-vermittler" name="vermittlerId" [(ngModel)]="vermittlerId" placeholder="VM-…" [attr.aria-invalid]="!!felder()['vermittlerId']" />
                  @if (felder()['vermittlerId']) { <span class="feldfehler">{{ felder()['vermittlerId'] }}</span> }</div>
              }
              <div class="feld"><label for="vd-grund">Begründung</label>
                <textarea id="vd-grund" name="grund" rows="3" [(ngModel)]="grund" [attr.aria-invalid]="!!felder()['grund']"></textarea>
                @if (felder()['grund']) { <span class="feldfehler">{{ felder()['grund'] }}</span> }</div>
              <div class="knopfreihe"><button type="submit" class="btn primaer klein">{{ formularTitel() }}</button>
                <button type="button" class="btn link klein" (click)="formular.set('')">Abbrechen</button></div>
            </form>
          }
          @if (v.buchungen?.length) {
            <section class="vs-box">
              <h2>Buchungen</h2>
              <table class="tabelle vs-tabelle"><caption class="sr-only">Buchungen der Vermittlung</caption>
                <thead><tr><th scope="col">Nr.</th><th scope="col">Art</th><th scope="col">Status</th><th scope="col" class="rechts">Betrag</th></tr></thead>
                <tbody>@for (b of v.buchungen; track b.nr) {
                  <tr><td>{{ b.nr }}</td><td>{{ b.artText }}<div class="leise klein">{{ b.text }}</div></td><td><vs-vstatus [status]="b.status" [text]="b.statusText" /></td>
                    <td class="rechts nowrap">{{ b.betrag }}</td></tr>
                }</tbody></table>
            </section>
          }
          <section class="vs-box">
            <h2>Verlauf</h2>
            <ol class="historie">@for (e of verlauf(); track $index) { <li><div class="kopfzeile">{{ e.zeitpunkt | datum: true }} · {{ e.wer }}</div>{{ e.text }}</li> }</ol>
          </section>
        </div>
      </div>
    } @else if (!fehlerSeite()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    .maengel { margin: 0 0 .5rem; padding-left: 1.1rem; font-size: .875rem; }
    th.rechts, td.rechts { text-align: right; }
    .feldfehler { color: var(--vp-fehler); font-size: .8rem; }
    form.vs-box { display: grid; gap: .5rem; }
  `],
})
export class VermittlungDetailComponent implements OnInit {
  private api = inject(VerguetungApi);
  readonly id = input.required<string>();
  readonly v = signal<Vermittlung | null>(null);
  readonly rolle = signal('');
  readonly ich = signal('');
  readonly fehlerSeite = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly formular = signal<Formular>('');
  readonly felder = signal<Record<string, string>>({});
  readonly verguetet = signal(['VERGUETUNGSFAEHIG', 'GEPRUEFT', 'FREIGEGEBEN', 'ABGERECHNET']);
  readonly verlauf = computed(() => [...(this.v()?.verlauf ?? [])].reverse());
  readonly klaerbar = computed(() => ['OFFEN', 'KLAERUNG', 'VERGUETUNGSFAEHIG', 'NICHT_VERGUETUNGSFAEHIG'].includes(this.v()?.status ?? ''));
  readonly euro = euro;
  grund = '';
  vermittlerId = '';

  async ngOnInit() {
    try {
      const [k, v] = await Promise.all([this.api.kataloge(), this.api.vermittlung(this.id())]);
      this.rolle.set(k.rolle);
      this.ich.set(k.ich);
      this.v.set(v);
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  erlaubt(s: string) { return s === 'FREIGEGEBEN' || s === 'AKTIV'; }

  zuordnungText(z: string) {
    return z === 'EINDEUTIG' ? 'eindeutig' : z === 'KLAERUNG' ? 'in Klärung' : 'verworfen (keine Vergütung)';
  }

  formularTitel() {
    return { '': '', ZURUECKWEISEN: 'Zurückweisen', STORNIEREN: 'Stornieren', BESTAETIGEN: 'Zuordnung bestätigen', VERWERFEN: 'Zuordnung verwerfen',
      KORRIGIEREN: 'Zuordnung korrigieren' }[this.formular()];
  }

  oeffnen(f: Formular) {
    this.formular.set(f);
    this.grund = '';
    this.vermittlerId = '';
    this.felder.set({});
    setTimeout(() => document.getElementById(f === 'KORRIGIEREN' ? 'vd-vermittler' : 'vd-grund')?.focus());
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
  }

  private async ausfuehren(aufruf: () => Promise<Vermittlung>, erfolg: string) {
    this.felder.set({});
    try {
      this.v.set(await aufruf());
      this.formular.set('');
      this.zeigen(erfolg);
    } catch (e) {
      const f = fehlerAus(e);
      this.felder.set(f.felder);
      if (!Object.keys(f.felder).length || !this.formular()) this.zeigen(f.text, true);
    }
  }

  aktion(a: 'PRUEFEN' | 'FREIGEBEN') {
    const v = this.v()!;
    this.ausfuehren(() => this.api.aktion(v.id, { aktion: a }), a === 'PRUEFEN' ? 'Vergütung geprüft. Die Freigabe erteilt eine zweite Person.'
      : 'Vergütung freigegeben – sie geht in die Abrechnung des laufenden Monats ein.');
  }

  neuBewerten() {
    const v = this.v()!;
    this.ausfuehren(() => this.api.neuBewerten(v.id), 'Neu bewertet.');
  }

  absenden() {
    const v = this.v()!;
    const f = this.formular();
    if (f === 'ZURUECKWEISEN' || f === 'STORNIEREN') {
      this.ausfuehren(() => this.api.aktion(v.id, { aktion: f, grund: this.grund }), f === 'STORNIEREN' ? 'Vermittlung storniert.' : 'Vermittlung zurückgewiesen.');
    } else if (f) {
      this.ausfuehren(() => this.api.zuordnung(v.id, { aktion: f, grund: this.grund, vermittlerId: f === 'KORRIGIEREN' ? this.vermittlerId : undefined }),
        f === 'KORRIGIEREN' ? 'Zuordnung korrigiert und gesperrt.' : f === 'BESTAETIGEN' ? 'Zuordnung bestätigt.' : 'Zuordnung verworfen – keine Vergütung.');
    }
  }
}

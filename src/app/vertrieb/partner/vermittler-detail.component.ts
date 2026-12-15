import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { MITARBEITERROLLEN } from '../../core/models';
import { PartnerApi, Partnerkataloge, Vermittler } from './partner-api.service';
import { PARTNER_STIL, PartnerStatusComponent } from './partner-bausteine';
import { Aktionswunsch, HistorieComponent, LebenszyklusComponent, NachweiseComponent } from './partner-teile';

/** Vermittler-Profil: Angaben, Berechtigungszeitraum, Nachweise, Lebenszyklus, Vermittlungen und Historie. */
@Component({
  selector: 'vs-vermittler-detail',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, PartnerStatusComponent, LebenszyklusComponent, NachweiseComponent, HistorieComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/vertrieb/partner">Zur Partnerliste</a></div> }
    @if (v(); as v) {
      <div class="vs-seitenkopf">
        <h1>{{ v.name }}</h1>
        <span class="leise">Vermittler-ID {{ v.id }}</span>
        <vs-partnerstatus [status]="v.status" [text]="v.statusText" />
        <div class="rechts">
          @if (v.darfPflegen && !bearbeiten()) { <button type="button" class="btn klein" (click)="bearbeitenStarten()"><vp-symbol name="settings" [groesse]="15" /> Angaben bearbeiten</button> }
          <a class="btn link klein" [routerLink]="['/vertrieb/partner', v.partnerId]">Zum Partner {{ v.partnerName }}</a>
        </div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
      @if (v.vermittlungMoeglich) {
        <div class="hinweis erfolg mit-symbol" role="note"><vp-symbol name="circle-check" [groesse]="18" /><p>Kann Vermittlungen übermitteln.</p></div>
      } @else {
        <div class="hinweis fehler mit-symbol" role="note"><vp-symbol name="shield-alert" [groesse]="18" /><p><strong>Keine Vermittlungen möglich.</strong> {{ v.vermittlungGesperrtGrund }}</p></div>
      }
      @if (v.status === 'PRUEFUNG_AUSSTEHEND' && v.pruefung) {
        <div class="hinweis mit-symbol" role="note"><vp-symbol name="users" [groesse]="18" />
          <p>Geprüft von {{ v.pruefung.von }} am {{ v.pruefung.am | datum }}{{ v.pruefung.bemerkung ? ': ' + v.pruefung.bemerkung : '' }}. Die Freigabe erteilt eine andere Person.</p></div>
      }
      <div class="spalten">
        <div class="stapel">
          <section class="vs-box">
            <h2>Angaben</h2>
            @if (bearbeiten()) {
              <form (submit)="$event.preventDefault(); speichern()" novalidate>
                <div class="raster4">
                  @for (f of felder; track f[0]) {
                    <div class="feld"><label [for]="'v-' + f[0]">{{ f[1] }}</label><input [id]="'v-' + f[0]" [name]="f[0]" [type]="f[2] ?? 'text'" [(ngModel)]="d[f[0]]" [attr.aria-invalid]="!!fehler()[f[0]]" />
                      @if (fehler()[f[0]]) { <span class="feldfehler">{{ fehler()[f[0]] }}</span> }</div>
                  }
                  <div class="feld"><label for="v-typ">Art</label><select id="v-typ" name="typ" [(ngModel)]="d['typ']">
                    @for (t of eintraege(kat()?.vermittlertypen); track t[0]) { <option [value]="t[0]">{{ t[1] }}</option> }</select></div>
                  @for (f of anschriftFelder; track f[0]) {
                    <div class="feld"><label [for]="'va-' + f[0]">{{ f[1] }}</label><input [id]="'va-' + f[0]" [name]="'a-' + f[0]" [(ngModel)]="a[f[0]]" [attr.aria-invalid]="!!fehler()[f[0]]" />
                      @if (fehler()[f[0]]) { <span class="feldfehler">{{ fehler()[f[0]] }}</span> }</div>
                  }
                </div>
                <button type="submit" class="btn klein primaer">Speichern</button>
                <button type="button" class="btn link klein" (click)="bearbeiten.set(false)">Abbrechen</button>
              </form>
            } @else {
              <dl class="daten">
                <dt>Partner</dt><dd><a [routerLink]="['/vertrieb/partner', v.partnerId]">{{ v.partnerName }}</a></dd>
                <dt>Art</dt><dd>{{ v.typText }}</dd>
                <dt>Anschrift</dt><dd>{{ v.anschrift?.strasse }} {{ v.anschrift?.hausnummer }}<br />{{ v.anschrift?.plz }} {{ v.anschrift?.ort }}</dd>
                <dt>Kontakt</dt><dd>{{ v.email ?? '–' }}<br />{{ v.telefon }}</dd>
                <dt>Berechtigungszeitraum</dt><dd>{{ v.berechtigungVon ? (v.berechtigungVon | datum) : 'offen' }} – {{ v.berechtigungBis ? (v.berechtigungBis | datum) : 'unbefristet' }}</dd>
                @if (v.freigabe) { <dt>Freigegeben</dt><dd>{{ v.freigabe.von }}, {{ v.freigabe.am | datum }}</dd> }
              </dl>
            }
          </section>
          <section class="vs-box">
            <h2>Vermittlungen</h2>
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">Vermittlungen</caption>
              <thead><tr><th scope="col">Lead</th><th scope="col">Status</th><th scope="col">Datum</th></tr></thead>
              <tbody>
                @for (x of v.vermittlungen ?? []; track x.nummer) { <tr><td>{{ x.nummer }}</td><td>{{ x.statusText }}</td><td>{{ x.datum | datum }}</td></tr> }
                @empty { <tr><td colspan="3" class="leise">Noch keine Vermittlungen.</td></tr> }
              </tbody>
            </table>
          </section>
        </div>
        <div class="stapel">
          <section class="vs-box">
            <h2>Lebenszyklus</h2>
            <vs-lebenszyklus kennung="vermittler" [aktionen]="v.aktionen ?? []" [texte]="kat()?.aktionen ?? {}" (ausfuehren)="aktion($event)" />
          </section>
          <section class="vs-box">
            <h2>Legitimation und Nachweise</h2>
            <vs-nachweise objekt="vermittler" kennung="vn" [id]="v.id" [pflicht]="v.partnertyp?.nachweiseVermittler ?? []" [nachweise]="v.nachweise" [namen]="kat()?.nachweise ?? {}"
              [darfPflegen]="!!v.darfPflegen" [heute]="kat()?.heute ?? ''" (geaendert)="neuLaden($event)" />
          </section>
          <section class="vs-box">
            <h2>Historie</h2>
            <vs-historie [eintraege]="v.historie ?? []" [status]="kat()?.status ?? {}" [rollen]="rollen" />
          </section>
        </div>
      </div>
    }
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    .raster4 { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: .5rem .8rem; margin-bottom: .5rem; }
    .feldfehler { color: var(--vp-fehler); font-size: .82rem; }
  `],
})
export class VermittlerDetailComponent implements OnInit {
  private api = inject(PartnerApi);
  readonly id = input.required<string>();
  readonly kat = signal<Partnerkataloge | null>(null);
  readonly v = signal<Vermittler | null>(null);
  readonly fehlerSeite = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly bearbeiten = signal(false);
  readonly fehler = signal<Record<string, string>>({});
  readonly rollen = MITARBEITERROLLEN as Record<string, string>;
  readonly felder: [string, string, string?][] = [['vorname', 'Vorname'], ['nachname', 'Nachname'], ['email', 'E-Mail', 'email'], ['telefon', 'Telefon', 'tel'],
    ['berechtigungVon', 'Berechtigt ab', 'date'], ['berechtigungBis', 'Berechtigt bis', 'date']];
  readonly anschriftFelder: [string, string][] = [['strasse', 'Straße'], ['hausnummer', 'Hausnummer'], ['plz', 'PLZ'], ['ort', 'Ort']];
  d: Record<string, string> = {};
  a: Record<string, string> = {};

  async ngOnInit() {
    try {
      this.kat.set(await this.api.kataloge());
      await this.laden();
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  private async laden() { this.v.set(await this.api.vermittler(this.id())); }
  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
  }

  async neuLaden(text: string) {
    await this.laden();
    this.zeigen(text);
  }

  bearbeitenStarten() {
    const v = this.v()!;
    this.d = { vorname: v.vorname, nachname: v.nachname, email: v.email ?? '', telefon: v.telefon ?? '', typ: v.typ, berechtigungVon: v.berechtigungVon ?? '', berechtigungBis: v.berechtigungBis ?? '' };
    this.a = { strasse: v.anschrift?.strasse ?? '', hausnummer: v.anschrift?.hausnummer ?? '', plz: v.anschrift?.plz ?? '', ort: v.anschrift?.ort ?? '' };
    this.fehler.set({});
    this.bearbeiten.set(true);
  }

  async speichern() {
    this.fehler.set({});
    try {
      this.v.set(await this.api.vermittlerAendern(this.id(), { ...this.d, anschrift: this.a }));
      this.bearbeiten.set(false);
      this.zeigen('Angaben gespeichert.');
    } catch (e) {
      const f = fehlerAus(e);
      this.fehler.set(f.felder);
      this.zeigen(f.text, true);
    }
  }

  async aktion(w: Aktionswunsch) {
    try {
      this.v.set(await this.api.vermittlerAktion(this.id(), w));
      this.zeigen(`${this.kat()?.aktionen?.[w.aktion] ?? w.aktion}: erledigt. Status jetzt „${this.v()?.statusText}“.`);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}

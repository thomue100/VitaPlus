import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HatUngespeicherteAenderungen } from '../core/services/guards';
import { SitzungService } from '../core/services/sitzung.service';
import { SymbolComponent } from '../shared/symbol.component';
import { fehlerAus, VS_STIL } from './vertrieb-bausteine';
import { Lead, VermittlerAuswahl, VertriebApi, Vertriebskataloge } from './vertrieb-api.service';

type Eingabe = Partial<Pick<Lead, 'vorname' | 'nachname' | 'email' | 'telefon' | 'plz' | 'ort' | 'geburtsdatum' | 'quelle' | 'kanal' | 'vermittlerId'
  | 'empfohlenVon' | 'kampagne' | 'herkunft' | 'einwilligung' | 'einwilligungAm' | 'einwilligungNachweis' | 'rechtsgrundlage' | 'zustaendigId'>>;

const FELDER: (keyof Eingabe)[] = ['vorname', 'nachname', 'email', 'telefon', 'plz', 'ort', 'geburtsdatum', 'quelle', 'kanal', 'vermittlerId', 'empfohlenVon',
  'kampagne', 'herkunft', 'einwilligung', 'einwilligungAm', 'einwilligungNachweis', 'rechtsgrundlage', 'zustaendigId'];

/** Lead anlegen oder bearbeiten. Pflichtangaben, Einwilligung und Dubletten prüft das Backend; die Seite zeigt die Meldungen am Feld. */
@Component({
  selector: 'vs-lead-formular',
  imports: [FormsModule, RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>{{ id() ? 'Lead ' + (nummer() ?? '') + ' bearbeiten' : 'Neuer Lead' }}</h1>
      <a class="btn link klein rechts" [routerLink]="id() ? ['/vertrieb/leads', id()] : ['/vertrieb']">Abbrechen</a>
    </div>
    @if (meldung(); as m) {
      <div class="hinweis mit-symbol" [class.fehler]="m.art === 'fehler'" [class.warnung]="m.art === 'warnung'" role="alert" tabindex="-1" id="formular-meldung">
        <vp-symbol [name]="m.art === 'warnung' ? 'triangle-alert' : 'circle-alert'" [groesse]="18" />
        <div><p>{{ m.text }}</p>
          @if (m.art === 'warnung') { <button type="button" class="btn klein" (click)="speichern(true)">Es ist eine andere Person – trotzdem speichern</button> }
        </div>
      </div>
    }
    <form class="raster" (submit)="$event.preventDefault(); speichern(false)" novalidate>
      <fieldset class="vs-box">
        <legend>Person und Kontakt</legend>
        <div class="zeilen">
          <div class="feld"><label for="vorname" class="pflicht">Vorname</label><input id="vorname" name="vorname" [(ngModel)]="d.vorname" (ngModelChange)="geaendert()" autocomplete="off" [attr.aria-invalid]="!!fehler()['vorname']" [attr.aria-describedby]="fehler()['vorname'] ? 'vorname-f' : null" />
            @if (fehler()['vorname']) { <span class="feldfehler" id="vorname-f">{{ fehler()['vorname'] }}</span> }</div>
          <div class="feld"><label for="nachname" class="pflicht">Nachname</label><input id="nachname" name="nachname" [(ngModel)]="d.nachname" (ngModelChange)="geaendert()" autocomplete="off" [attr.aria-invalid]="!!fehler()['nachname']" [attr.aria-describedby]="fehler()['nachname'] ? 'nachname-f' : null" />
            @if (fehler()['nachname']) { <span class="feldfehler" id="nachname-f">{{ fehler()['nachname'] }}</span> }</div>
          <div class="feld"><label for="email">E-Mail</label><input id="email" name="email" type="email" [(ngModel)]="d.email" (ngModelChange)="geaendert()" autocomplete="off" [attr.aria-invalid]="!!fehler()['email']" [attr.aria-describedby]="fehler()['email'] ? 'email-f' : 'email-h'" />
            @if (fehler()['email']) { <span class="feldfehler" id="email-f">{{ fehler()['email'] }}</span> } @else { <span class="hilfe" id="email-h">E-Mail oder Telefon ist Pflicht.</span> }</div>
          <div class="feld"><label for="telefon">Telefon</label><input id="telefon" name="telefon" type="tel" [(ngModel)]="d.telefon" (ngModelChange)="geaendert()" autocomplete="off" [attr.aria-invalid]="!!fehler()['telefon']" [attr.aria-describedby]="fehler()['telefon'] ? 'telefon-f' : null" />
            @if (fehler()['telefon']) { <span class="feldfehler" id="telefon-f">{{ fehler()['telefon'] }}</span> }</div>
          <div class="feld kurz"><label for="plz">PLZ</label><input id="plz" name="plz" inputmode="numeric" maxlength="5" [(ngModel)]="d.plz" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['plz']" [attr.aria-describedby]="fehler()['plz'] ? 'plz-f' : 'plz-h'" />
            @if (fehler()['plz']) { <span class="feldfehler" id="plz-f">{{ fehler()['plz'] }}</span> } @else { <span class="hilfe" id="plz-h">Bestimmt das Vertriebsgebiet.</span> }</div>
          <div class="feld"><label for="ort">Ort</label><input id="ort" name="ort" [(ngModel)]="d.ort" (ngModelChange)="geaendert()" /></div>
          <div class="feld"><label for="geburtsdatum">Geburtsdatum</label><input id="geburtsdatum" name="geburtsdatum" type="date" [(ngModel)]="d.geburtsdatum" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['geburtsdatum']" [attr.aria-describedby]="fehler()['geburtsdatum'] ? 'geb-f' : null" />
            @if (fehler()['geburtsdatum']) { <span class="feldfehler" id="geb-f">{{ fehler()['geburtsdatum'] }}</span> }</div>
        </div>
      </fieldset>

      <fieldset class="vs-box">
        <legend>Herkunft</legend>
        <div class="zeilen">
          <div class="feld"><label for="quelle" class="pflicht">Quelle</label>
            @if (istWeb()) { <input id="quelle" name="quelle" [value]="kat()?.quellen?.['WEB']" readonly /> }
            @else {
              <select id="quelle" name="quelle" [(ngModel)]="d.quelle" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['quelle']" [attr.aria-describedby]="fehler()['quelle'] ? 'quelle-f' : null">
                <option [ngValue]="undefined">Bitte wählen</option>
                @for (q of quellen(); track q[0]) { <option [value]="q[0]">{{ q[1] }}</option> }
              </select>
            }
            @if (fehler()['quelle']) { <span class="feldfehler" id="quelle-f">{{ fehler()['quelle'] }}</span> }</div>
          <div class="feld"><label for="kanal" class="pflicht">Kanal</label>
            <select id="kanal" name="kanal" [(ngModel)]="d.kanal" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['kanal']" [attr.aria-describedby]="fehler()['kanal'] ? 'kanal-f' : null">
              <option [ngValue]="undefined">Bitte wählen</option>
              @for (q of eintraege(kat()?.kanaele); track q[0]) { <option [value]="q[0]">{{ q[1] }}</option> }
            </select>
            @if (fehler()['kanal']) { <span class="feldfehler" id="kanal-f">{{ fehler()['kanal'] }}</span> }</div>
          @if (d.quelle === 'VERMITTLER' || d.quelle === 'EMPFEHLUNG') {
            <div class="feld"><label for="vermittlerId" [class.pflicht]="d.quelle === 'VERMITTLER'">Vermittler-ID{{ d.quelle === 'EMPFEHLUNG' ? ' (registrierter Werber, optional)' : '' }}</label>
              <input id="vermittlerId" name="vermittlerId" list="vermittler-liste" [(ngModel)]="d.vermittlerId" (ngModelChange)="geaendert()" placeholder="VM-…" autocomplete="off"
                [attr.aria-invalid]="!!fehler()['vermittlerId']" [attr.aria-describedby]="fehler()['vermittlerId'] ? 'verm-f' : 'verm-h'" />
              <datalist id="vermittler-liste">@for (v of auswahl(); track v.id) { <option [value]="v.id">{{ v.name }} – {{ v.partnerName }}{{ v.zulaessig ? '' : ' (nicht zulässig)' }}</option> }</datalist>
              @if (fehler()['vermittlerId']) { <span class="feldfehler" id="verm-f">{{ fehler()['vermittlerId'] }}</span> }
              @else if (gewaehlt(); as v) { <span class="hilfe" id="verm-h">{{ v.name }}, {{ v.partnerName }} ({{ v.partnerTyp }}){{ v.zulaessig ? '' : ' – ' + v.grund }}</span> }
              @else { <span class="hilfe" id="verm-h">Nur freigegebene Partner und Vermittler können Vermittlungen übermitteln.</span> }</div>
          }
          @if (d.quelle === 'EMPFEHLUNG') {
            <div class="feld"><label for="empfohlenVon" [class.pflicht]="!d.vermittlerId">Empfohlen von</label><input id="empfohlenVon" name="empfohlenVon" [(ngModel)]="d.empfohlenVon" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['empfohlenVon']" [attr.aria-describedby]="fehler()['empfohlenVon'] ? 'empf-f' : null" />
              @if (fehler()['empfohlenVon']) { <span class="feldfehler" id="empf-f">{{ fehler()['empfohlenVon'] }}</span> }</div>
          }
          @if (d.quelle === 'KAMPAGNE') {
            <div class="feld"><label for="kampagne">Kampagne</label><input id="kampagne" name="kampagne" [(ngModel)]="d.kampagne" (ngModelChange)="geaendert()" /></div>
          }
          <div class="feld breit"><label for="herkunft" class="pflicht">Herkunft der Kontaktdaten</label><input id="herkunft" name="herkunft" [(ngModel)]="d.herkunft" (ngModelChange)="geaendert()" placeholder="z. B. Gesundheitstage Leipzig, Kontaktkarte am Stand" [attr.aria-invalid]="!!fehler()['herkunft']" [attr.aria-describedby]="fehler()['herkunft'] ? 'herk-f' : 'herk-h'" />
            @if (fehler()['herkunft']) { <span class="feldfehler" id="herk-f">{{ fehler()['herkunft'] }}</span> } @else { <span class="hilfe" id="herk-h">Pflicht für die Auskunft nach Art. 14 und 15 DSGVO.</span> }</div>
          @if (istLeitung()) {
            <div class="feld"><label for="zustaendig">Zuständig</label>
              <select id="zustaendig" name="zustaendig" [(ngModel)]="d.zustaendigId" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['zustaendigId']">
                <option [ngValue]="undefined">{{ id() ? 'Niemand' : 'Ich selbst' }}</option>
                @for (p of kat()?.mitarbeitende ?? []; track p.id) { <option [value]="p.id">{{ p.name }}</option> }
              </select>
              @if (fehler()['zustaendigId']) { <span class="feldfehler">{{ fehler()['zustaendigId'] }}</span> }</div>
          }
        </div>
      </fieldset>

      <fieldset class="vs-box">
        <legend>Werbeeinwilligung und Rechtsgrundlage</legend>
        <p class="leise klein">Ansprechen darf der Vertrieb nur mit dokumentierter Werbeeinwilligung (§ 7 Abs. 2 UWG, Nachweis nach § 7a UWG) oder wenn die Person selbst um Kontakt gebeten hat.</p>
        <div class="optionen" role="radiogroup" aria-labelledby="einw-l" [attr.aria-describedby]="fehler()['einwilligung'] ? 'einw-f' : null">
          <span id="einw-l" class="label pflicht">Einwilligung</span>
          @for (e of eintraege(kat()?.einwilligung); track e[0]) {
            <label class="auswahl"><input type="radio" name="einwilligung" [value]="e[0]" [(ngModel)]="d.einwilligung" (ngModelChange)="geaendert()" /> {{ e[1] }}</label>
          }
          @if (fehler()['einwilligung']) { <span class="feldfehler" id="einw-f">{{ fehler()['einwilligung'] }}</span> }
        </div>
        @if (d.einwilligung === 'JA') {
          <div class="zeilen mt">
            <div class="feld"><label for="einwilligungAm" class="pflicht">Erteilt am</label><input id="einwilligungAm" name="einwilligungAm" type="date" [(ngModel)]="d.einwilligungAm" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['einwilligungAm']" [attr.aria-describedby]="fehler()['einwilligungAm'] ? 'eam-f' : null" />
              @if (fehler()['einwilligungAm']) { <span class="feldfehler" id="eam-f">{{ fehler()['einwilligungAm'] }}</span> }</div>
            <div class="feld breit"><label for="einwilligungNachweis" class="pflicht">Nachweis</label><input id="einwilligungNachweis" name="einwilligungNachweis" [(ngModel)]="d.einwilligungNachweis" (ngModelChange)="geaendert()" placeholder="z. B. unterschriebene Kontaktkarte, Double-Opt-in" [attr.aria-invalid]="!!fehler()['einwilligungNachweis']" [attr.aria-describedby]="fehler()['einwilligungNachweis'] ? 'enw-f' : null" />
              @if (fehler()['einwilligungNachweis']) { <span class="feldfehler" id="enw-f">{{ fehler()['einwilligungNachweis'] }}</span> }</div>
          </div>
        }
        @if (d.einwilligung === 'RECHTSGRUNDLAGE') {
          <div class="feld mt"><label for="rechtsgrundlage" class="pflicht">Rechtsgrundlage</label>
            <select id="rechtsgrundlage" name="rechtsgrundlage" [(ngModel)]="d.rechtsgrundlage" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['rechtsgrundlage']" [attr.aria-describedby]="fehler()['rechtsgrundlage'] ? 'rg-f' : null">
              <option [ngValue]="undefined">Bitte wählen</option>
              @for (r of eintraege(kat()?.rechtsgrundlagen); track r[0]) { <option [value]="r[0]">{{ r[1] }}</option> }
            </select>
            @if (fehler()['rechtsgrundlage']) { <span class="feldfehler" id="rg-f">{{ fehler()['rechtsgrundlage'] }}</span> }</div>
        }
        @if (d.einwilligung === 'NEIN') { <p class="hinweis warnung klein">Ohne Einwilligung bleibt jede Kontaktaufnahme gesperrt, bis eine Einwilligung dokumentiert ist.</p> }
      </fieldset>

      <div class="aktionen"><button type="submit" class="btn primaer" [disabled]="sendet()">{{ id() ? 'Änderungen speichern' : 'Lead anlegen' }}</button></div>
    </form>
  `,
  styles: [VS_STIL, `
    .raster { display: grid; gap: .75rem; max-width: 980px; }
    fieldset.vs-box { margin: 0; }
    legend { font-weight: 700; padding: 0 .3rem; }
    .zeilen { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: .6rem .9rem; }
    .feld.breit { grid-column: span 2; }
    .feld input, .feld select { padding: .35rem .5rem; }
    .feldfehler { color: var(--vp-fehler); font-size: .82rem; }
    .optionen { display: flex; flex-wrap: wrap; gap: .4rem 1.2rem; align-items: center; }
    .auswahl { display: inline-flex; gap: .35rem; align-items: center; }
  `],
})
export class LeadFormularComponent implements OnInit, HatUngespeicherteAenderungen {
  private api = inject(VertriebApi);
  private router = inject(Router);
  private sitzung = inject(SitzungService);
  /** Kennung aus der Route (leer = neuer Lead) */
  readonly id = input<string>();
  readonly kat = signal<Vertriebskataloge | null>(null);
  readonly nummer = signal<string | null>(null);
  readonly fehler = signal<Record<string, string>>({});
  readonly meldung = signal<{ text: string; art: 'fehler' | 'warnung' } | null>(null);
  readonly sendet = signal(false);
  readonly istWeb = signal(false);
  readonly istLeitung = computed(() => this.sitzung.benutzer()?.rolle === 'VERTRIEBSLEITUNG');
  readonly quellen = computed(() => Object.entries(this.kat()?.quellen ?? {}).filter(([k]) => k !== 'WEB'));
  d: Eingabe = {};
  private dirty = false;
  readonly auswahl = signal<VermittlerAuswahl[]>([]);

  gewaehlt(): VermittlerAuswahl | undefined {
    const id = (this.d.vermittlerId ?? '').trim().toUpperCase();
    return this.auswahl().find(v => v.id === id);
  }

  async ngOnInit() {
    try {
      this.kat.set(await this.api.kataloge());
      this.api.vermittlerauswahl().then(a => this.auswahl.set(a), () => undefined);
      const id = this.id();
      if (id) {
        const l = await this.api.lead(id);
        this.nummer.set(l.nummer);
        this.istWeb.set(l.quelle === 'WEB');
        for (const f of FELDER) (this.d as Record<string, unknown>)[f] = l[f] ?? undefined;
      }
    } catch (e) {
      this.meldung.set({ text: fehlerAus(e).text, art: 'fehler' });
    }
  }

  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }
  geaendert() { this.dirty = true; }
  ungespeichert() { return this.dirty; }

  async speichern(dubletteBestaetigt: boolean) {
    this.sendet.set(true);
    this.meldung.set(null);
    this.fehler.set({});
    const daten: Record<string, unknown> = {};
    for (const f of FELDER) daten[f] = this.d[f] === '' ? null : (this.d[f] ?? null);
    if (!this.istLeitung()) delete daten['zustaendigId'];
    if (dubletteBestaetigt) daten['dubletteBestaetigt'] = true;
    try {
      const id = this.id();
      const l = id ? await this.api.aendern(id, daten) : await this.api.anlegen(daten);
      this.dirty = false;
      this.router.navigate(['/vertrieb/leads', l.id], { state: { meldung: id ? 'Änderungen gespeichert.' : `Lead ${l.nummer} angelegt.` } });
    } catch (e) {
      const f = fehlerAus(e);
      this.fehler.set(f.felder);
      const dublette = f.code === 'DUBLETTE_MOEGLICH';
      this.meldung.set({ text: f.text, art: dublette ? 'warnung' : 'fehler' });
      setTimeout(() => (document.getElementById(f.code?.startsWith('DUBLETTE') || !f.feld ? 'formular-meldung' : f.feld) ?? document.getElementById('formular-meldung'))?.focus());
    } finally {
      this.sendet.set(false);
    }
  }
}

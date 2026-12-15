import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HatUngespeicherteAenderungen } from '../../core/services/guards';
import { SitzungService } from '../../core/services/sitzung.service';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Ansprechpartner, PartnerApi, Partnerkataloge } from './partner-api.service';

interface Feld { key: string; label: string; fehler: string; typ?: string; hilfe?: string; auto?: string }

const STAMM: Feld[] = [
  { key: 'name', label: 'Name bzw. Firmenname', fehler: 'name' },
  { key: 'rechtsform', label: 'Rechtsform', fehler: 'rechtsform', hilfe: 'Bei Unternehmen Pflicht, z. B. GmbH, e. V.' },
  { key: 'email', label: 'E-Mail', fehler: 'email', typ: 'email' },
  { key: 'telefon', label: 'Telefon', fehler: 'telefon', typ: 'tel' },
  { key: 'website', label: 'Website', fehler: 'website', typ: 'url', hilfe: 'Mit https://; bei Onlinepartnern Pflicht.' },
];
const ANSCHRIFT: Feld[] = [
  { key: 'strasse', label: 'Straße', fehler: 'strasse' },
  { key: 'hausnummer', label: 'Hausnummer', fehler: 'strasse' },
  { key: 'plz', label: 'PLZ', fehler: 'plz', hilfe: 'Bestimmt die Region.' },
  { key: 'ort', label: 'Ort', fehler: 'ort' },
];

/** Partner anlegen oder Stammdaten ändern (Partnerbetreuung, Vertriebsleitung). */
@Component({
  selector: 'vs-partner-formular',
  imports: [FormsModule, RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>{{ id() ? 'Partner ' + id() + ' bearbeiten' : 'Neuer Partner' }}</h1>
      <a class="btn link klein rechts" [routerLink]="id() ? ['/vertrieb/partner', id()] : ['/vertrieb/partner']">Abbrechen</a>
    </div>
    @if (meldung()) { <div class="hinweis fehler mit-symbol" role="alert" tabindex="-1" id="formular-meldung"><vp-symbol name="circle-alert" [groesse]="18" /><p>{{ meldung() }}</p></div> }
    <form class="raster" (submit)="$event.preventDefault(); speichern()" novalidate>
      <fieldset class="vs-box">
        <legend>Partner</legend>
        <div class="zeilen">
          <div class="feld"><label for="typ" class="pflicht">Partnertyp</label>
            <select id="typ" name="typ" [(ngModel)]="d['typ']" (ngModelChange)="geaendert()" [disabled]="typFest()" [attr.aria-invalid]="!!fehler()['typ']">
              <option [ngValue]="undefined">Bitte wählen</option>
              @for (t of typen(); track t.schluessel) { <option [value]="t.schluessel">{{ t.name }}</option> }
            </select>
            @if (fehler()['typ']) { <span class="feldfehler">{{ fehler()['typ'] }}</span> } @else if (typ(); as t) { <span class="hilfe">{{ t.beschreibung }}</span> }</div>
          @for (f of stamm; track f.key) {
            <div class="feld"><label [for]="f.key" [class.pflicht]="f.key === 'name'">{{ f.label }}</label>
              <input [id]="f.key" [name]="f.key" [type]="f.typ ?? 'text'" [(ngModel)]="d[f.key]" (ngModelChange)="geaendert()" autocomplete="off"
                [attr.aria-invalid]="!!fehler()[f.fehler]" [attr.aria-describedby]="f.key + '-h'" />
              <span [class]="fehler()[f.fehler] ? 'feldfehler' : 'hilfe'" [id]="f.key + '-h'">{{ fehler()[f.fehler] ?? f.hilfe ?? '' }}</span></div>
          }
          <div class="feld"><label for="kategorie">Kategorie</label>
            <select id="kategorie" name="kategorie" [(ngModel)]="d['kategorie']" (ngModelChange)="geaendert()"><option [ngValue]="undefined">–</option>
              @for (k of eintraege(kat()?.kategorien); track k[0]) { <option [value]="k[0]">{{ k[1] }}</option> }</select>
            @if (fehler()['kategorie']) { <span class="feldfehler">{{ fehler()['kategorie'] }}</span> }</div>
          @if (istLeitung()) {
            <div class="feld"><label for="betreuerId">Betreuung</label>
              <select id="betreuerId" name="betreuerId" [(ngModel)]="d['betreuerId']" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['betreuerId']"><option [ngValue]="undefined">niemand</option>
                @for (b of kat()?.betreuung ?? []; track b.id) { <option [value]="b.id">{{ b.name }}</option> }</select>
              @if (fehler()['betreuerId']) { <span class="feldfehler">{{ fehler()['betreuerId'] }}</span> }</div>
          }
        </div>
      </fieldset>
      <fieldset class="vs-box">
        <legend>Anschrift</legend>
        <div class="zeilen">
          @for (f of anschrift; track f.key) {
            <div class="feld"><label [for]="f.key" [class.pflicht]="f.key === 'plz'">{{ f.label }}</label>
              <input [id]="f.key" [name]="f.key" [(ngModel)]="a[f.key]" (ngModelChange)="geaendert()" autocomplete="off" [attr.aria-invalid]="!!fehler()[f.fehler]" [attr.aria-describedby]="f.key + '-h'" />
              <span [class]="fehler()[f.fehler] ? 'feldfehler' : 'hilfe'" [id]="f.key + '-h'">{{ fehler()[f.fehler] ?? f.hilfe ?? '' }}</span></div>
          }
        </div>
      </fieldset>
      <fieldset class="vs-box">
        <legend>Ansprechpartner</legend>
        @if (fehler()['ansprechpartner']) { <p class="feldfehler">{{ fehler()['ansprechpartner'] }}</p> }
        @for (ap of ansprechpartner; track $index; let i = $index) {
          <div class="zeilen ap">
            <div class="feld"><label [for]="'ap-name-' + i">Name</label><input [id]="'ap-name-' + i" [name]="'ap-name-' + i" [(ngModel)]="ap.name" (ngModelChange)="geaendert()" />
              @if (fehler()['ansprechpartner.' + i + '.name']) { <span class="feldfehler">{{ fehler()['ansprechpartner.' + i + '.name'] }}</span> }</div>
            <div class="feld"><label [for]="'ap-fkt-' + i">Funktion</label><input [id]="'ap-fkt-' + i" [name]="'ap-fkt-' + i" [(ngModel)]="ap.funktion" (ngModelChange)="geaendert()" /></div>
            <div class="feld"><label [for]="'ap-mail-' + i">E-Mail</label><input [id]="'ap-mail-' + i" [name]="'ap-mail-' + i" type="email" [(ngModel)]="ap.email" (ngModelChange)="geaendert()" />
              @if (fehler()['ansprechpartner.' + i + '.email']) { <span class="feldfehler">{{ fehler()['ansprechpartner.' + i + '.email'] }}</span> }</div>
            <div class="feld"><label [for]="'ap-tel-' + i">Telefon</label><input [id]="'ap-tel-' + i" [name]="'ap-tel-' + i" type="tel" [(ngModel)]="ap.telefon" (ngModelChange)="geaendert()" /></div>
            <div class="feld"><button type="button" class="btn link klein" (click)="ansprechpartner.splice(i, 1); geaendert()">Entfernen</button></div>
          </div>
        }
        <button type="button" class="btn klein" (click)="ansprechpartner.push({ name: '' }); geaendert()"><vp-symbol name="plus" [groesse]="15" /> Ansprechpartner hinzufügen</button>
      </fieldset>
      @if (typ()?.verguetung) {
        <fieldset class="vs-box">
          <legend>Bank- und Rechnungsdaten</legend>
          <p class="hilfe">Nur für vergütungsberechtigte Partnertypen; die Vergütung selbst folgt der Vergütungsvereinbarung im Vertrag.</p>
          <div class="zeilen">
            <div class="feld"><label for="kontoinhaber">Kontoinhaber</label><input id="kontoinhaber" name="kontoinhaber" [(ngModel)]="d['kontoinhaber']" (ngModelChange)="geaendert()" /></div>
            <div class="feld"><label for="iban">IBAN</label><input id="iban" name="iban" [(ngModel)]="d['iban']" (ngModelChange)="geaendert()" autocomplete="off" [attr.aria-invalid]="!!fehler()['iban']" aria-describedby="iban-h" />
              <span [class]="fehler()['iban'] ? 'feldfehler' : 'hilfe'" id="iban-h">{{ fehler()['iban'] ?? (ibanMaskiert() ? 'Gespeichert: ' + ibanMaskiert() + ' – leer lassen, um sie zu behalten.' : '') }}</span></div>
            <div class="feld"><label for="rEmpf">Rechnungs- bzw. Gutschriftempfänger</label><input id="rEmpf" name="rEmpf" [(ngModel)]="d['rechnungEmpfaenger']" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['rechnungEmpfaenger']" />
              @if (fehler()['rechnungEmpfaenger']) { <span class="feldfehler">{{ fehler()['rechnungEmpfaenger'] }}</span> }</div>
            <div class="feld"><label for="ustId">USt-IdNr.</label><input id="ustId" name="ustId" [(ngModel)]="d['ustId']" (ngModelChange)="geaendert()" [attr.aria-invalid]="!!fehler()['ustId']" />
              @if (fehler()['ustId']) { <span class="feldfehler">{{ fehler()['ustId'] }}</span> }</div>
          </div>
        </fieldset>
      } @else if (fehler()['iban']) { <p class="feldfehler">{{ fehler()['iban'] }}</p> }
      <fieldset class="vs-box">
        <legend>Bemerkung</legend>
        <div class="feld"><label for="bemerkung" class="sr-only">Bemerkung</label><textarea id="bemerkung" name="bemerkung" rows="2" [(ngModel)]="d['bemerkung']" (ngModelChange)="geaendert()"></textarea>
          <span class="hilfe">Keine Gesundheitsdaten oder Angaben zu Versicherten.</span></div>
      </fieldset>
      <div><button type="submit" class="btn primaer" [disabled]="sendet()">{{ id() ? 'Änderungen speichern' : 'Partner anlegen' }}</button></div>
    </form>
  `,
  styles: [VS_STIL, `
    .raster { display: grid; gap: .75rem; max-width: 980px; }
    fieldset.vs-box { margin: 0; }
    legend { font-weight: 700; padding: 0 .3rem; }
    .zeilen { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: .6rem .9rem; }
    .zeilen.ap { margin-bottom: .5rem; align-items: end; }
    .feld input, .feld select, .feld textarea { padding: .35rem .5rem; width: 100%; }
    .feldfehler { color: var(--vp-fehler); font-size: .82rem; }
  `],
})
export class PartnerFormularComponent implements OnInit, HatUngespeicherteAenderungen {
  private api = inject(PartnerApi);
  private router = inject(Router);
  private sitzung = inject(SitzungService);
  readonly id = input<string>();
  readonly kat = signal<Partnerkataloge | null>(null);
  readonly fehler = signal<Record<string, string>>({});
  readonly meldung = signal<string | null>(null);
  readonly sendet = signal(false);
  readonly typFest = signal(false);
  readonly ibanMaskiert = signal('');
  readonly typWahl = signal<string | undefined>(undefined);
  readonly istLeitung = computed(() => this.sitzung.benutzer()?.rolle === 'VERTRIEBSLEITUNG');
  readonly typen = computed(() => (this.kat()?.typen ?? []).filter(t => t.aktiv || t.schluessel === this.d['typ']));
  readonly stamm = STAMM;
  readonly anschrift = ANSCHRIFT;
  d: Record<string, string | undefined> = {};
  a: Record<string, string | undefined> = {};
  ansprechpartner: Ansprechpartner[] = [];
  private dirty = false;

  typ() { return this.kat()?.typen.find(t => t.schluessel === (this.typWahl() ?? this.d['typ'])); }

  async ngOnInit() {
    try {
      this.kat.set(await this.api.kataloge());
      const id = this.id();
      if (id) {
        const p = await this.api.partner(id);
        for (const k of ['typ', 'name', 'rechtsform', 'email', 'telefon', 'website', 'kategorie', 'betreuerId', 'bemerkung'] as const) this.d[k] = p[k] ?? undefined;
        this.a = { ...(p.anschrift ?? {}) };
        this.ansprechpartner = (p.ansprechpartner ?? []).map(x => ({ ...x }));
        this.d['kontoinhaber'] = p.bank?.kontoinhaber;
        this.ibanMaskiert.set(p.bank?.ibanMaskiert ?? '');
        this.d['rechnungEmpfaenger'] = p.rechnung?.empfaenger;
        this.d['ustId'] = p.rechnung?.ustId;
        this.typFest.set(!['INTERESSENT', 'REGISTRIERUNG_BEGONNEN'].includes(p.status));
        this.typWahl.set(p.typ);
      }
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    }
  }

  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }
  geaendert() { this.dirty = true; this.typWahl.set(this.d['typ']); }
  ungespeichert() { return this.dirty; }

  async speichern() {
    this.sendet.set(true);
    this.meldung.set(null);
    this.fehler.set({});
    const leer = (v?: string) => (v ?? '').trim() || null;
    const daten: Record<string, unknown> = {};
    for (const k of ['typ', 'name', 'rechtsform', 'email', 'telefon', 'website', 'kategorie', 'bemerkung']) daten[k] = leer(this.d[k]);
    if (this.istLeitung()) daten['betreuerId'] = leer(this.d['betreuerId']);
    daten['anschrift'] = { strasse: this.a['strasse'] ?? '', hausnummer: this.a['hausnummer'] ?? '', plz: this.a['plz'] ?? '', ort: this.a['ort'] ?? '' };
    daten['ansprechpartner'] = this.ansprechpartner.filter(x => x.name || x.email || x.telefon);
    if (this.typ()?.verguetung) {
      if (leer(this.d['kontoinhaber']) || leer(this.d['iban'])) daten['bank'] = { kontoinhaber: this.d['kontoinhaber'] ?? '', iban: this.d['iban'] ?? '' };
      daten['rechnung'] = { empfaenger: this.d['rechnungEmpfaenger'] ?? '', ustId: this.d['ustId'] ?? '' };
    }
    try {
      const id = this.id();
      const p = id ? await this.api.aendern(id, daten) : await this.api.anlegen(daten);
      this.dirty = false;
      this.router.navigate(['/vertrieb/partner', p.id], { state: { meldung: id ? 'Änderungen gespeichert.' : `Partner ${p.id} angelegt.` } });
    } catch (e) {
      const f = fehlerAus(e);
      this.fehler.set(f.felder);
      this.meldung.set(f.text);
      setTimeout(() => document.getElementById('formular-meldung')?.focus());
    } finally {
      this.sendet.set(false);
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HatUngespeicherteAenderungen } from '../../core/services/guards';
import { UiService } from '../../core/services/ui.service';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { gruende, MARKETING_STIL, MarketingApi, Marketingkataloge, Vorlage, Vorschau, Zielgruppe } from './marketing-api.service';

interface Formular {
  name: string; ziel: string; vorlageId: string; zweck: string; kanal: string; betreff: string; text: string; linkZiel: string; linkText: string; frage: string;
  zielaktion: string; geplantAm: string;
  personenkreis: 'VERSICHERTE' | 'INTERESSENTEN'; alterVon: number | null; alterBis: number | null; neuMitgliedMonate: number | null; mitKindern: boolean;
  beschaeftigung: string[]; bundeslaender: string[]; bonus: string;
}

/**
 * Kampagne anlegen bzw. bearbeiten (Entwurf oder zurückgegeben): Inhalt (auch aus einer Vorlage), Zielgruppe aus zulässigen
 * Stammdaten mit Vorschau der erreichbaren Personen (nur Anzahlen) und Zielaktion für die Erfolgsmessung.
 */
@Component({
  selector: 'vs-kampagne-formular',
  imports: [FormsModule, RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>{{ id() ? 'Kampagne ' + id() + ' bearbeiten' : 'Neue Kampagne' }}</h1>
      <div class="rechts"><a class="btn klein" [routerLink]="id() ? ['/vertrieb/marketing/kampagnen', id()] : '/vertrieb/marketing'">Abbrechen</a></div>
    </div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (k(); as k) {
      <div class="anordnung">
        <form class="vs-box formular-dicht" (submit)="$event.preventDefault(); speichern()" aria-label="Kampagne" novalidate id="kampagnenformular">
          <h2>Kampagne</h2>
          <div class="zwei">
            <div class="feld"><label for="kf-name">Name *</label>
              <input id="kf-name" name="name" [(ngModel)]="d.name" (ngModelChange)="geaendert = true" maxlength="120" [attr.aria-invalid]="ff()['name'] ? true : null" />
              @if (ff()['name']) { <span class="feldfehler">{{ ff()['name'] }}</span> }</div>
            <div class="feld"><label for="kf-geplant">Versandtag (leer = nach Freigabe von Hand)</label>
              <input id="kf-geplant" type="date" name="geplantAm" [(ngModel)]="d.geplantAm" (ngModelChange)="geaendert = true" [attr.aria-invalid]="ff()['geplantAm'] ? true : null" />
              @if (ff()['geplantAm']) { <span class="feldfehler">{{ ff()['geplantAm'] }}</span> }</div>
          </div>
          <div class="feld"><label for="kf-ziel">Ziel der Kampagne</label>
            <input id="kf-ziel" name="ziel" [(ngModel)]="d.ziel" (ngModelChange)="geaendert = true" maxlength="500" /></div>

          <fieldset><legend>Zielgruppe</legend>
            <div class="vorgaben" role="group" aria-label="Vorgegebene Zielgruppen">
              @for (z of k.zielgruppen; track z.code) { <button type="button" class="btn klein" (click)="vorgabe(z.kriterien)">{{ z.name }}</button> }
            </div>
            <div class="radios" role="radiogroup" aria-label="Personenkreis">
              @for (p of eintraege(k.personenkreise); track p[0]) {
                <label><input type="radio" name="personenkreis" [value]="p[0]" [(ngModel)]="d.personenkreis" (ngModelChange)="kreisGewechselt()" /> {{ p[1] }}</label>
              }
            </div>
            <div class="zwei">
              <div class="feld"><label for="kf-alter-von">Alter von</label><input id="kf-alter-von" type="number" min="0" max="120" name="alterVon" [(ngModel)]="d.alterVon" (ngModelChange)="zgGeaendert()" /></div>
              <div class="feld"><label for="kf-alter-bis">Alter bis</label><input id="kf-alter-bis" type="number" min="0" max="120" name="alterBis" [(ngModel)]="d.alterBis" (ngModelChange)="zgGeaendert()" /></div>
            </div>
            @if (d.personenkreis === 'VERSICHERTE') {
              <div class="zwei">
                <div class="feld"><label for="kf-neu">Mitglied seit höchstens (Monate)</label><input id="kf-neu" type="number" min="1" max="60" name="neu" [(ngModel)]="d.neuMitgliedMonate" (ngModelChange)="zgGeaendert()" /></div>
                <div class="feld"><label for="kf-bonus">Bonusprogramm</label><select id="kf-bonus" name="bonus" [(ngModel)]="d.bonus" (ngModelChange)="zgGeaendert()">
                  <option value="">egal</option>@for (b of eintraege(k.bonus); track b[0]) { <option [value]="b[0]">{{ b[1] }}</option> }</select></div>
              </div>
              <label class="haken"><input type="checkbox" name="kinder" [(ngModel)]="d.mitKindern" (ngModelChange)="zgGeaendert()" /> nur Familien mit Kindern</label>
              <fieldset class="innen"><legend>Beschäftigung</legend>
                <div class="auswahl">@for (b of eintraege(k.beschaeftigung); track b[0]) {
                  <label><input type="checkbox" [name]="'b-' + b[0]" [ngModel]="d.beschaeftigung.includes(b[0])" (ngModelChange)="umschalten(d.beschaeftigung, b[0])" /> {{ b[1] }}</label> }</div>
              </fieldset>
            }
            <details class="innen" [open]="d.bundeslaender.length > 0"><summary>Bundesländer@if (d.bundeslaender.length) { ({{ d.bundeslaender.length }}) }</summary>
              <div class="auswahl">@for (b of eintraege(k.bundeslaender); track b[0]) {
                <label><input type="checkbox" [name]="'l-' + b[0]" [ngModel]="d.bundeslaender.includes(b[0])" (ngModelChange)="umschalten(d.bundeslaender, b[0])" /> {{ b[1] }}</label> }</div>
            </details>
            <p class="klein leise">Nur Stammdaten. Gesundheits- und Leistungsdaten sind als Kriterium gesperrt.</p>
            @if (ff()['zielgruppe']) { <span class="feldfehler" role="alert">{{ ff()['zielgruppe'] }}</span> }
          </fieldset>

          <fieldset><legend>Inhalt</legend>
            <div class="zwei">
              <div class="feld"><label for="kf-vorlage">Aus Vorlage übernehmen</label>
                <select id="kf-vorlage" name="vorlage" [(ngModel)]="d.vorlageId" (ngModelChange)="vorlageUebernehmen()">
                  <option value="">keine</option>@for (v of vorlagen(); track v.id) { <option [value]="v.id">{{ v.name }}</option> }</select></div>
              <div class="feld"><label for="kf-zweck">Zweck *</label>
                <select id="kf-zweck" name="zweck" [(ngModel)]="d.zweck" (ngModelChange)="zweckGewechselt()" [attr.aria-invalid]="ff()['zweck'] ? true : null" aria-describedby="kf-zweck-h">
                  @for (z of eintraege(k.zwecke); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }</select>
                <span id="kf-zweck-h" class="klein leise">{{ zweckHinweis() }}</span>
                @if (ff()['zweck']) { <span class="feldfehler">{{ ff()['zweck'] }}</span> }</div>
              <div class="feld"><label for="kf-kanal">Kanal *</label>
                <select id="kf-kanal" name="kanal" [(ngModel)]="d.kanal" (ngModelChange)="zgGeaendert()" [attr.aria-invalid]="ff()['kanal'] ? true : null">
                  @for (z of eintraege(k.kanaele); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }</select>
                @if (ff()['kanal']) { <span class="feldfehler">{{ ff()['kanal'] }}</span> }</div>
              <div class="feld"><label for="kf-zielaktion">Zielaktion (Erfolgsmessung)</label>
                <select id="kf-zielaktion" name="zielaktion" [(ngModel)]="d.zielaktion" (ngModelChange)="geaendert = true" [attr.aria-invalid]="ff()['zielaktion'] ? true : null">
                  @for (z of zielaktionen(); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }</select>
                @if (ff()['zielaktion']) { <span class="feldfehler">{{ ff()['zielaktion'] }}</span> }</div>
            </div>
            <div class="feld"><label for="kf-betreff">{{ d.kanal === 'PUSH' ? 'Titel der Mitteilung' : 'Betreff' }} *</label>
              <input id="kf-betreff" name="betreff" [(ngModel)]="d.betreff" (ngModelChange)="geaendert = true" maxlength="150" [attr.aria-invalid]="ff()['betreff'] ? true : null" />
              @if (ff()['betreff']) { <span class="feldfehler">{{ ff()['betreff'] }}</span> }</div>
            <div class="feld"><label for="kf-text">Text *</label>
              <textarea id="kf-text" name="text" rows="7" [(ngModel)]="d.text" (ngModelChange)="geaendert = true" [maxlength]="d.kanal === 'PUSH' ? 240 : 5000"
                aria-describedby="kf-text-h" [attr.aria-invalid]="ff()['text'] ? true : null"></textarea>
              <span id="kf-text-h" class="klein leise">Platzhalter: {{ platzhalter() }} · {{ d.text.length }}/{{ d.kanal === 'PUSH' ? 240 : 5000 }} Zeichen.
                Hinweis zur Abmeldung wird automatisch angefügt.</span>
              @if (ff()['text']) { <span class="feldfehler">{{ ff()['text'] }}</span> }</div>
            @if (d.zweck === 'BEFRAGUNG') {
              <div class="feld"><label for="kf-frage">Frage der Befragung *</label>
                <input id="kf-frage" name="frage" [(ngModel)]="d.frage" (ngModelChange)="geaendert = true" maxlength="200" [attr.aria-invalid]="ff()['frage'] ? true : null" />
                @if (ff()['frage']) { <span class="feldfehler">{{ ff()['frage'] }}</span> }</div>
            } @else {
              <div class="zwei">
                <div class="feld"><label for="kf-link">Linkziel</label><select id="kf-link" name="linkZiel" [(ngModel)]="d.linkZiel" (ngModelChange)="geaendert = true">
                  <option value="">ohne Link</option>@for (z of eintraege(k.linkziele); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }</select></div>
                @if (d.linkZiel) { <div class="feld"><label for="kf-linktext">Linktext</label><input id="kf-linktext" name="linkText" [(ngModel)]="d.linkText" (ngModelChange)="geaendert = true" maxlength="60" /></div> }
              </div>
            }
          </fieldset>
          <div class="aktionen"><button type="submit" class="btn primaer" [disabled]="arbeitet()">Als Entwurf speichern</button></div>
        </form>

        <aside class="vs-box vorschau" aria-labelledby="kf-vorschau-t">
          <h2 id="kf-vorschau-t">Erreichbar</h2>
          <div id="kf-vorschau" role="status" aria-live="polite">
            @if (vorschau(); as v) {
              <p class="gross"><strong>{{ v.erreichbar }}</strong> von {{ v.treffer }} Personen</p>
              <ul class="gruende klein">@for (g of gruende(v.ausgeschlossen, k); track g[0]) { <li>{{ g[1] }} × {{ g[0] }}</li> }</ul>
              <p class="klein leise">Stand jetzt; Einwilligungen und Widersprüche werden beim Versand erneut geprüft.</p>
            } @else if (vorschauFehler()) { <p class="feldfehler">{{ vorschauFehler() }}</p> }
            @else { <p class="leise">Wird berechnet …</p> }
          </div>
          <button type="button" class="btn klein" (click)="vorschauLaden()"><vp-symbol name="refresh-cw" [groesse]="14" /> Aktualisieren</button>
        </aside>
      </div>
    } @else if (!fehler()) { <p class="leise" role="status">Wird geladen …</p> }
  `,
  styles: [VS_STIL, SERVICECENTER_STIL, MARKETING_STIL, `
    .anordnung { display: grid; grid-template-columns: minmax(0, 1fr) 17rem; gap: .75rem; align-items: start; }
    @media (max-width: 900px) { .anordnung { grid-template-columns: 1fr; } }
    .vorschau { position: sticky; top: .75rem; }
    .gruende { margin: .25rem 0; padding-left: 1.1rem; }
    .zwei { display: grid; grid-template-columns: 1fr 1fr; gap: 0 1rem; }
    @media (max-width: 700px) { .zwei { grid-template-columns: 1fr; } }
    .feld { margin-bottom: .55rem; }
    .vorschau .gross { font-size: 1.1rem; margin: .25rem 0; }
    fieldset { border: 1px solid var(--vp-rand); border-radius: 8px; padding: .5rem .75rem; margin: 0 0 .75rem; }
    fieldset legend { font-weight: 600; padding: 0 .3rem; }
    fieldset.innen, details.innen { margin: .25rem 0 .5rem; }
    details.innen summary { cursor: pointer; font-weight: 600; }
    .vorgaben { display: flex; flex-wrap: wrap; gap: .3rem; margin-bottom: .5rem; }
    .radios { display: flex; gap: 1rem; margin-bottom: .5rem; }
    .auswahl { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: .15rem .75rem; }
    .auswahl label, .radios label, .haken { display: flex; gap: .35rem; align-items: center; font-weight: normal; }
  `],
})
export class KampagneFormularComponent implements OnInit, HatUngespeicherteAenderungen {
  private api = inject(MarketingApi);
  private router = inject(Router);
  private ui = inject(UiService);

  /** Kampagnennummer beim Bearbeiten (Route marketing/kampagnen/:id/bearbeiten) */
  readonly id = input<string>();
  readonly k = signal<Marketingkataloge | null>(null);
  readonly vorlagen = signal<Vorlage[]>([]);
  readonly vorschau = signal<Vorschau | null>(null);
  readonly vorschauFehler = signal<string | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly ff = signal<Record<string, string>>({});
  readonly arbeitet = signal(false);
  /** für computed: Zweck und Personenkreis */
  private readonly stand = signal(0);
  readonly gruende = gruende;
  geaendert = false;
  private timer?: ReturnType<typeof setTimeout>;

  d: Formular = {
    name: '', ziel: '', vorlageId: '', zweck: 'INFORMATION', kanal: 'EMAIL', betreff: '', text: '{anrede},\n\n\n\nIhre VitaPlus', linkZiel: '', linkText: '', frage: '',
    zielaktion: 'KEINE', geplantAm: '', personenkreis: 'VERSICHERTE', alterVon: null, alterBis: null, neuMitgliedMonate: null, mitKindern: false,
    beschaeftigung: [], bundeslaender: [], bonus: '',
  };

  readonly platzhalter = computed(() => (this.k()?.platzhalter ?? []).map(p => '{' + p + '}').join(', '));
  readonly zielaktionen = computed(() => {
    this.stand();
    const k = this.k();
    if (!k) return [];
    const erlaubt = this.d.zweck === 'BEFRAGUNG' ? ['ANTWORT'] : this.d.personenkreis === 'INTERESSENTEN' ? ['KEINE', 'MITGLIEDSCHAFT'] : ['KEINE', 'BONUS_ANMELDUNG', 'KURSBUCHUNG'];
    return Object.entries(k.zielaktionen).filter(([c]) => erlaubt.includes(c));
  });
  readonly zweckHinweis = computed(() => {
    this.stand();
    return { WERBUNG: 'Nur an Personen mit Einwilligung für den gewählten Kanal.', INFORMATION: 'An alle Versicherten ohne Widerspruch – ohne Werbung für Zusatzangebote.',
      BEFRAGUNG: 'Nur an Personen mit Einwilligung in Kundenbefragungen; Antworten ohne Bezug zur Person.' }[this.d.zweck] ?? '';
  });

  async ngOnInit() {
    try {
      const [k, v] = await Promise.all([this.api.kataloge(), this.api.vorlagen()]);
      this.vorlagen.set(v.filter(x => x.aktiv));
      const id = this.id();
      if (id) {
        const x = await this.api.kampagne(id);
        const z = x.zielgruppe;
        this.d = {
          name: x.name, ziel: x.ziel ?? '', vorlageId: x.vorlageId ?? '', zweck: x.zweck, kanal: x.kanal, betreff: x.betreff, text: x.text, linkZiel: x.linkZiel ?? '',
          linkText: x.linkText ?? '', frage: x.frage ?? '', zielaktion: x.zielaktion, geplantAm: x.geplantAm ?? '', personenkreis: z.personenkreis,
          alterVon: z.alterVon ?? null, alterBis: z.alterBis ?? null, neuMitgliedMonate: z.neuMitgliedMonate ?? null, mitKindern: !!z.mitKindern,
          beschaeftigung: [...(z.beschaeftigung ?? [])], bundeslaender: [...(z.bundeslaender ?? [])], bonus: z.bonus ?? '',
        };
      }
      this.k.set(k);
      this.stand.update(n => n + 1);
      this.vorschauLaden();
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  ungespeichert() { return this.geaendert; }

  eintraege<T>(m: Record<string, T> | undefined | null): [string, T][] {
    return m ? Object.entries(m) : [];
  }

  zielgruppe(): Zielgruppe {
    const d = this.d;
    const z: Zielgruppe = { personenkreis: d.personenkreis };
    if (d.alterVon != null && String(d.alterVon) !== '') z.alterVon = Number(d.alterVon);
    if (d.alterBis != null && String(d.alterBis) !== '') z.alterBis = Number(d.alterBis);
    if (d.personenkreis === 'VERSICHERTE') {
      if (d.neuMitgliedMonate != null && String(d.neuMitgliedMonate) !== '') z.neuMitgliedMonate = Number(d.neuMitgliedMonate);
      if (d.mitKindern) z.mitKindern = true;
      if (d.beschaeftigung.length) z.beschaeftigung = d.beschaeftigung;
      if (d.bonus) z.bonus = d.bonus as Zielgruppe['bonus'];
    }
    if (d.bundeslaender.length) z.bundeslaender = d.bundeslaender;
    return z;
  }

  vorgabe(z: Zielgruppe) {
    Object.assign(this.d, { personenkreis: z.personenkreis, alterVon: z.alterVon ?? null, alterBis: z.alterBis ?? null, neuMitgliedMonate: z.neuMitgliedMonate ?? null,
      mitKindern: !!z.mitKindern, beschaeftigung: [...(z.beschaeftigung ?? [])], bonus: z.bonus ?? '', bundeslaender: [] });
    this.kreisGewechselt();
  }

  kreisGewechselt() {
    if (this.d.personenkreis === 'INTERESSENTEN') {
      this.d.zweck = 'WERBUNG';
      this.d.kanal = 'EMAIL';
    }
    this.zweckGewechselt();
  }

  zweckGewechselt() {
    this.stand.update(n => n + 1);
    const erlaubt = this.zielaktionen().map(z => z[0]);
    if (!erlaubt.includes(this.d.zielaktion)) this.d.zielaktion = erlaubt[0] ?? 'KEINE';
    this.zgGeaendert();
  }

  umschalten(liste: string[], wert: string) {
    const i = liste.indexOf(wert);
    if (i >= 0) liste.splice(i, 1); else liste.push(wert);
    this.zgGeaendert();
  }

  zgGeaendert() {
    this.geaendert = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.vorschauLaden(), 350);
  }

  vorlageUebernehmen() {
    const v = this.vorlagen().find(x => x.id === this.d.vorlageId);
    if (!v) return;
    Object.assign(this.d, { zweck: v.zweck, kanal: v.kanal, betreff: v.betreff, text: v.text, linkZiel: v.linkZiel ?? '', linkText: v.linkText ?? '', frage: v.frage ?? '' });
    if (!this.d.name) this.d.name = v.name;
    this.zweckGewechselt();
  }

  async vorschauLaden() {
    this.vorschauFehler.set(null);
    try {
      this.vorschau.set(await this.api.vorschau(this.d.zweck, this.d.kanal, this.zielgruppe()));
    } catch (e) {
      this.vorschau.set(null);
      this.vorschauFehler.set(fehlerAus(e).text);
    }
  }

  async speichern() {
    this.arbeitet.set(true);
    this.ff.set({});
    this.fehler.set(null);
    const d = this.d;
    const body = { name: d.name, ziel: d.ziel, vorlageId: d.vorlageId, zweck: d.zweck, kanal: d.kanal, betreff: d.betreff, text: d.text,
      linkZiel: d.zweck === 'BEFRAGUNG' ? '' : d.linkZiel, linkText: d.linkText, frage: d.zweck === 'BEFRAGUNG' ? d.frage : '',
      zielaktion: d.zielaktion, geplantAm: d.geplantAm, zielgruppe: this.zielgruppe() };
    try {
      const id = this.id();
      const k = id ? await this.api.aendern(id, body) : await this.api.anlegen(body);
      this.geaendert = false;
      this.ui.erfolg(id ? 'Kampagne gespeichert.' : 'Kampagne als Entwurf angelegt.');
      this.router.navigate(['/vertrieb/marketing/kampagnen', k.id]);
    } catch (e) {
      const f = fehlerAus(e);
      this.ff.set(f.felder);
      this.fehler.set(f.text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

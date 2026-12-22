import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus } from '../vertrieb-bausteine';
import { KI_STIL } from '../assistenz/ki-stil';
import {
  Antwortvorschlag, dauer, Kontaktdetail, Kontaktkataloge, KundenApi, Kundenservicekraft, Loesung, LOESUNG_TEXT, loesungFuer, NeuerKontakt, NeuerRueckruf, NeuerTermin, Versichertenuebersicht,
} from './kunden-api.service';

const DICHT = `
  .formular-dicht .feld { margin-bottom: .45rem; }
  .formular-dicht input, .formular-dicht select, .formular-dicht textarea { padding: .3rem .45rem; font-size: .875rem; }
  .formular-dicht fieldset { border: 0; padding: 0; margin: 0 0 .45rem; }
  .formular-dicht legend { font-size: .8rem; font-weight: 600; color: var(--vp-text-leise); }
  .zwei { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
  .knoepfe { display: flex; flex-wrap: wrap; gap: .5rem; }
  .inline { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
  .inline select, .inline input { padding: .25rem .4rem; font-size: .85rem; width: auto; max-width: 100%; }
  .inline label { margin: 0; font-size: .85rem; }
`;

/** Laufendes Gespräch zur angezeigten Person: Notiz, Vorgang verknüpfen, Gespräch beenden – ohne die Übersicht zu verlassen. */
@Component({
  selector: 'vs-kunden-gespraech',
  imports: [FormsModule, RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (g(); as g) {
      @if (g.status === 'IM_GESPRAECH' && g.rechte.gespraech) {
        <section class="leiste" aria-labelledby="gl-titel">
          <h2 id="gl-titel"><vp-symbol name="headset" [groesse]="16" /> Laufendes Gespräch {{ g.anruf?.rufnummer }}</h2>
          <span class="klein">{{ g.anruf?.warteschlangeText }} · läuft seit {{ dauer(g.anruf?.laeuftSek) }}
            @if (g.zuordnung?.art === 'IDENTIFIZIERT') { · identifiziert ({{ g.anruf?.identifiziert?.merkmale }}) } · keine Aufzeichnung</span>
          <form (submit)="$event.preventDefault(); beenden()" class="formular-dicht" aria-label="Gespräch dokumentieren und beenden">
            <div class="feld"><label for="gl-notiz">Gesprächsnotiz</label><textarea id="gl-notiz" name="notiz" rows="2" maxlength="2000" [(ngModel)]="notiz"></textarea></div>
            <div class="inline">
              <label for="gl-vorgang">Vorgang</label>
              <select id="gl-vorgang" name="vorgang" [(ngModel)]="vorgangId" (ngModelChange)="vorgangSetzen($event)">
                <option value="">– kein Vorgang –</option>
                @for (v of g.vorgaenge ?? []; track v.id) { <option [value]="v.id">{{ v.nummer }} · {{ v.typText }}</option> }</select>
              <label for="gl-erg">Ergebnis</label>
              <select id="gl-erg" name="ergebnis" [(ngModel)]="ergebnis" (ngModelChange)="loesung = loesungFuer($event, loesung)"><option value="ERLEDIGT">Erledigt</option><option value="IN_BEARBEITUNG">Weiter in Bearbeitung</option></select>
              <label for="gl-loesung">Lösung</label>
              <select id="gl-loesung" name="loesung" [(ngModel)]="loesung">
                @for (l of loesungen; track l[0]) { @if (l[0] !== 'ERSTLOESUNG' || ergebnis === 'ERLEDIGT') { <option [value]="l[0]">{{ l[1] }}</option> } }</select>
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="x" [groesse]="15" /> Gespräch beenden</button>
              <a class="klein" [routerLink]="['/vertrieb/kontakte', g.id]">Weiterleiten oder Details …</a>
            </div>
          </form>
        </section>
      }
    }
  `,
  styles: [DICHT, `
    .leiste { background: #fff6f6; border: 1px solid var(--vp-rand); border-left: 4px solid var(--vp-fehler); border-radius: var(--vp-radius); padding: .6rem .9rem; margin-bottom: .75rem; }
    .leiste h2 { font-size: 1rem; margin: 0 .5rem 0 0; display: inline-flex; align-items: center; gap: .3rem; }
    .leiste textarea { min-height: 3.2rem; height: 3.2rem; }
    .leiste .feld { margin: .4rem 0; }
  `],
})
export class KundenGespraechComponent {
  private api = inject(KundenApi);
  private router = inject(Router);
  private ui = inject(UiService);
  readonly kontaktId = input<string | null>(null);
  readonly beendet = output<void>();
  readonly g = signal<Kontaktdetail | null>(null);
  readonly arbeitet = signal(false);
  readonly dauer = dauer;
  notiz = '';
  vorgangId = '';
  ergebnis: 'ERLEDIGT' | 'IN_BEARBEITUNG' = 'ERLEDIGT';
  loesung: Loesung = 'ERSTLOESUNG';
  readonly loesungen = Object.entries(LOESUNG_TEXT) as [Loesung, string][];
  readonly loesungFuer = loesungFuer;

  constructor() {
    effect(() => {
      const id = this.kontaktId();
      this.g.set(null);
      if (id) this.api.kontakt(id).then(g => { this.g.set(g); this.vorgangId = g.vorgangId ?? ''; }).catch(() => this.g.set(null));
    });
  }

  async vorgangSetzen(v: string) {
    const g = this.g();
    if (!g?.kundenId) return;
    try {
      this.g.set(await this.api.zuordnen(g.id, g.kundenId, v || null));
      this.ui.erfolg(v ? 'Das Gespräch ist mit dem Vorgang verknüpft.' : 'Die Verknüpfung ist entfernt.');
      this.beendet.emit();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    }
  }

  async beenden() {
    const g = this.g();
    if (!g) return;
    this.arbeitet.set(true);
    try {
      await this.api.beenden(g.id, this.ergebnis, this.notiz, { loesung: this.loesung });
      this.ui.erfolg('Das Gespräch ist beendet und im Kontaktverlauf dokumentiert.');
      this.g.set(null);
      this.router.navigate([], { queryParams: { gespraech: null }, queryParamsHandling: 'merge', replaceUrl: true });
      this.beendet.emit();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

type Aktion = 'nachricht' | 'rueckruf' | 'termin' | 'kontakt';

/** Kommunikation mit der Person: Nachricht (mit Vorlagen), Rückruf, Beratungstermin, Kontakt erfassen. */
@Component({
  selector: 'vs-kunden-aktionen',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (k(); as k) {
      <div class="knoepfe aktionen" role="group" aria-label="Aktion wählen">
        @for (a of aktionen(); track a[0]) {
          <button type="button" class="btn klein" [class.primaer]="aktion() === a[0]" [attr.aria-pressed]="aktion() === a[0]" (click)="waehlen(a[0])">
            <vp-symbol [name]="a[2]" [groesse]="15" /> {{ a[1] }}</button>
        }
      </div>
      @if (kontaktId()) { <p class="leise klein">Bezug: Kontakt {{ kontaktId() }}</p> }

      @switch (aktion()) {
        @case ('nachricht') {
          @if (k.art === 'INTERESSENT') {
            <p class="hinweis klein">Interessenten schreibt der Vertrieb an – dort ist die Einwilligung in die Ansprache dokumentiert.</p>
          } @else {
            <form (submit)="$event.preventDefault(); senden()" class="formular-dicht" aria-label="Nachricht senden">
              <div class="zwei">
                <div class="feld"><label for="na-kanal">Versandweg</label>
                  <select id="na-kanal" name="kanal" [(ngModel)]="nachricht.kanal" [attr.aria-invalid]="fehler()['kanal'] ? true : null">
                    @for (v of versandwege(); track v[0]) { <option [value]="v[0]">{{ v[1] }}</option> }</select></div>
                <div class="feld"><label for="na-vorlage">Vorlage</label>
                  <select id="na-vorlage" name="vorlage" [(ngModel)]="vorlage" (ngModelChange)="vorlageGewaehlt()"><option value="">– ohne –</option>
                    @for (v of katalog()?.vorlagen ?? []; track v.code) { <option [value]="v.code">{{ v.titel }}</option> }</select></div>
              </div>
              @if (kontaktId()) {
                @if (ki(); as v) {
                  <div class="ki" id="na-ki-vorschlag" role="region" aria-label="KI-Antwortvorschlag">
                    <p class="ki-kopf"><span class="ki-marke"><vp-symbol name="sparkles" [groesse]="13" /> KI-Vorschlag</span>
                      <span class="leise klein">· Antwort im Formular – bitte prüfen, anpassen und selbst senden</span></p>
                    <p class="klein">Vorlage „{{ v.titel }}“@if (v.baustein; as b) { mit dem Antwortbaustein aus
                      <a [routerLink]="['/vertrieb/wissen', b.artikelId]">„{{ b.titel }}“</a> ({{ b.artikelId }}, Fassung {{ b.version }}) }</p>
                    <p class="klein" [class.leise]="!!v.baustein">{{ v.hinweis }}</p>
                    <div class="ki-sprache">
                      <label for="na-ki-sprache" class="klein">Antwortsprache</label>
                      <select id="na-ki-sprache" name="kiSprache" [ngModel]="v.sprache.code" (ngModelChange)="spracheWaehlen($event)" [disabled]="arbeitet()">
                        @for (s of sprachliste(v); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }
                      </select>
                      <span class="leise klein">Eingang: {{ v.erkannt.name }}{{ v.erkannt.sicher ? '' : ' (nicht sicher erkannt)' }}</span>
                    </div>
                    @if (v.dolmetscher) { <p class="klein dolmetscher" role="note"><vp-symbol name="info" [groesse]="13" /> {{ v.dolmetscher }}</p> }
                    @if (v.demoUebersetzung) { <p class="klein leise demo">{{ v.demoUebersetzung }}</p> }
                    <details class="klein">
                      <summary>Warum? Begründung und Verfahren</summary>
                      <ul>@for (b of v.begruendung; track $index) { <li>{{ b }}</li> }<li>Verfahren: {{ v.modell }}</li></ul>
                    </details>
                    <div class="knoepfe"><button type="button" class="btn klein" (click)="antwortVerwerfen()" [disabled]="arbeitet()"><vp-symbol name="x" [groesse]="14" /> Vorschlag verwerfen</button></div>
                  </div>
                } @else {
                  <p class="ki-start"><button type="button" class="btn klein" id="na-ki" (click)="antwortVorschlagen()" [disabled]="arbeitet()">
                    <vp-symbol name="sparkles" [groesse]="15" /> KI-Antwortvorschlag</button>
                    <span class="leise klein">aus freigegebenen Antwortbausteinen des Wissensmanagements</span></p>
                }
              }
              @if (k.servicevorgaenge?.offen?.length) {
                <div class="feld"><label for="na-vorgang">Bezug auf Vorgang</label>
                  <select id="na-vorgang" name="vorgang" [(ngModel)]="nachricht.vorgangId" (ngModelChange)="vorlageLaden()"><option value="">– keiner –</option>
                    @for (v of k.servicevorgaenge?.offen ?? []; track v.id) { <option [value]="v.id">{{ v.nummer }} · {{ v.artText }}</option> }</select></div>
              }
              @if (nachricht.kanal !== 'SMS') {
                <div class="feld"><label for="na-betreff">Betreff</label><input id="na-betreff" name="betreff" maxlength="150" [(ngModel)]="nachricht.betreff" [attr.aria-invalid]="fehler()['betreff'] ? true : null" />
                  @if (fehler()['betreff']) { <span class="feldfehler">{{ fehler()['betreff'] }}</span> }</div>
              }
              <div class="feld"><label for="na-text">Text</label>
                <textarea id="na-text" name="text" rows="7" [attr.dir]="ki()?.sprache?.richtung === 'rtl' ? 'auto' : null" [attr.maxlength]="nachricht.kanal === 'SMS' ? 480 : 5000" [(ngModel)]="nachricht.text" [attr.aria-invalid]="fehler()['text'] ? true : null" aria-describedby="na-text-h"></textarea>
                <span id="na-text-h" class="leise klein">Platzhalter in eckigen Klammern vor dem Versand ersetzen.</span>
                @if (fehler()['text']) { <span class="feldfehler">{{ fehler()['text'] }}</span> }</div>
              @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="send" [groesse]="15" /> Senden</button>
            </form>
          }
        }
        @case ('rueckruf') {
          <form (submit)="$event.preventDefault(); rueckrufSpeichern()" class="formular-dicht" aria-label="Rückruf vereinbaren">
            <div class="zwei">
              <div class="feld"><label for="rr-tel">Rückrufnummer</label><input id="rr-tel" name="telefon" [(ngModel)]="rueckruf.telefon" [attr.aria-invalid]="fehler()['telefon'] ? true : null" />
                @if (fehler()['telefon']) { <span class="feldfehler">{{ fehler()['telefon'] }}</span> }</div>
              <div class="feld"><label for="rr-datum">Tag</label><input id="rr-datum" name="datum" type="date" [(ngModel)]="rueckruf.datum" [attr.aria-invalid]="fehler()['datum'] ? true : null" />
                @if (fehler()['datum']) { <span class="feldfehler">{{ fehler()['datum'] }}</span> }</div>
              <div class="feld"><label for="rr-von">Von</label><input id="rr-von" name="von" type="time" min="08:00" max="18:00" step="900" [(ngModel)]="rueckruf.von" [attr.aria-invalid]="fehler()['von'] ? true : null" />
                @if (fehler()['von']) { <span class="feldfehler">{{ fehler()['von'] }}</span> }</div>
              <div class="feld"><label for="rr-bis">Bis</label><input id="rr-bis" name="bis" type="time" min="08:00" max="18:00" step="900" [(ngModel)]="rueckruf.bis" [attr.aria-invalid]="fehler()['bis'] ? true : null" />
                @if (fehler()['bis']) { <span class="feldfehler">{{ fehler()['bis'] }}</span> }</div>
              <div class="feld"><label for="rr-anliegen">Anliegen</label>
                <select id="rr-anliegen" name="anliegen" [(ngModel)]="rueckruf.anliegen">
                  @for (a of anliegen(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
              <div class="feld"><label for="rr-zust">Zuständig</label>
                <select id="rr-zust" name="zustaendig" [(ngModel)]="rueckruf.zustaendigId"><option value="">Team Kundenservice</option>
                  @for (m of zustaendige(); track m.id) { <option [value]="m.id">{{ m.name }}</option> }</select></div>
            </div>
            <div class="feld"><label for="rr-notiz">Notiz</label><input id="rr-notiz" name="notiz" maxlength="500" [(ngModel)]="rueckruf.notiz" /></div>
            <p class="leise klein">Rückrufe zwischen {{ katalog()?.rueckruf?.ab }} und {{ katalog()?.rueckruf?.bis }} Uhr an Werktagen.</p>
            @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
            <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="phone" [groesse]="15" /> Rückruf vereinbaren</button>
          </form>
        }
        @case ('termin') {
          @if (!k.stammdaten?.onlineKonto) {
            <p class="hinweis klein">Beratungstermine lassen sich hier nur für Versicherte mit Online-Konto buchen.</p>
          } @else {
            <form (submit)="$event.preventDefault(); terminBuchen()" class="formular-dicht" aria-label="Beratungstermin vereinbaren">
              <div class="zwei">
                <div class="feld"><label for="te-thema">Thema</label>
                  <select id="te-thema" name="thema" [(ngModel)]="termin.thema" [attr.aria-invalid]="fehler()['thema'] ? true : null">
                    @for (t of katalog()?.termine?.themen ?? []; track t) { <option [value]="t">{{ t }}</option> }</select></div>
                <fieldset class="feld"><legend>Art</legend>
                  <label class="auswahl"><input type="radio" name="te-kanal" value="TELEFON" [(ngModel)]="termin.kanal" (ngModelChange)="slotsLaden()" /> Telefon</label>
                  <label class="auswahl"><input type="radio" name="te-kanal" value="VIDEO" [(ngModel)]="termin.kanal" (ngModelChange)="slotsLaden()" /> Video</label>
                  <label class="auswahl"><input type="radio" name="te-kanal" value="FILIALE" [(ngModel)]="termin.kanal" (ngModelChange)="slotsLaden()" /> Geschäftsstelle</label></fieldset>
                @if (termin.kanal === 'FILIALE') {
                  <div class="feld"><label for="te-filiale">Geschäftsstelle</label>
                    <select id="te-filiale" name="filiale" [(ngModel)]="termin.filiale" (ngModelChange)="slotsLaden()">
                      @for (f of katalog()?.termine?.filialen ?? []; track f) { <option [value]="f">{{ f }}</option> }</select></div>
                }
                @if (termin.kanal === 'TELEFON') {
                  <div class="feld"><label for="te-tel">Telefon</label><input id="te-tel" name="telefon" [(ngModel)]="termin.telefon" [attr.aria-invalid]="fehler()['telefon'] ? true : null" /></div>
                }
                <div class="feld"><label for="te-tag">Tag</label>
                  <select id="te-tag" name="datum" [(ngModel)]="termin.datum" (ngModelChange)="slotsLaden()">
                    @for (t of tage(); track t) { <option [value]="t">{{ t | datum }}</option> }</select></div>
                <div class="feld"><label for="te-zeit">Uhrzeit</label>
                  <select id="te-zeit" name="uhrzeit" [(ngModel)]="termin.uhrzeit" [attr.aria-invalid]="fehler()['uhrzeit'] ? true : null">
                    @for (s of freieZeiten(); track s) { <option [value]="s">{{ s }} Uhr</option> } @empty { <option value="">keine freie Zeit</option> }</select></div>
              </div>
              <div class="feld"><label for="te-anm">Anmerkung</label><input id="te-anm" name="anmerkung" maxlength="500" [(ngModel)]="termin.anmerkung" /></div>
              @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet() || !termin.uhrzeit"><vp-symbol name="calendar-check" [groesse]="15" /> Termin buchen</button>
            </form>
          }
        }
        @case ('kontakt') {
          <form (submit)="$event.preventDefault(); kontaktErfassen()" class="formular-dicht" aria-label="Kontakt erfassen">
            <div class="zwei">
              <div class="feld"><label for="ko-kanal">Kanal</label>
                <select id="ko-kanal" name="kanal" [(ngModel)]="kontakt.kanal">
                  @for (x of kanaele(); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select></div>
              <div class="feld"><label for="ko-richtung">Richtung</label>
                <select id="ko-richtung" name="richtung" [(ngModel)]="kontakt.richtung"><option value="EIN">eingehend</option><option value="AUS">ausgehend</option></select></div>
              <div class="feld"><label for="ko-anliegen">Anliegen</label>
                <select id="ko-anliegen" name="anliegen" [(ngModel)]="kontakt.anliegen"><option value="">automatisch erkennen</option>
                  @for (a of anliegen(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
              @if (k.servicevorgaenge?.offen?.length) {
                <div class="feld"><label for="ko-vorgang">Vorgang</label>
                  <select id="ko-vorgang" name="vorgang" [(ngModel)]="kontakt.vorgangId"><option value="">– keiner –</option>
                    @for (v of k.servicevorgaenge?.offen ?? []; track v.id) { <option [value]="v.id">{{ v.nummer }} · {{ v.artText }}</option> }</select></div>
              }
            </div>
            <div class="feld"><label for="ko-betreff">Betreff</label><input id="ko-betreff" name="betreff" maxlength="150" [(ngModel)]="kontakt.betreff" [attr.aria-invalid]="fehler()['betreff'] ? true : null" />
              @if (fehler()['betreff']) { <span class="feldfehler">{{ fehler()['betreff'] }}</span> }</div>
            <div class="feld"><label for="ko-inhalt">Inhalt bzw. Gesprächsnotiz</label><textarea id="ko-inhalt" name="inhalt" rows="3" maxlength="5000" [(ngModel)]="kontakt.inhalt"></textarea></div>
            <label class="auswahl"><input type="checkbox" name="erledigt" [(ngModel)]="kontakt.erledigt" /> Erledigt</label>
            @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
            <div><button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Kontakt erfassen</button></div>
          </form>
        }
      }
    }
  `,
  styles: [DICHT, KI_STIL, `
    .ki { margin: .4rem 0; }
    .ki-sprache { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; margin: .3rem 0; }
    .ki-sprache select { width: auto; }
    .dolmetscher { background: var(--vp-info-hell); border-left: 3px solid var(--vp-info); padding: .3rem .5rem; color: var(--vp-text); }
    .demo { font-style: italic; }
    .ki-start { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; margin: .3rem 0; }
    .aktionen { margin-bottom: .5rem; }
    @media (max-width: 760px) { .zwei { grid-template-columns: 1fr; } }
  `],
})
export class KundenAktionenComponent {
  private api = inject(KundenApi);
  /** Formularwerte sind einfache Felder: nach asynchronem Laden neu zeichnen */
  private cdr = inject(ChangeDetectorRef);
  private ui = inject(UiService);
  readonly k = input.required<Versichertenuebersicht>();
  readonly kontaktId = input<string | null>(null);
  readonly geaendert = output<void>();

  readonly katalog = signal<Kontaktkataloge | null>(null);
  readonly mitarbeitende = signal<Kundenservicekraft[]>([]);
  readonly aktion = signal<Aktion | null>(null);
  readonly arbeitet = signal(false);
  readonly fehler = signal<Record<string, string>>({});
  readonly meldung = signal<string | null>(null);
  readonly tage = signal<string[]>([]);
  readonly slots = signal<{ uhrzeit: string; frei: boolean }[]>([]);

  vorlage = '';
  /** Offener KI-Antwortvorschlag im Formular (wird beim Senden als übernommen oder geändert festgehalten) */
  readonly ki = signal<Antwortvorschlag | null>(null);
  nachricht = { kanal: 'POSTFACH', betreff: '', text: '', vorgangId: '' };
  rueckruf: NeuerRueckruf = { datum: '', von: '09:00', bis: '11:00', anliegen: 'SONSTIGES' };
  termin: NeuerTermin = { thema: 'Sonstiges', kanal: 'TELEFON', datum: '', uhrzeit: '' };
  kontakt: NeuerKontakt = { kanal: 'TELEFON', richtung: 'EIN', betreff: '', inhalt: '', anliegen: '', vorgangId: '', erledigt: true };

  readonly aktionen = computed<[Aktion, string, string][]>(() => [['nachricht', 'Nachricht', 'mail'], ['rueckruf', 'Rückruf', 'phone'],
    ['termin', 'Termin', 'calendar-check'], ['kontakt', 'Kontakt erfassen', 'plus']]);
  readonly versandwege = computed(() => Object.entries(this.katalog()?.versandkanaele ?? {})
    .filter(([c]) => c !== 'POSTFACH' || this.k().stammdaten?.onlineKonto));
  readonly anliegen = computed(() => Object.entries(this.katalog()?.anliegen ?? {})
    .filter(([c]) => this.katalog()?.leistungsbezug || !this.katalog()?.anliegenMitLeistungsbezug.includes(c)));
  readonly kanaele = computed(() => Object.entries(this.katalog()?.kanaele ?? {}));
  readonly zustaendige = computed(() => this.mitarbeitende().filter(m => !this.katalog()?.anliegenMitLeistungsbezug.includes(this.rueckruf.anliegen) || m.rolle === 'KUNDENBERATER'));
  readonly freieZeiten = computed(() => this.slots().filter(s => s.frei).map(s => s.uhrzeit));

  constructor() {
    this.api.kataloge().then(k => this.katalog.set(k)).catch(() => undefined);
    this.api.mitarbeitende().then(m => this.mitarbeitende.set(m)).catch(() => undefined);
    effect(() => {
      // Mit Bezug auf einen Kontakt (z. B. „Antworten“ aus dem Kontaktcenter) direkt die Nachricht öffnen
      if (this.kontaktId() && this.aktion() === null) setTimeout(() => this.waehlen('nachricht'));
    });
  }

  private zuruecksetzen() {
    this.fehler.set({});
    this.meldung.set(null);
  }

  waehlen(a: Aktion) {
    this.zuruecksetzen();
    if (this.aktion() === a) { this.aktion.set(null); return; }
    this.aktion.set(a);
    const s = this.k().stammdaten;
    if (a === 'nachricht') {
      this.nachricht = { kanal: s?.onlineKonto ? 'POSTFACH' : 'EMAIL', betreff: '', text: '', vorgangId: '' };
      this.vorlage = this.kontaktId() ? 'EINGANGSBESTAETIGUNG' : '';
      this.ki.set(null);
      if (this.vorlage) this.vorlageLaden();
    } else if (a === 'rueckruf') {
      this.rueckruf = { telefon: s?.telefon || s?.mobil || '', datum: '', von: '09:00', bis: '11:00', anliegen: 'SONSTIGES', notiz: '', zustaendigId: '' };
    } else if (a === 'termin') {
      this.termin = { thema: 'Sonstiges', kanal: 'TELEFON', telefon: s?.telefon || s?.mobil || '', datum: '', uhrzeit: '', filiale: this.katalog()?.termine.filialen[0] };
      this.api.termintage().then(t => { this.tage.set(t); this.termin.datum = t[0] ?? ''; this.slotsLaden(); }).catch(e => this.meldung.set(fehlerAus(e).text));
    } else {
      this.kontakt = { kanal: 'TELEFON', richtung: 'EIN', betreff: '', inhalt: '', anliegen: '', vorgangId: '', erledigt: true };
    }
    const ziel = { nachricht: 'na-kanal', rueckruf: 'rr-tel', termin: 'te-thema', kontakt: 'ko-kanal' }[a];
    setTimeout(() => document.getElementById(ziel)?.focus());
  }

  private fehlerZeigen(e: unknown) {
    const f = fehlerAus(e);
    if (f.feld) this.fehler.set({ [f.feld]: f.text, ...f.felder });
    this.meldung.set(f.text);
  }

  /** KI-Antwortvorschlag zum Kontakt ins Formular übernehmen (nur Vorschlag – gesendet wird erst auf Knopfdruck). */
  sprachliste(v: Antwortvorschlag) {
    return Object.entries(v.sprachen ?? {});
  }

  /** Andere Antwortsprache: der bisherige Vorschlag gilt als nicht verwendet, ein neuer wird in der gewählten Sprache geholt. */
  async spracheWaehlen(sprache: string) {
    if (this.ki()?.sprache.code === sprache) return;
    if (this.ki()) await this.antwortVerwerfen('Andere Antwortsprache gewählt', true);
    await this.antwortVorschlagen(sprache);
    setTimeout(() => document.getElementById('na-ki-sprache')?.focus());
  }

  async antwortVorschlagen(sprache?: string) {
    const id = this.kontaktId();
    if (!id) return;
    this.zuruecksetzen();
    this.arbeitet.set(true);
    try {
      const v = await this.api.antwortvorschlag(id, sprache);
      this.ki.set(v);
      this.vorlage = v.code;
      this.nachricht = { ...this.nachricht, betreff: v.betreff, text: v.text };
      this.cdr.markForCheck();
      if (!sprache) setTimeout(() => document.getElementById('na-text')?.focus());
    } catch (e) {
      this.fehlerZeigen(e);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async antwortVerwerfen(grund?: string, leise = false) {
    const v = this.ki(), id = this.kontaktId();
    if (!v || !id) return;
    try {
      await this.api.antwortVerwerfen(id, v.kiId, grund);
      this.ki.set(null);
      if (!leise) {
        this.vorlage = 'EINGANGSBESTAETIGUNG';
        await this.vorlageLaden();
        this.ui.erfolg('Der Antwortvorschlag ist verworfen.');
      }
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    }
  }

  /** Andere Vorlage gewählt: ein offener KI-Vorschlag gilt dann als nicht verwendet. */
  async vorlageGewaehlt() {
    if (this.ki()) await this.antwortVerwerfen('Andere Vorlage gewählt', true);
    await this.vorlageLaden();
  }

  async vorlageLaden() {
    if (!this.vorlage) return;
    try {
      const v = await this.api.vorlage(this.k().kundenId, this.vorlage, { vorgangId: this.nachricht.vorgangId || undefined, kontaktId: this.kontaktId() ?? undefined });
      this.nachricht.betreff = v.betreff;
      this.nachricht.text = v.text;
      this.nachricht = { ...this.nachricht };
      this.cdr.markForCheck();
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    }
  }

  async senden() {
    this.zuruecksetzen();
    this.arbeitet.set(true);
    try {
      const r = await this.api.nachrichtSenden(this.k().kundenId, { ...this.nachricht, vorgangId: this.nachricht.vorgangId || undefined, kontaktId: this.kontaktId() ?? undefined,
        kiVorschlagId: this.ki()?.kiId });
      this.ki.set(null);
      this.ui.erfolg(`Die Nachricht ist versandt (${r.an}).`);
      this.aktion.set(null);
      this.geaendert.emit();
    } catch (e) {
      this.fehlerZeigen(e);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async rueckrufSpeichern() {
    this.zuruecksetzen();
    this.arbeitet.set(true);
    try {
      const r = await this.api.rueckrufAnlegen(this.k().kundenId, { ...this.rueckruf, zustaendigId: this.rueckruf.zustaendigId || undefined, kontaktId: this.kontaktId() ?? undefined });
      this.ui.erfolg(`Rückruf ${r.id} vereinbart.`);
      this.aktion.set(null);
      this.geaendert.emit();
    } catch (e) {
      this.fehlerZeigen(e);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async slotsLaden() {
    this.termin.uhrzeit = '';
    if (!this.termin.datum) return;
    try {
      this.slots.set(await this.api.terminslots(this.termin.datum, this.termin.kanal, this.termin.kanal === 'FILIALE' ? this.termin.filiale : undefined));
      this.termin.uhrzeit = this.freieZeiten()[0] ?? '';
      this.termin = { ...this.termin };
      this.cdr.markForCheck();
    } catch (e) {
      this.slots.set([]);
      this.meldung.set(fehlerAus(e).text);
    }
  }

  async terminBuchen() {
    this.zuruecksetzen();
    this.arbeitet.set(true);
    try {
      const t = await this.api.terminBuchen(this.k().kundenId, { ...this.termin, filiale: this.termin.kanal === 'FILIALE' ? this.termin.filiale : undefined,
        telefon: this.termin.kanal === 'TELEFON' ? this.termin.telefon : undefined, kontaktId: this.kontaktId() ?? undefined });
      this.ui.erfolg(`Termin am ${t.datum.split('-').reverse().join('.')} um ${t.uhrzeit} Uhr gebucht; die Bestätigung steht im Postfach der Person.`);
      this.aktion.set(null);
      this.geaendert.emit();
    } catch (e) {
      this.fehlerZeigen(e);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async kontaktErfassen() {
    this.zuruecksetzen();
    if (!this.kontakt.betreff.trim()) {
      this.fehler.set({ betreff: 'Bitte geben Sie einen Betreff an.' });
      document.getElementById('ko-betreff')?.focus();
      return;
    }
    this.arbeitet.set(true);
    try {
      const c = await this.api.kontaktErfassen({ ...this.kontakt, kundenId: this.k().kundenId, anliegen: this.kontakt.anliegen || undefined, vorgangId: this.kontakt.vorgangId || undefined });
      this.ui.erfolg(`Kontakt ${c.id} erfasst.`);
      this.aktion.set(null);
      this.geaendert.emit();
    } catch (e) {
      this.fehlerZeigen(e);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

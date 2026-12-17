import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import {
  Einwilligungsuebersicht, Kampagne, MARKETING_STIL, MarketingApi, Marketingkataloge, Strecke, Vorlage, zielgruppeText,
} from './marketing-api.service';

type Ansicht = 'KAMPAGNEN' | 'PLANUNG' | 'VORLAGEN' | 'STRECKEN' | 'EINWILLIGUNGEN';
const ANSICHTEN: Ansicht[] = ['KAMPAGNEN', 'PLANUNG', 'VORLAGEN', 'STRECKEN', 'EINWILLIGUNGEN'];

interface Vorlagenformular { id: string | null; name: string; zweck: string; kanal: string; betreff: string; text: string; linkZiel: string; linkText: string; frage: string; aktiv: boolean }
interface Streckenformular { id: string | null; name: string; ausloeser: string; schritte: { tag: number; vorlageId: string }[] }

/**
 * Marketing (Modul 5): Kampagnen mit Freigabe durch Compliance, Kommunikationsplanung, Vorlagen, automatisierte Strecken und die
 * Übersicht über Einwilligungen und Abmeldungen (nur Anzahlen). Compliance sieht alles lesend und gibt frei oder zurück.
 */
@Component({
  selector: 'vs-marketing',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Marketing</h1>
      @if (mk()) { <div class="rechts"><a class="btn primaer klein" routerLink="/vertrieb/marketing/kampagnen/neu"><vp-symbol name="plus" [groesse]="15" /> Neue Kampagne</a></div> }
    </div>
    <nav class="reiter" aria-label="Ansichten">
      @for (a of ansichten; track a) {
        <a routerLink="." [queryParams]="{ ansicht: a }" [attr.aria-current]="ansicht() === a ? 'page' : null">{{ titel[a] }}@if (a === 'KAMPAGNEN' && offeneFreigaben()) { <span class="zaehler" [attr.aria-label]="offeneFreigaben() + ' zur Freigabe'">{{ offeneFreigaben() }}</span> }</a>
      }
    </nav>
    <p class="hinweis-dv">Werbung nur mit Einwilligung für den Kanal, Informationen an Versicherte bis zum Widerspruch, Befragungen nur mit Einwilligung.
      Zielgruppen ausschließlich aus Stammdaten – Gesundheits- und Leistungsdaten sind gesperrt. Versand erst nach Freigabe durch Compliance.</p>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @switch (ansicht()) {
      @case ('KAMPAGNEN') {
        @if (co() && zurFreigabe().length) {
          <section class="vs-box freigabe" aria-labelledby="mk-freigabe">
            <h2 id="mk-freigabe">Zur Freigabe</h2>
            <ul class="liste-ohne" id="zur-freigabe">
              @for (k of zurFreigabe(); track k.id) { <li><a [routerLink]="['/vertrieb/marketing/kampagnen', k.id]">{{ k.id }} · {{ k.name }}</a>
                <span class="leise klein"> – eingereicht {{ k.eingereicht?.am | datum: true }} von {{ k.eingereicht?.name }}</span></li> }
              @for (s of streckenZurFreigabe(); track s.id) { <li><a routerLink="." [queryParams]="{ ansicht: 'STRECKEN' }">{{ s.id }} · Strecke „{{ s.name }}“</a></li> }
            </ul>
          </section>
        }
        <section class="vs-box" aria-labelledby="mk-kampagnen">
          <h2 id="mk-kampagnen">Kampagnen</h2>
          <div class="tabelle-rahmen" tabindex="0" role="region" aria-labelledby="mk-kampagnen">
            <table class="tabelle vs-tabelle" id="kampagnen">
              <caption class="sr-only">Kampagnen, neueste zuerst</caption>
              <thead><tr><th scope="col">Nr.</th><th scope="col">Kampagne</th><th scope="col">Zweck und Kanal</th><th scope="col">Zielgruppe</th>
                <th scope="col">Status</th><th scope="col">Versand</th><th scope="col" class="zahl">Empfänger</th></tr></thead>
              <tbody>
                @for (k of kampagnen(); track k.id) {
                  <tr [attr.data-id]="k.id">
                    <th scope="row" class="nowrap"><a [routerLink]="['/vertrieb/marketing/kampagnen', k.id]">{{ k.id }}</a></th>
                    <td>{{ k.name }}</td>
                    <td>{{ kat()?.zwecke?.[k.zweck] ?? k.zweck }}<div class="zweck">{{ kat()?.kanaele?.[k.kanal] ?? k.kanal }}</div></td>
                    <td class="klein">{{ zg(k) }}</td>
                    <td><span class="status {{ k.status }}">{{ kat()?.status?.[k.status] ?? k.status }}</span></td>
                    <td class="nowrap">@if (k.versand) { {{ k.versand.am | datum: true }} } @else if (k.geplantAm) { geplant {{ k.geplantAm | datum }} } @else { – }</td>
                    <td class="zahl">{{ k.versand?.empfaenger ?? '–' }}</td>
                  </tr>
                } @empty { <tr><td colspan="7" class="leise">Noch keine Kampagnen.</td></tr> }
              </tbody>
            </table>
          </div>
        </section>
      }
      @case ('PLANUNG') {
        <section class="vs-box" aria-labelledby="mk-planung">
          <h2 id="mk-planung">Kommunikationsplanung</h2>
          <p class="klein leise">Geplante und versandte Kampagnen nach Monaten. Kontaktgrenze: höchstens {{ kat()?.maxKontakte }} Sendungen je Person in
            {{ kat()?.kontaktTage }} Tagen – wer sie erreicht hat, wird beim Versand übersprungen. Aktive Strecken laufen zusätzlich.</p>
          @for (m of planung(); track m.monat) {
            <h3 class="monat">{{ m.titel }}</h3>
            <ul class="liste-ohne plan">
              @for (k of m.eintraege; track k.id) {
                <li><span class="nowrap">{{ k.tag | datum }}</span> · <a [routerLink]="['/vertrieb/marketing/kampagnen', k.id]">{{ k.name }}</a>
                  · {{ kat()?.kanaele?.[k.kanal] }} <span class="status {{ k.status }}">{{ kat()?.status?.[k.status] }}</span></li>
              }
            </ul>
          } @empty { <p class="leise">Keine geplanten oder versandten Kampagnen.</p> }
          @if (aktiveStrecken().length) {
            <h3 class="monat">Laufende Strecken</h3>
            <ul class="liste-ohne">@for (s of aktiveStrecken(); track s.id) { <li>{{ s.name }} – {{ kat()?.ausloeser?.[s.ausloeser] }}, {{ s.schritte.length }} Schritt(e)</li> }</ul>
          }
        </section>
      }
      @case ('VORLAGEN') {
        <section class="vs-box" aria-labelledby="mk-vorlagen">
          <h2 id="mk-vorlagen">Kommunikationsvorlagen</h2>
          <div class="tabelle-rahmen" tabindex="0" role="region" aria-labelledby="mk-vorlagen">
            <table class="tabelle vs-tabelle" id="vorlagen">
              <caption class="sr-only">Vorlagen</caption>
              <thead><tr><th scope="col">Nr.</th><th scope="col">Name</th><th scope="col">Zweck und Kanal</th><th scope="col">Betreff</th><th scope="col">Geändert</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
              <tbody>
                @for (v of vorlagen(); track v.id) {
                  <tr [attr.data-id]="v.id" [class.leise]="!v.aktiv">
                    <th scope="row">{{ v.id }}</th><td>{{ v.name }}@if (!v.aktiv) { <span class="leise klein"> (inaktiv)</span> }</td>
                    <td>{{ kat()?.zwecke?.[v.zweck] }}<div class="zweck">{{ kat()?.kanaele?.[v.kanal] }}</div></td>
                    <td class="klein">{{ v.betreff }}</td>
                    <td class="klein nowrap">{{ v.geaendert.am | datum }}<div class="leise">{{ v.geaendert.name }}</div></td>
                    <td>@if (mk()) { <button type="button" class="btn klein" (click)="vorlageBearbeiten(v)" [attr.aria-label]="'Vorlage bearbeiten: ' + v.name">Bearbeiten</button> }</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (mk() && !vf()) { <p><button type="button" class="btn klein" (click)="vorlageNeu()"><vp-symbol name="plus" [groesse]="15" /> Vorlage anlegen</button></p> }
        </section>
        @if (vf(); as v) {
          <form class="vs-box formular-dicht" (submit)="$event.preventDefault(); vorlageSpeichern()" aria-labelledby="vf-titel" novalidate id="vorlagenformular">
            <h2 id="vf-titel">{{ v.id ? 'Vorlage ' + v.id + ' bearbeiten' : 'Neue Vorlage' }}</h2>
            <div class="zwei">
              <div class="feld"><label for="vf-name">Name *</label><input id="vf-name" name="name" [(ngModel)]="v.name" maxlength="120" [attr.aria-invalid]="vfFehler()['name'] ? true : null" />
                @if (vfFehler()['name']) { <span class="feldfehler">{{ vfFehler()['name'] }}</span> }</div>
              <div class="feld"><label for="vf-zweck">Zweck *</label><select id="vf-zweck" name="zweck" [(ngModel)]="v.zweck">
                @for (z of eintraege(kat()?.zwecke); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }</select></div>
              <div class="feld"><label for="vf-kanal">Kanal *</label><select id="vf-kanal" name="kanal" [(ngModel)]="v.kanal">
                @for (z of eintraege(kat()?.kanaele); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }</select></div>
              @if (v.zweck !== 'BEFRAGUNG') {
                <div class="feld"><label for="vf-ziel">Linkziel</label><select id="vf-ziel" name="linkZiel" [(ngModel)]="v.linkZiel">
                  <option value="">ohne Link</option>@for (z of eintraege(kat()?.linkziele); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }</select></div>
              }
            </div>
            <div class="feld"><label for="vf-betreff">{{ v.kanal === 'PUSH' ? 'Titel der Mitteilung' : 'Betreff' }} *</label>
              <input id="vf-betreff" name="betreff" [(ngModel)]="v.betreff" maxlength="150" [attr.aria-invalid]="vfFehler()['betreff'] ? true : null" />
              @if (vfFehler()['betreff']) { <span class="feldfehler">{{ vfFehler()['betreff'] }}</span> }</div>
            <div class="feld"><label for="vf-text">Text *</label>
              <textarea id="vf-text" name="text" rows="5" [(ngModel)]="v.text" [maxlength]="v.kanal === 'PUSH' ? 240 : 5000" aria-describedby="vf-text-h" [attr.aria-invalid]="vfFehler()['text'] ? true : null"></textarea>
              <span id="vf-text-h" class="klein leise">Platzhalter: {{ platzhalterText() }}@if (v.kanal === 'PUSH') { · höchstens 240 Zeichen }</span>
              @if (vfFehler()['text']) { <span class="feldfehler">{{ vfFehler()['text'] }}</span> }</div>
            @if (v.zweck === 'BEFRAGUNG') {
              <div class="feld"><label for="vf-frage">Frage der Befragung *</label><input id="vf-frage" name="frage" [(ngModel)]="v.frage" maxlength="200" [attr.aria-invalid]="vfFehler()['frage'] ? true : null" />
                @if (vfFehler()['frage']) { <span class="feldfehler">{{ vfFehler()['frage'] }}</span> }</div>
            }
            @if (v.id) { <label class="haken"><input type="checkbox" name="aktiv" [(ngModel)]="v.aktiv" /> Vorlage aktiv (für Kampagnen und Strecken wählbar)</label> }
            <div class="aktionen"><button type="submit" class="btn primaer klein" [disabled]="arbeitet()">Vorlage speichern</button>
              <button type="button" class="btn klein" (click)="vf.set(null)">Abbrechen</button></div>
          </form>
        }
      }
      @case ('STRECKEN') {
        @for (s of strecken(); track s.id) {
          <section class="vs-box strecke" [attr.aria-labelledby]="'st-' + s.id" [attr.data-id]="s.id">
            <h2 [id]="'st-' + s.id">{{ s.name }} <span class="status {{ s.status }}">{{ kat()?.streckenstatus?.[s.status] ?? s.status }}</span></h2>
            <p class="klein leise">{{ s.id }} · Auslöser: {{ kat()?.ausloeser?.[s.ausloeser] }}@if (s.aktivSeit && s.status === 'AKTIV') { · aktiv seit {{ s.aktivSeit | datum }} }</p>
            @if (s.rueckgabe && s.status === 'ZURUECKGEGEBEN') { <p class="hinweis warnung" role="note">Zurückgegeben von {{ s.rueckgabe.name }}: {{ s.rueckgabe.grund }}</p> }
            <ol class="schritte-liste">
              @for (x of s.schritte; track $index) {
                <li><strong>Tag {{ x.tag }}</strong> – {{ x.vorlageName ?? x.vorlageId }} <span class="zweck">({{ kat()?.zwecke?.[x.zweck ?? 'INFORMATION'] }}, {{ kat()?.kanaele?.[x.kanal ?? 'EMAIL'] }})</span>
                  @if (x.auswertung; as a) { <span class="klein"> · {{ a.empfaenger }} gesendet@if (!a.zuWenige) { · {{ (a.klickquote ?? 0).toLocaleString('de-DE') }} % Klicks } @else if (a.empfaenger) { · Auswertung ab {{ a.mindestens }} }</span> }</li>
              }
            </ol>
            <div class="aktionen">
              @if (mk()) {
                @if (s.status !== 'EINGEREICHT') { <button type="button" class="btn klein" (click)="streckeBearbeiten(s)" [attr.aria-label]="'Strecke bearbeiten: ' + s.name">Bearbeiten</button> }
                @if (s.status === 'ENTWURF' || s.status === 'ZURUECKGEGEBEN') { <button type="button" class="btn klein primaer" (click)="streckeAktion(s, 'einreichung')">Zur Freigabe einreichen</button> }
                @if (s.status === 'AKTIV') { <button type="button" class="btn klein" (click)="streckeAktion(s, 'pause')">Pausieren</button> }
                @if (s.status === 'PAUSIERT') { <button type="button" class="btn klein" (click)="streckeAktion(s, 'fortsetzung')">Fortsetzen</button> }
              }
              @if (co() && s.status === 'EINGEREICHT') {
                <button type="button" class="btn klein primaer" (click)="streckeAktion(s, 'freigabe')">Freigeben</button>
                <button type="button" class="btn klein" (click)="rueckgabeFuer.set(s.id)">Zurückgeben</button>
              }
            </div>
            @if (rueckgabeFuer() === s.id) {
              <div class="feld"><label [for]="'st-grund-' + s.id">Begründung der Rückgabe *</label>
                <textarea [id]="'st-grund-' + s.id" name="grund" rows="2" [(ngModel)]="grund" maxlength="500"></textarea></div>
              <div class="aktionen"><button type="button" class="btn klein primaer" (click)="streckeAktion(s, 'rueckgabe')">Zurückgeben</button>
                <button type="button" class="btn klein" (click)="rueckgabeFuer.set(null)">Abbrechen</button></div>
            }
          </section>
        } @empty { <p class="leise">Noch keine Strecken.</p> }
        @if (mk() && !sf()) { <p><button type="button" class="btn klein" (click)="streckeNeu()"><vp-symbol name="plus" [groesse]="15" /> Strecke anlegen</button></p> }
        @if (sf(); as s) {
          <form class="vs-box formular-dicht" (submit)="$event.preventDefault(); streckeSpeichern()" aria-labelledby="sf-titel" novalidate id="streckenformular">
            <h2 id="sf-titel">{{ s.id ? 'Strecke ' + s.id + ' bearbeiten' : 'Neue Strecke' }}</h2>
            @if (s.id) { <p class="klein leise">Nach dem Speichern ruht die Strecke, bis Compliance sie erneut freigegeben hat.</p> }
            <div class="zwei">
              <div class="feld"><label for="sf-name">Name *</label><input id="sf-name" name="name" [(ngModel)]="s.name" maxlength="120" /></div>
              <div class="feld"><label for="sf-ausloeser">Auslöser *</label><select id="sf-ausloeser" name="ausloeser" [(ngModel)]="s.ausloeser">
                @for (z of eintraege(kat()?.ausloeser); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }</select></div>
            </div>
            <fieldset class="schritte-feld"><legend>Schritte (Tag nach dem Auslöser)</legend>
              @for (x of s.schritte; track $index; let i = $index) {
                <div class="schritt-zeile">
                  <div class="feld"><label [for]="'sf-tag-' + i">Tag</label><input type="number" [id]="'sf-tag-' + i" [name]="'tag' + i" [(ngModel)]="x.tag" min="0" max="365" /></div>
                  <div class="feld breit"><label [for]="'sf-vorlage-' + i">Vorlage</label><select [id]="'sf-vorlage-' + i" [name]="'vorlage' + i" [(ngModel)]="x.vorlageId">
                    <option value="">Bitte wählen</option>
                    @for (v of aktiveVorlagen(); track v.id) { <option [value]="v.id">{{ v.name }} ({{ kat()?.zwecke?.[v.zweck] }}, {{ kat()?.kanaele?.[v.kanal] }})</option> }</select></div>
                  @if (s.schritte.length > 1) { <button type="button" class="btn klein" (click)="s.schritte.splice(i, 1)" [attr.aria-label]="'Schritt ' + (i + 1) + ' entfernen'">Entfernen</button> }
                </div>
              }
              @if (s.schritte.length < 6) { <button type="button" class="btn klein" (click)="s.schritte.push({ tag: (s.schritte.at(-1)?.tag ?? 0) + 7, vorlageId: '' })">Schritt hinzufügen</button> }
            </fieldset>
            <div class="aktionen"><button type="submit" class="btn primaer klein" [disabled]="arbeitet()">Strecke speichern</button>
              <button type="button" class="btn klein" (click)="sf.set(null)">Abbrechen</button></div>
          </form>
        }
      }
      @case ('EINWILLIGUNGEN') {
        @if (ew(); as e) {
          <div class="kacheln" id="einwilligungskacheln">
            <div class="kachel"><p class="titel">Werbung per E-Mail</p><p class="wert">{{ e.einwilligungen['WERBUNG_EMAIL'] }}</p><p class="unter">von {{ e.mitKonto }} mit Online-Konto</p></div>
            <div class="kachel"><p class="titel">Werbung per Brief</p><p class="wert">{{ e.einwilligungen['WERBUNG_POST'] }}</p><p class="unter">von {{ e.mitKonto }}</p></div>
            <div class="kachel"><p class="titel">Werbung in der App</p><p class="wert">{{ e.einwilligungen['WERBUNG_PUSH'] }}</p><p class="unter">von {{ e.mitKonto }}</p></div>
            <div class="kachel"><p class="titel">Kundenbefragungen</p><p class="wert">{{ e.einwilligungen['KUNDENBEFRAGUNG'] }}</p><p class="unter">von {{ e.mitKonto }}</p></div>
            <div class="kachel"><p class="titel">Widerspruch Information</p><p class="wert">{{ e.widersprueche }}</p><p class="unter">von {{ e.versicherte }} Versicherten</p></div>
            <div class="kachel"><p class="titel">Interessenten mit Einwilligung</p><p class="wert">{{ e.interessentenMitEinwilligung }}</p><p class="unter">von {{ e.interessenten }}</p></div>
          </div>
          <section class="vs-box" aria-labelledby="mk-abmeldungen">
            <h2 id="mk-abmeldungen">Abmeldungen der letzten 90 Tage</h2>
            <table class="tabelle vs-tabelle" id="abmeldungen"><caption class="sr-only">Abmeldungen je Kanal</caption>
              <thead><tr><th scope="col">Kanal</th><th scope="col" class="zahl">Abmeldungen</th></tr></thead>
              <tbody>@for (z of eintraege(e.abmeldungen90Tage); track z[0]) { <tr><th scope="row">{{ kat()?.kanaele?.[z[0]] }}</th><td class="zahl">{{ z[1] }}</td></tr> }</tbody>
            </table>
            <p class="klein leise">Nur Anzahlen. Abmeldungen wirken sofort: Einwilligung widerrufen bzw. Widerspruch vermerkt; das Versandprotokoll wird nach
              {{ kat()?.aufbewahrungMonate }} Monaten gelöscht.</p>
          </section>
        } @else if (!fehler()) { <p class="leise" role="status">Wird geladen …</p> }
      }
    }
  `,
  styles: [VS_STIL, SERVICECENTER_STIL, MARKETING_STIL, `
    .zaehler { display: inline-block; margin-left: .35rem; min-width: 1.2rem; padding: 0 .3rem; border-radius: 999px; background: var(--vp-akzent); color: var(--vp-primaer-dunkel); font-size: .75rem; font-weight: 700; text-align: center; }
    .freigabe { border-left: 4px solid #e3c26b; margin-bottom: .75rem; }
    .monat { font-size: .95rem; margin: .75rem 0 .25rem; }
    .plan li { padding: .15rem 0; }
    .strecke h2 { display: flex; gap: .5rem; align-items: center; }
    .schritte-liste { margin: .25rem 0 .5rem 1.25rem; padding: 0; }
    .schritte-feld { border: 1px solid var(--vp-rand); border-radius: 8px; padding: .5rem .75rem; margin: 0 0 .5rem; }
    .schritte-feld legend { font-weight: 600; padding: 0 .3rem; }
    .schritt-zeile { display: flex; gap: .5rem; align-items: flex-end; flex-wrap: wrap; }
    .schritt-zeile .feld { max-width: 7rem; }
    .schritt-zeile .feld.breit { max-width: none; flex: 1; min-width: 16rem; }
    .haken { display: flex; gap: .4rem; align-items: center; margin: .25rem 0 .5rem; }
    .formular-dicht { max-width: 60rem; }
  `],
})
export class MarketingComponent implements OnInit {
  private api = inject(MarketingApi);
  private route = inject(ActivatedRoute);
  private sitzung = inject(SitzungService);
  private ui = inject(UiService);

  readonly ansichten = ANSICHTEN;
  readonly titel: Record<Ansicht, string> = { KAMPAGNEN: 'Kampagnen', PLANUNG: 'Planung', VORLAGEN: 'Vorlagen', STRECKEN: 'Strecken', EINWILLIGUNGEN: 'Einwilligungen und Abmeldungen' };
  readonly ansicht = signal<Ansicht>('KAMPAGNEN');
  readonly kat = signal<Marketingkataloge | null>(null);
  readonly kampagnen = signal<Kampagne[]>([]);
  readonly vorlagen = signal<Vorlage[]>([]);
  readonly strecken = signal<Strecke[]>([]);
  readonly ew = signal<Einwilligungsuebersicht | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly arbeitet = signal(false);
  readonly vf = signal<Vorlagenformular | null>(null);
  readonly vfFehler = signal<Record<string, string>>({});
  readonly sf = signal<Streckenformular | null>(null);
  readonly rueckgabeFuer = signal<string | null>(null);
  grund = '';

  readonly mk = computed(() => this.sitzung.benutzer()?.rolle === 'MARKETING');
  readonly co = computed(() => this.sitzung.benutzer()?.rolle === 'COMPLIANCE');
  readonly zurFreigabe = computed(() => this.kampagnen().filter(k => k.status === 'EINGEREICHT'));
  readonly streckenZurFreigabe = computed(() => this.strecken().filter(s => s.status === 'EINGEREICHT'));
  readonly offeneFreigaben = computed(() => this.co() ? this.zurFreigabe().length + this.streckenZurFreigabe().length : 0);
  readonly aktiveVorlagen = computed(() => this.vorlagen().filter(v => v.aktiv));
  readonly aktiveStrecken = computed(() => this.strecken().filter(s => s.status === 'AKTIV'));
  readonly platzhalterText = computed(() => (this.kat()?.platzhalter ?? []).map(p => '{' + p + '}').join(', '));
  readonly planung = computed(() => {
    const monate = new Map<string, { id: string; name: string; kanal: string; status: string; tag: string }[]>();
    for (const k of this.kampagnen()) {
      const tag = k.versand?.am ?? k.geplantAm;
      if (!tag || k.status === 'ABGEBROCHEN') continue;
      const m = tag.substring(0, 7);
      if (!monate.has(m)) monate.set(m, []);
      monate.get(m)!.push({ id: k.id, name: k.name, kanal: k.kanal, status: k.status, tag: tag.substring(0, 10) });
    }
    return [...monate.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([monat, e]) => ({
      monat, titel: new Date(monat + '-01T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }),
      eintraege: e.sort((a, b) => a.tag.localeCompare(b.tag)),
    }));
  });

  ngOnInit() {
    this.api.kataloge().then(k => this.kat.set(k)).catch(e => this.fehler.set(fehlerAus(e).text));
    this.route.queryParamMap.subscribe(q => {
      const a = q.get('ansicht') as Ansicht;
      this.ansicht.set(ANSICHTEN.includes(a) ? a : 'KAMPAGNEN');
      this.laden();
    });
  }

  async laden() {
    this.fehler.set(null);
    try {
      const a = this.ansicht();
      if (a === 'KAMPAGNEN' || a === 'PLANUNG') {
        const [k, s] = await Promise.all([this.api.kampagnen(), this.api.strecken()]);
        this.kampagnen.set(k);
        this.strecken.set(s);
      } else if (a === 'VORLAGEN') {
        this.vorlagen.set(await this.api.vorlagen());
      } else if (a === 'STRECKEN') {
        const [s, v] = await Promise.all([this.api.strecken(), this.api.vorlagen()]);
        this.strecken.set(s);
        this.vorlagen.set(v);
      } else {
        this.ew.set(await this.api.einwilligungen());
      }
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  zg(k: Kampagne) { return zielgruppeText(k.zielgruppe, this.kat()); }

  eintraege<T>(m: Record<string, T> | undefined | null): [string, T][] {
    return m ? Object.entries(m) : [];
  }

  // ------------------------------------------------------------ Vorlagen

  vorlageNeu() {
    this.vfFehler.set({});
    this.vf.set({ id: null, name: '', zweck: 'INFORMATION', kanal: 'EMAIL', betreff: '', text: '{anrede},\n\n\n\nIhre VitaPlus', linkZiel: '', linkText: '', frage: '', aktiv: true });
  }

  vorlageBearbeiten(v: Vorlage) {
    this.vfFehler.set({});
    this.vf.set({ id: v.id, name: v.name, zweck: v.zweck, kanal: v.kanal, betreff: v.betreff, text: v.text, linkZiel: v.linkZiel ?? '', linkText: v.linkText ?? '', frage: v.frage ?? '', aktiv: v.aktiv });
  }

  async vorlageSpeichern() {
    const v = this.vf();
    if (!v) return;
    this.arbeitet.set(true);
    this.vfFehler.set({});
    try {
      const { id, ...d } = v;
      await this.api.vorlageSpeichern(id, d);
      this.ui.erfolg('Vorlage gespeichert.');
      this.vf.set(null);
      this.vorlagen.set(await this.api.vorlagen());
    } catch (e) {
      const f = fehlerAus(e);
      this.vfFehler.set(f.felder);
      this.ui.fehler(f.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  // ------------------------------------------------------------ Strecken

  streckeNeu() {
    this.sf.set({ id: null, name: '', ausloeser: 'NEUES_MITGLIED', schritte: [{ tag: 0, vorlageId: '' }] });
  }

  streckeBearbeiten(s: Strecke) {
    this.sf.set({ id: s.id, name: s.name, ausloeser: s.ausloeser, schritte: s.schritte.map(x => ({ tag: x.tag, vorlageId: x.vorlageId })) });
  }

  async streckeSpeichern() {
    const s = this.sf();
    if (!s) return;
    this.arbeitet.set(true);
    try {
      const { id, ...d } = s;
      await this.api.streckeSpeichern(id, { ...d, schritte: d.schritte.map(x => ({ tag: Number(x.tag), vorlageId: x.vorlageId })) });
      this.ui.erfolg('Strecke gespeichert.');
      this.sf.set(null);
      this.strecken.set(await this.api.strecken());
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async streckeAktion(s: Strecke, aktion: 'einreichung' | 'freigabe' | 'rueckgabe' | 'pause' | 'fortsetzung') {
    this.arbeitet.set(true);
    try {
      await this.api.streckenaktion(s.id, aktion, aktion === 'rueckgabe' ? { grund: this.grund } : aktion === 'freigabe' ? {} : null);
      const text = { einreichung: 'Strecke zur Freigabe eingereicht.', freigabe: 'Strecke freigegeben – sie ist jetzt aktiv.', rueckgabe: 'Strecke zurückgegeben.',
        pause: 'Strecke pausiert.', fortsetzung: 'Strecke fortgesetzt.' }[aktion];
      this.ui.erfolg(text);
      this.rueckgabeFuer.set(null);
      this.grund = '';
      this.strecken.set(await this.api.strecken());
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

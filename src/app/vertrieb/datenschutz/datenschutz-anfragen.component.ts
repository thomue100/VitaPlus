import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { herunterladen } from '../../shared/pdf';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Anfrage, AnfrageKurz, Anfragenliste, DatenschutzApi } from './datenschutz-api.service';

const ERGEBNIS: Record<string, string> = { UMGESETZT: 'umgesetzt', TEILWEISE: 'teilweise umgesetzt', ABGELEHNT: 'abgelehnt' };
/** Was „Umsetzen“ je Art auslöst – steht neben der Entscheidung, damit niemand überrascht wird. */
const WIRKUNG: Record<string, string> = {
  AUSKUNFT: 'Die Auskunft unten geht als Schreiben an die Person; Inhalte zu Leistungen sendet die Fachabteilung gesondert.',
  DATENUEBERTRAGBARKEIT: 'Die Daten unten gehen als Schreiben an die Person; die vollständige Datenkopie lädt sie in der Online-Geschäftsstelle herunter.',
  BERICHTIGUNG: 'Die Berichtigung nimmt die Fachabteilung vor; tragen Sie in die Begründung ein, was berichtigt wurde.',
  LOESCHUNG: 'Löschbare Daten löschen die Fachmodule sofort; Marketing erhält einen Widerspruch. Was aus Rechtsgründen bleibt, steht mit Begründung im Ergebnis.',
  EINSCHRAENKUNG: 'Die Versichertenübersicht erhält einen Einschränkungsvermerk; Marketing erhält einen Widerspruch.',
  WIDERSPRUCH: 'Marketing erhält einen Widerspruch – keine Werbung und keine Informationen mehr.',
};

/** Anfragen von Betroffenen (Art. 15–21 DSGVO): Liste mit Fristampel, Erfassung und Bearbeitung einer Anfrage. */
@Component({
  selector: 'vs-ds-anfragen',
  imports: [RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (liste(); as l) {
      <div class="kacheln">
        <div class="kachel"><p class="titel">Offen</p><p class="wert" id="da-offen">{{ l.kennzahlen.offen }}</p><p class="unter">Anfragen in Bearbeitung</p></div>
        <div class="kachel" [class.gelb]="l.kennzahlen.baldFaellig > 0"><p class="titel">Bald fällig</p><p class="wert" id="da-bald">{{ l.kennzahlen.baldFaellig }}</p><p class="unter">Frist in höchstens {{ l.warnungTage }} Tagen</p></div>
        <div class="kachel" [class.rot]="l.kennzahlen.ueberfaellig > 0"><p class="titel">Überfällig</p><p class="wert" id="da-ueber">{{ l.kennzahlen.ueberfaellig }}</p><p class="unter">Frist überschritten</p></div>
        <div class="kachel"><p class="titel">Abgeschlossen {{ l.heute.substring(0, 4) }}</p><p class="wert">{{ l.kennzahlen.abgeschlossenImJahr }}</p><p class="unter">davon verspätet: {{ l.kennzahlen.verspaetetImJahr }}</p></div>
      </div>
      <p class="hinweis klein">Antwort innerhalb eines Monats nach Eingang (Art. 12 Abs. 3 DSGVO); eine Verlängerung um zwei Monate ist einmal möglich,
        wenn die Anfrage umfangreich ist – die Person ist innerhalb der ersten Frist darüber zu informieren. Weitergeleitete Kontakte aus dem Kontaktcenter erscheinen hier automatisch.</p>

      @if (l.rechte.bearbeiten && !neu()) {
        <p><button type="button" class="btn klein primaer" id="da-neu" (click)="neuOeffnen()"><vp-symbol name="plus" [groesse]="15" /> Anfrage erfassen</button></p>
      }
      @if (neu()) {
        <section class="vs-box" aria-labelledby="da-neu-t">
          <h2 id="da-neu-t" tabindex="-1">Anfrage erfassen</h2>
          @if (neuFehler()) { <div class="hinweis fehler" role="alert">{{ neuFehler() }}</div> }
          <div class="formular">
            <label>Kunden- oder Versichertennummer <input #kid id="da-n-kunde" [attr.aria-invalid]="feld() === 'kundenId' || null" autocomplete="off" /></label>
            <label>Art <select #art id="da-n-art" [attr.aria-invalid]="feld() === 'art' || null"><option value="">Bitte wählen</option>
              @for (a of arten(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></label>
            <label>Eingang über <select #kanal id="da-n-kanal" [attr.aria-invalid]="feld() === 'kanal' || null"><option value="">Bitte wählen</option>
              @for (k of kanaele(); track k[0]) { <option [value]="k[0]">{{ k[1] }}</option> }</select></label>
            <label>Eingangsdatum <input #eing id="da-n-eingang" type="date" [value]="l.heute" [max]="l.heute" [attr.aria-invalid]="feld() === 'eingang' || null" /></label>
            <label class="breit">Anliegen (Wortlaut oder Zusammenfassung) <textarea #txt id="da-n-text" rows="3" maxlength="2000"></textarea></label>
          </div>
          <p class="knoepfe">
            <button type="button" class="btn klein primaer" id="da-n-speichern" [disabled]="arbeitet()" (click)="anlegen(kid.value, art.value, kanal.value, eing.value, txt.value)">Speichern</button>
            <button type="button" class="btn klein" (click)="neu.set(false)">Abbrechen</button>
          </p>
        </section>
      }

      <section class="vs-box" aria-labelledby="da-liste-t">
        <h2 id="da-liste-t">Anfragen</h2>
        <div class="tabelle-scroll">
          <table class="vs-tabelle" id="da-liste">
            <thead><tr><th scope="col">Nummer</th><th scope="col">Person</th><th scope="col">Art</th><th scope="col">Eingang</th><th scope="col">Frist</th><th scope="col">Status</th></tr></thead>
            <tbody>
              @for (a of l.anfragen; track a.id) {
                <tr [attr.data-anfrage]="a.id" [class.gewaehlt]="a.id === id()">
                  <th scope="row"><a [routerLink]="[]" [queryParams]="{ anfrage: a.id }" queryParamsHandling="merge" [attr.aria-current]="a.id === id() ? 'true' : null">{{ a.id }}</a></th>
                  <td>{{ a.name }}<div class="leise klein">{{ a.kundenId }}</div></td>
                  <td>{{ a.artName }}</td>
                  <td class="nowrap">{{ a.eingang | datum }}<div class="leise klein">{{ a.kanalName }}</div></td>
                  <td class="nowrap">{{ a.frist | datum }}@if (a.verlaengert) { <span class="leise klein"> (verlängert)</span> }
                    <div class="klein">@if (a.ampel) { <span class="punkt" [class]="'punkt ' + a.ampel" aria-hidden="true"></span> {{ restText(a) }} }
                      @else if (a.verspaetet) { <span class="rot">verspätet</span> } @else { <span class="leise">fristgerecht</span> }</div></td>
                  <td><span class="marke" [class]="'marke ' + a.status">{{ a.statusName }}</span></td>
                </tr>
              } @empty { <tr><td colspan="6" class="leise">Keine Anfragen.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    } @else if (!fehler()) { <p class="leise" role="status">Anfragen werden geladen …</p> }
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (a(); as a) {
      <section class="vs-box" id="da-detail" aria-labelledby="da-titel">
        <div class="kopf">
          <h2 id="da-titel" tabindex="-1">{{ a.id }}: {{ a.artName }}</h2>
          <span class="marke" [class]="'marke ' + a.status">{{ a.statusName }}</span>
          <a class="btn klein" [routerLink]="[]" [queryParams]="{ anfrage: null }" queryParamsHandling="merge">Schließen</a>
        </div>
        <dl class="eckdaten">
          <div><dt>Person</dt><dd id="da-person">{{ a.name }} <span class="leise">({{ a.kundenId }})</span></dd></div>
          <div><dt>Eingang</dt><dd>{{ a.eingang | datum }} · {{ a.kanalName }}@if (a.quelle) { · Kontakt {{ a.quelle.kontaktId }} }</dd></div>
          <div><dt>Frist</dt><dd id="da-frist">{{ a.frist | datum }}@if (a.ampel) { · <span class="punkt" [class]="'punkt ' + a.ampel" aria-hidden="true"></span> {{ restText(a) }} }
            @if (a.verlaengert) { <div class="klein">Verlängert am {{ a.verlaengert.am | datum }} von {{ a.verlaengert.von }}: {{ a.verlaengert.begruendung }}</div> }</dd></div>
          <div><dt>Identität</dt><dd id="da-id">@if (a.identitaet?.geprueft) { geprüft – {{ identitaetText(a.identitaet!.art) }} ({{ a.identitaet!.am | datum }}, {{ a.identitaet!.von }}) }
            @else { <span class="rot">noch nicht geprüft</span> }</dd></div>
        </dl>
        @if (a.artErkannt && a.rechte.bearbeiten) { <p class="hinweis klein" id="da-erkannt">Die Art wurde aus dem Text erkannt (feste Schlagwörter) – bitte prüfen.</p> }
        <h3>Anliegen</h3>
        @if (a.leistungsbezug) { <p class="leise klein" id="da-text">Kontakt mit Leistungsbezug – den Wortlaut sieht die Kundenberatung.</p> }
        @else { <p class="anliegen" id="da-text">{{ a.text || '–' }}</p> }

        @if (a.rechte.bearbeiten) {
          <h3>Bearbeiten</h3>
          @if (schrittFehler()) { <div class="hinweis fehler" role="alert" id="da-fehler" tabindex="-1">{{ schrittFehler() }}</div> }
          <div class="schritte">
            <div class="schritt">
              <label>Art der Anfrage <select #neueArt id="da-art">@for (x of arten(); track x[0]) { <option [value]="x[0]" [selected]="x[0] === a.art">{{ x[1] }}</option> }</select></label>
              <button type="button" class="btn klein" id="da-art-speichern" [disabled]="arbeitet()" (click)="schritt('art', { art: neueArt.value })">Art ändern</button>
            </div>
            @if (!a.identitaet?.geprueft) {
              <div class="schritt">
                <label>Identität geprüft durch <select #idArt id="da-id-art"><option value="">Bitte wählen</option>
                  @for (x of identitaeten(); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select></label>
                <button type="button" class="btn klein" id="da-identitaet" [disabled]="arbeitet()" (click)="schritt('identitaet', { art: idArt.value })">Identität bestätigen</button>
                <p class="leise klein">Voraussetzung für Auskunft und Umsetzung (Art. 12 Abs. 6 DSGVO).</p>
              </div>
            }
            @if (a.rechte.verlaengern) {
              <details class="schritt"><summary>Frist um zwei Monate verlängern</summary>
                <label>Begründung (Komplexität oder Anzahl der Anträge) <textarea #vGrund id="da-v-grund" rows="2" maxlength="2000"></textarea></label>
                <button type="button" class="btn klein" id="da-verlaengern" [disabled]="arbeitet()" (click)="schritt('verlaengern', { begruendung: vGrund.value })">Frist verlängern</button>
              </details>
            }
            <fieldset class="schritt">
              <legend>Abschließen</legend>
              <label class="wahl"><input type="radio" name="da-entscheidung" id="da-umsetzen" value="UMSETZEN" [checked]="entscheidung() === 'UMSETZEN'" (change)="entscheidung.set('UMSETZEN')" /> Umsetzen</label>
              <label class="wahl"><input type="radio" name="da-entscheidung" id="da-ablehnen" value="ABLEHNEN" [checked]="entscheidung() === 'ABLEHNEN'" (change)="entscheidung.set('ABLEHNEN')" /> Ablehnen</label>
              <p class="klein" id="da-wirkung">{{ entscheidung() === 'ABLEHNEN' ? 'Die Ablehnung braucht eine Begründung; sie steht im Schreiben an die Person.' : wirkung(a.art) }}</p>
              <label>Begründung{{ entscheidung() === 'ABLEHNEN' ? '' : ' (optional)' }} <textarea #grund id="da-grund" rows="2" maxlength="2000"></textarea></label>
              <button type="button" class="btn klein primaer" id="da-abschliessen" [disabled]="arbeitet()" (click)="schritt('abschliessen', { entscheidung: entscheidung(), begruendung: grund.value })">Anfrage abschließen</button>
            </fieldset>
          </div>
        }

        @if (a.ergebnis; as e) {
          <h3>Ergebnis</h3>
          <div id="da-ergebnis" tabindex="-1">
            <p><span class="marke" [class]="'marke ' + e.ergebnis">{{ ergebnisText(e.ergebnis) }}</span> <span class="leise klein">am {{ e.am | datum }} von {{ e.von }}</span></p>
            <ul class="klein">
              @for (m of e.massnahmen; track $index) { <li>{{ m }}</li> }
              @for (b of e.bleibt; track $index) { <li>Gespeichert bleibt: <strong>{{ b.bereich }}</strong> – {{ b.begruendung }}</li> }
            </ul>
            @if (e.begruendung) { <p class="klein">Begründung: {{ e.begruendung }}</p> }
          </div>
        }
        @if (a.rechte.schreiben) {
          <p><button type="button" class="btn klein" id="da-schreiben" [disabled]="arbeitet()" (click)="schreiben(a.id)"><vp-symbol name="download" [groesse]="15" /> Schreiben an die Person (PDF)</button></p>
        }

        @if (a.bereiche) {
          <h3 id="da-auskunft-t">Gespeicherte Daten zur Person</h3>
          <p class="leise klein">Aus allen Fachmodulen zusammengesetzt; Inhalte mit Leistungsbezug nur als Kategorie. Der Aufruf steht im Revisionsprotokoll.</p>
          <div id="da-auskunft">
            @for (b of a.bereiche; track b.code) {
              <article class="auskunft" [attr.data-bereich]="b.code" [attr.aria-labelledby]="'da-ab-' + b.code">
                <h4 [id]="'da-ab-' + b.code">{{ b.titel }} <span class="marke" [class]="b.loeschbar ? 'marke loeschbar' : 'marke bleibt'">{{ b.loeschbar ? 'löschbar' : 'bleibt gespeichert' }}</span></h4>
                <ul class="klein">@for (x of b.eintraege; track $index) { <li>{{ x }}</li> }</ul>
                <dl class="klein angaben">
                  <dt>Zweck</dt><dd>{{ b.zweck }}</dd><dt>Rechtsgrundlage</dt><dd>{{ b.rechtsgrundlage }}</dd>
                  <dt>Empfänger</dt><dd>{{ b.empfaenger }}</dd><dt>Speicherdauer</dt><dd>{{ b.speicherdauer }}</dd>
                  <dt>Herkunft</dt><dd>{{ b.herkunft }}</dd><dt>Löschung</dt><dd>{{ b.loeschhinweis }}</dd>
                </dl>
              </article>
            } @empty { <p class="leise">Zu dieser Person sind keine Daten gespeichert.</p> }
          </div>
        }

        <h3>Verlauf</h3>
        <ol class="verlauf klein" id="da-verlauf">
          @for (v of a.verlauf; track $index) { <li><span class="nowrap">{{ v.zeitpunkt | datum: true }}</span> · {{ v.von }}: {{ v.text }}</li> }
        </ol>
      </section>
    }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, `
    .tabelle-scroll { overflow-x: auto; }
    .kachel.gelb { border-color: #d99a00; }
    .kachel.rot { border-color: var(--vp-fehler); }
    .punkt { width: .65rem; height: .65rem; border-radius: 50%; display: inline-block; vertical-align: middle; }
    .punkt.GRUEN { background: var(--vp-erfolg); }
    .punkt.GELB { background: #d99a00; }
    .punkt.ROT { background: var(--vp-fehler); }
    .rot { color: var(--vp-fehler); font-weight: 600; }
    .nowrap { white-space: nowrap; }
    tr.gewaehlt { background: var(--vp-primaer-hell); }
    .formular { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: .6rem .9rem; }
    .formular label, .schritt label { display: flex; flex-direction: column; gap: .2rem; font-size: .85rem; font-weight: 600; }
    .formular .breit { grid-column: 1 / -1; }
    .knoepfe { display: flex; gap: .5rem; margin-top: .6rem; }
    .kopf { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
    .kopf h2 { margin: 0; flex: 1; }
    .eckdaten { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: .5rem 1rem; margin: .75rem 0; }
    .eckdaten dt { font-size: .75rem; color: var(--vp-text-leise); }
    .eckdaten dd { margin: 0; }
    h3 { font-size: 1rem; margin: 1rem 0 .35rem; }
    h4 { font-size: .95rem; margin: 0 0 .25rem; display: flex; align-items: center; gap: .4rem; }
    .anliegen { white-space: pre-wrap; background: var(--vp-hintergrund, #f4f6f8); padding: .5rem .7rem; border-radius: var(--vp-radius-klein); }
    .schritte { display: grid; gap: .7rem; }
    .schritt { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .55rem .7rem; display: flex; flex-wrap: wrap; align-items: flex-end; gap: .5rem .8rem; }
    .schritt label { flex: 1 1 16rem; }
    details.schritt { display: block; }
    details.schritt label { margin: .4rem 0; }
    fieldset.schritt legend { font-weight: 700; padding: 0 .3rem; }
    fieldset.schritt p { flex-basis: 100%; margin: 0; }
    .wahl { flex: 0 0 auto !important; flex-direction: row !important; align-items: center; font-weight: 400 !important; }
    .auskunft { border-top: 1px solid var(--vp-rand); padding: .5rem 0; }
    .angaben { display: grid; grid-template-columns: max-content 1fr; gap: .15rem .8rem; margin: .3rem 0 0; }
    .angaben dt { color: var(--vp-text-leise); }
    .angaben dd { margin: 0; }
    .marke.loeschbar { background: var(--vp-erfolg-hell, #dcfce7); color: var(--vp-erfolg, #166534); }
    .marke.bleibt, .marke.TEILWEISE { background: var(--vp-warnung-hell, #fef3c7); color: #78350f; }
    .marke.UMGESETZT, .marke.ERLEDIGT { background: var(--vp-erfolg-hell, #dcfce7); color: var(--vp-erfolg, #166534); }
    .marke.ABGELEHNT { background: #f3f3f3; color: #444; }
    .marke.EINGEGANGEN { background: var(--vp-info-hell, #e0ecf8); color: #12395e; }
    .marke.IN_BEARBEITUNG { background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); }
    .verlauf { padding-left: 1.2rem; margin: 0; }
  `],
})
export class DatenschutzAnfragenComponent {
  private api = inject(DatenschutzApi);
  private ui = inject(UiService);
  private router = inject(Router);

  /** Gewählte Anfrage aus der Adresse (?anfrage=…) */
  readonly id = input<string>('');

  readonly liste = signal<Anfragenliste | null>(null);
  readonly a = signal<Anfrage | null>(null);
  readonly fehler = signal('');
  readonly neu = signal(false);
  readonly neuFehler = signal('');
  readonly feld = signal('');
  readonly schrittFehler = signal('');
  readonly arbeitet = signal(false);
  readonly entscheidung = signal<'UMSETZEN' | 'ABLEHNEN'>('UMSETZEN');

  readonly arten = computed(() => Object.entries(this.liste()?.arten ?? {}));
  readonly kanaele = computed(() => Object.entries(this.liste()?.kanaele ?? {}));
  readonly identitaeten = computed(() => Object.entries(this.liste()?.identitaet ?? {}));

  private geladen = '';

  constructor() {
    effect(() => {
      this.id();
      untracked(() => this.laden());
    });
  }

  restText(a: AnfrageKurz) {
    const r = a.restTage ?? 0;
    return r < 0 ? `${-r} ${-r === 1 ? 'Tag' : 'Tage'} überfällig` : r === 0 ? 'heute fällig' : `noch ${r} ${r === 1 ? 'Tag' : 'Tage'}`;
  }
  identitaetText(art: string) { return this.liste()?.identitaet[art] ?? art; }
  ergebnisText(e: string) { return ERGEBNIS[e] ?? e; }
  wirkung(art: string) { return WIRKUNG[art] ?? ''; }

  /** Bei jeder Änderung der gewählten Anfrage */
  async laden() {
    this.fehler.set('');
    try {
      if (!this.liste()) this.liste.set(await this.api.anfragen());
      const id = this.id();
      if (id && id !== this.geladen) {
        this.geladen = id;
        this.schrittFehler.set('');
        this.entscheidung.set('UMSETZEN');
        this.a.set(await this.api.anfrage(id));
        setTimeout(() => document.getElementById('da-titel')?.focus());
      } else if (!id) {
        this.geladen = '';
        this.a.set(null);
      }
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  neuOeffnen() {
    this.neu.set(true);
    this.neuFehler.set('');
    this.feld.set('');
    setTimeout(() => document.getElementById('da-neu-t')?.focus());
  }

  async anlegen(kundenId: string, art: string, kanal: string, eingang: string, text: string) {
    this.arbeitet.set(true);
    this.neuFehler.set('');
    this.feld.set('');
    try {
      const a = await this.api.anlegen({ kundenId, art, kanal, eingang, text });
      this.neu.set(false);
      this.liste.set(await this.api.anfragen());
      this.ui.erfolg(`Anfrage ${a.id} erfasst – Frist ${a.frist.split('-').reverse().join('.')}.`);
      this.geladen = a.id;
      this.a.set(a);
      await this.router.navigate([], { queryParams: { anfrage: a.id }, queryParamsHandling: 'merge' });
      setTimeout(() => document.getElementById('da-titel')?.focus());
    } catch (e) {
      const f = fehlerAus(e);
      this.neuFehler.set(f.text);
      this.feld.set(f.feld ?? '');
      if (f.feld) setTimeout(() => document.querySelector<HTMLElement>(`[aria-invalid="true"]`)?.focus());
    } finally {
      this.arbeitet.set(false);
    }
  }

  async schritt(s: 'art' | 'identitaet' | 'verlaengern' | 'abschliessen', d: object) {
    const a = this.a();
    if (!a) return;
    this.arbeitet.set(true);
    this.schrittFehler.set('');
    try {
      const neu = await this.api.schritt(a.id, s, d);
      this.a.set(neu);
      this.liste.set(await this.api.anfragen());
      this.ui.erfolg({ art: 'Art geändert.', identitaet: 'Identität bestätigt.', verlaengern: `Frist verlängert bis ${neu.frist.split('-').reverse().join('.')}.`,
        abschliessen: `Anfrage abgeschlossen: ${ERGEBNIS[neu.ergebnis?.ergebnis ?? ''] ?? ''}.` }[s]);
      if (s === 'abschliessen') setTimeout(() => document.getElementById('da-ergebnis')?.focus());
    } catch (e) {
      this.schrittFehler.set(fehlerAus(e).text);
      setTimeout(() => document.getElementById('da-fehler')?.focus());
    } finally {
      this.arbeitet.set(false);
    }
  }

  async schreiben(id: string) {
    this.arbeitet.set(true);
    try {
      herunterladen(await this.api.schreiben(id), `Datenschutz-${id}.pdf`);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Vorgangsdetail } from '../vorgaenge/vorgaenge-api.service';
import { Beschwerdekataloge, BeschwerdenApi } from './beschwerden-api.service';

/**
 * Beschwerdeangaben eines Vorgangs der Art „Beschwerde“ (Modul 6): Kategorie, Eingangskanal, Aufsichtsbeschwerde, Wiederholung,
 * Eingangsbestätigung, Ursachenanalyse, Lösung und Verbesserungsmaßnahme. Die betroffene Person bei Beschwerden über Mitarbeitende
 * sieht und pflegt nur das Beschwerdemanagement; es gibt sie einmal an die zuständige Teamleitung weiter.
 */
@Component({
  selector: 'vs-beschwerde-bereich',
  imports: [FormsModule, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (vorgang().beschwerde; as b) {
      <section class="vs-box beschwerde" aria-labelledby="bs-titel" id="beschwerde">
        <h2 id="bs-titel">Beschwerde</h2>
        <p class="marken">
          @if (b.aufsicht) { <span class="marke esk">Aufsichtsbeschwerde</span> }
          @if (b.wiederholung) { <span class="marke hinweis-m">Wiederholung: {{ b.wiederholung.anzahl }} frühere in {{ k()?.grenzen?.wiederholungMonate ?? 12 }} Monaten</span> }
          @if (b.bestaetigungUeberfaellig) { <span class="marke esk">Eingangsbestätigung überfällig</span> }
        </p>
        <dl class="werte" id="bs-werte">
          <dt>Kategorie</dt><dd id="bs-kat-wert">{{ b.kategorieText || 'noch offen' }}</dd>
          <dt>Eingangskanal</dt><dd>{{ b.kanalText || '–' }}</dd>
          <dt>Eingang bestätigt</dt>
          <dd id="bs-bestaetigung">@if (b.bestaetigung; as e) { {{ e.am | datum: true }} · {{ e.wegText }} · {{ e.von }}@if (e.quelle) { <span class="leise"> ({{ e.quelle }})</span> } }
            @else if (b.bestaetigungsfrist) { <span [class.rot]="b.bestaetigungUeberfaellig">noch nicht – fällig bis {{ b.bestaetigungsfrist | datum }}</span> }
            @else { noch nicht }</dd>
          @if (b.wiederholung) { <dt>Frühere Beschwerden</dt><dd>{{ b.wiederholung.nummern.join(', ') }}</dd> }
          @if (b.betrifftPerson) {
            <dt>Betrifft</dt>
            <dd id="bs-betroffen">@if (b.betroffenName) { {{ b.betroffenName }} } @else { eine Mitarbeiterin oder einen Mitarbeiter <span class="leise klein">(Name nur im Beschwerdemanagement)</span> }</dd>
          }
          @if (b.weitergabe; as w) { <dt>Weitergegeben</dt><dd>an {{ w.anName }} · {{ w.am | datum: true }} von {{ w.von }}@if (w.notiz) { <div class="klein">{{ w.notiz }}</div> }</dd> }
          <dt>Ursache</dt><dd id="bs-ursache-wert">{{ b.ursacheText || 'noch offen' }}@if (b.ursacheNotiz) { <div class="klein">{{ b.ursacheNotiz }}</div> }</dd>
          @if (b.massnahme) { <dt>Maßnahme</dt><dd>{{ b.massnahme }}</dd> }
          <dt>Lösung</dt>
          <dd id="bs-loesung-wert">@if (b.loesung; as l) { <strong>{{ l.ergebnisText }}</strong> – {{ l.text }} <span class="leise klein">({{ l.von }}, {{ l.am | datum }})</span> } @else { noch offen }</dd>
          @if (b.befragung; as f) {
            <dt>Befragung</dt><dd>@if (f.eingeladen) { Einladung ins Postfach am {{ f.am | datum }} <span class="leise klein">(Antworten nur zusammengefasst im Bericht)</span> } @else { {{ f.grund }} }</dd>
          }
        </dl>
        @if (vorgang().offen && b.fehlt.length) { <p class="hinweis klein" id="bs-fehlt">Zum Abschluss fehlen noch: {{ b.fehlt.join(', ') }}.</p> }

        @if (b.rechte.aendern) {
          <h3>Angaben und Ursache</h3>
          <form class="formular-dicht" (submit)="$event.preventDefault(); angabenSpeichern()" aria-label="Beschwerdeangaben">
            <div class="zwei">
              <div class="feld"><label for="bs-kategorie">Kategorie</label>
                <select id="bs-kategorie" name="kategorie" [(ngModel)]="e.kategorie" [attr.aria-invalid]="f()['kategorie'] ? true : null">
                  <option value="" disabled>Bitte wählen</option>
                  @for (x of liste('kategorien'); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select></div>
              <div class="feld"><label for="bs-kanal">Eingangskanal</label>
                <select id="bs-kanal" name="kanal" [(ngModel)]="e.kanal">
                  <option value="" disabled>Bitte wählen</option>
                  @for (x of liste('kanaele'); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select></div>
            </div>
            <label class="haken"><input type="checkbox" id="bs-aufsicht" name="aufsicht" [(ngModel)]="e.aufsicht" /> Über die Aufsichtsbehörde eingegangen (BAS bzw. Landesaufsicht)</label>
            <div class="zwei">
              <div class="feld"><label for="bs-ursache">Ursache</label>
                <select id="bs-ursache" name="ursache" [(ngModel)]="e.ursache" [attr.aria-invalid]="f()['ursache'] ? true : null">
                  <option value="">noch offen</option>
                  @for (x of liste('ursachen'); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select></div>
              @if (b.rechte.betroffen) {
                <div class="feld"><label for="bs-betroffen-wahl">Betrifft Mitarbeiterin/Mitarbeiter</label>
                  <select id="bs-betroffen-wahl" name="betroffen" [(ngModel)]="e.betroffenId" [attr.aria-invalid]="f()['betroffenId'] ? true : null" aria-describedby="bs-betroffen-h">
                    <option value="">niemand Bestimmtes</option>
                    @for (m of personen(); track m.id) { <option [value]="m.id">{{ m.name }}</option> }</select>
                  <span id="bs-betroffen-h" class="klein leise">Nur für das Beschwerdemanagement sichtbar; nie in Historie oder Bericht.</span>
                  @if (f()['betroffenId']) { <span class="feldfehler">{{ f()['betroffenId'] }}</span> }</div>
              }
            </div>
            <div class="feld"><label for="bs-notiz">Notiz zur Ursache</label>
              <textarea id="bs-notiz" name="ursacheNotiz" rows="2" [(ngModel)]="e.ursacheNotiz" [maxlength]="max()"></textarea></div>
            <div class="feld"><label for="bs-massnahme">Verbesserungsmaßnahme (erscheint im Qualitätsbericht)</label>
              <textarea id="bs-massnahme" name="massnahme" rows="2" [(ngModel)]="e.massnahme" [maxlength]="max()"></textarea></div>
            @if (f()['kategorie'] || f()['ursache'] || f()['kanal']) { <span class="feldfehler">{{ f()['kategorie'] || f()['ursache'] || f()['kanal'] }}</span> }
            <button type="submit" class="btn klein" [disabled]="arbeitet()">Angaben speichern</button>
          </form>

          @if (!b.bestaetigung) {
            <h3>Eingangsbestätigung</h3>
            <form class="formular-dicht inline" (submit)="$event.preventDefault(); bestaetigen()" aria-label="Eingang bestätigen">
              <label for="bs-weg" class="sr-only">Weg der Bestätigung</label>
              <select id="bs-weg" name="weg" [(ngModel)]="e.weg" [attr.aria-invalid]="f()['weg'] ? true : null">
                @for (x of liste('bestaetigungswege'); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select>
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Eingang bestätigen</button>
            </form>
            <p class="klein leise">Das Postfach versendet die Bestätigung selbst; Telefon, Brief und E-Mail werden hier dokumentiert.</p>
          }

          <h3>Lösung</h3>
          <form class="formular-dicht" (submit)="$event.preventDefault(); loesungSpeichern()" aria-label="Lösung dokumentieren">
            <div class="feld"><label for="bs-ergebnis">Ergebnis der Prüfung</label>
              <select id="bs-ergebnis" name="ergebnis" [(ngModel)]="e.ergebnis" [attr.aria-invalid]="f()['ergebnis'] ? true : null">
                <option value="" disabled>Bitte wählen</option>
                @for (x of liste('ergebnisse'); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select>
              @if (f()['ergebnis']) { <span class="feldfehler">{{ f()['ergebnis'] }}</span> }</div>
            <div class="feld"><label for="bs-loesung">Lösung bzw. Antwort an die Person</label>
              <textarea id="bs-loesung" name="loesung" rows="3" [(ngModel)]="e.loesung" [maxlength]="max()" [attr.aria-invalid]="f()['text'] ? true : null"></textarea>
              @if (f()['text']) { <span class="feldfehler">{{ f()['text'] }}</span> }</div>
            <button type="submit" class="btn klein" [disabled]="arbeitet()">Lösung speichern</button>
          </form>

          @if (b.rechte.weitergeben) {
            <h3>Weitergabe an die Teamleitung</h3>
            <form class="formular-dicht" (submit)="$event.preventDefault(); weitergeben()" aria-label="An die Teamleitung weitergeben">
              <div class="feld"><label for="bs-wg-notiz">Notiz für die Teamleitung (optional)</label>
                <input id="bs-wg-notiz" name="notiz" [(ngModel)]="e.notiz" [maxlength]="max()" /></div>
              <button type="submit" class="btn klein" [disabled]="arbeitet()">An Teamleitung weitergeben</button>
            </form>
          }
        }
      </section>
    }
  `,
  styles: [VS_STIL, VORGANG_STIL, `
    .marken { display: flex; flex-wrap: wrap; gap: .35rem; margin: 0 0 .4rem; }
    .marken .marke { margin-left: 0; }
    .marken:empty { display: none; }
    .haken { display: flex; gap: .4rem; align-items: center; margin: .25rem 0 .5rem; }
    .inline { display: flex; gap: .4rem; align-items: center; }
    .inline select { flex: 1; min-width: 0; }
    .rot { color: var(--vp-fehler, #b3261e); }
    h3 { font-size: .95rem; margin: .9rem 0 .35rem; }
  `],
})
export class BeschwerdeBereichComponent {
  private api = inject(BeschwerdenApi);
  private ui = inject(UiService);

  readonly vorgang = input.required<Vorgangsdetail>();
  readonly geaendert = output<Vorgangsdetail>();

  readonly k = signal<Beschwerdekataloge | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly arbeitet = signal(false);
  readonly max = computed(() => this.k()?.grenzen?.text ?? 2000);
  /** Auswahl der betroffenen Person: Zuweisbare und die bisher erfasste Person */
  readonly personen = computed(() => {
    const v = this.vorgang();
    const l = v.mitarbeitende.filter(m => !m.nurBeschwerden).map(m => ({ id: m.id, name: m.name }));
    const b = v.beschwerde;
    if (b?.betroffenId && !l.some(m => m.id === b.betroffenId)) l.unshift({ id: b.betroffenId, name: b.betroffenName ?? b.betroffenId });
    return l;
  });
  e = this.leer(undefined);

  constructor() {
    this.api.uebersicht().then(k => this.k.set(k)).catch(() => undefined);
    effect(() => { this.e = this.leer(this.vorgang().beschwerde); this.f.set({}); });
  }

  private leer(b: Vorgangsdetail['beschwerde']) {
    return {
      kategorie: b?.kategorie ?? '', kanal: b?.kanal ?? '', aufsicht: b?.aufsicht ?? false, ursache: b?.ursache ?? '', ursacheNotiz: b?.ursacheNotiz ?? '',
      massnahme: b?.massnahme ?? '', betroffenId: b?.betroffenId ?? '', weg: 'POSTFACH', ergebnis: b?.loesung?.ergebnis ?? '', loesung: b?.loesung?.text ?? '', notiz: '',
    };
  }

  liste(art: keyof Beschwerdekataloge['kataloge']): [string, string][] {
    return Object.entries(this.k()?.kataloge?.[art] ?? {});
  }

  private async ausfuehren(aufruf: () => Promise<Vorgangsdetail>, erfolg: string) {
    this.f.set({});
    this.arbeitet.set(true);
    try {
      this.geaendert.emit(await aufruf());
      this.ui.erfolg(erfolg);
    } catch (e) {
      const x = fehlerAus(e);
      if (Object.keys(x.felder).length) this.f.set(x.felder);
      this.ui.fehler(x.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  angabenSpeichern() {
    const b = this.vorgang().beschwerde!;
    const d: Record<string, unknown> = {};
    if (this.e.kategorie && this.e.kategorie !== b.kategorie) d['kategorie'] = this.e.kategorie;
    if (this.e.kanal && this.e.kanal !== b.kanal) d['kanal'] = this.e.kanal;
    if (this.e.aufsicht !== b.aufsicht) d['aufsicht'] = this.e.aufsicht;
    if (this.e.ursache !== (b.ursache ?? '')) d['ursache'] = this.e.ursache;
    if (this.e.ursacheNotiz !== (b.ursacheNotiz ?? '')) d['ursacheNotiz'] = this.e.ursacheNotiz;
    if (this.e.massnahme !== (b.massnahme ?? '')) d['massnahme'] = this.e.massnahme;
    if (b.rechte.betroffen && this.e.betroffenId !== (b.betroffenId ?? '')) d['betroffenId'] = this.e.betroffenId;
    this.ausfuehren(() => this.api.aendern(this.vorgang().id, d), 'Beschwerdeangaben gespeichert');
  }

  bestaetigen() {
    this.ausfuehren(() => this.api.bestaetigen(this.vorgang().id, this.e.weg), 'Eingang bestätigt');
  }

  loesungSpeichern() {
    this.ausfuehren(() => this.api.loesung(this.vorgang().id, { ergebnis: this.e.ergebnis, text: this.e.loesung }), 'Lösung gespeichert');
  }

  weitergeben() {
    this.ausfuehren(() => this.api.weitergeben(this.vorgang().id, this.e.notiz), 'An die Teamleitung weitergegeben');
  }
}

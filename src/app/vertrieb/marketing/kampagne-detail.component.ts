import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { AKTION_TEXT, gruende, Kampagne, MARKETING_STIL, MarketingApi, Marketingkataloge, zielgruppeText } from './marketing-api.service';

/**
 * Eine Kampagne: Inhalt, Zielgruppe, Freigabe (Compliance), Versand und Erfolgsmessung. Die Auswertung erscheint erst ab 10
 * Empfängerinnen und Empfängern und nur zusammengefasst; Reaktionen einzelner Personen stehen nur in deren Kampagnenhistorie.
 */
@Component({
  selector: 'vs-kampagne-detail',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="klein"><a routerLink="/vertrieb/marketing"><vp-symbol name="chevron-left" [groesse]="14" /> Marketing</a></p>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (x(); as x) {
      <div class="vs-seitenkopf">
        <h1>{{ x.name }}</h1><span class="status {{ x.status }}" id="kd-status">{{ kat()?.status?.[x.status] ?? x.status }}</span>
        <div class="rechts">
          @if (mk()) {
            @if (x.status === 'ENTWURF' || x.status === 'ZURUECKGEGEBEN') {
              <a class="btn klein" [routerLink]="['/vertrieb/marketing/kampagnen', x.id, 'bearbeiten']">Bearbeiten</a>
              <button type="button" class="btn primaer klein" (click)="aktion('einreichung')" [disabled]="arbeitet()">Zur Freigabe einreichen</button>
            }
            @if (x.status === 'FREIGEGEBEN') { <button type="button" class="btn primaer klein" (click)="versenden()" [disabled]="arbeitet()"><vp-symbol name="send" [groesse]="14" /> Jetzt versenden</button> }
            @if (x.status !== 'VERSANDT' && x.status !== 'ABGEBROCHEN') { <button type="button" class="btn klein" (click)="abbrechen()" [disabled]="arbeitet()">Abbrechen</button> }
          }
        </div>
      </div>
      <p class="leise klein">{{ x.id }} · {{ kat()?.zwecke?.[x.zweck] }} · {{ kat()?.kanaele?.[x.kanal] }} · angelegt {{ x.angelegt.am | datum: true }} von {{ x.angelegt.name }}
        @if (x.geplantAm && x.status !== 'VERSANDT') { · Versand geplant am {{ x.geplantAm | datum }} }</p>

      @if (x.status === 'ZURUECKGEGEBEN' && x.rueckgabe) {
        <div class="hinweis warnung" role="note" id="kd-rueckgabe"><strong>Zurückgegeben von {{ x.rueckgabe.name }}</strong> ({{ x.rueckgabe.am | datum: true }}): {{ x.rueckgabe.grund }}</div>
      }
      @if (co() && x.status === 'EINGEREICHT') {
        <section class="vs-box pruefung" aria-labelledby="kd-pruefung">
          <h2 id="kd-pruefung">Freigabe durch Compliance</h2>
          <p class="klein">Prüfen Sie Inhalt, Zweck und Rechtsgrundlage: Werbung nur mit Einwilligung, Information ohne Werbung, keine irreführenden Aussagen.</p>
          <div class="feld"><label for="kd-text">Anmerkung bzw. Begründung der Rückgabe</label>
            <textarea id="kd-text" name="text" rows="2" [(ngModel)]="anmerkung" maxlength="500"></textarea></div>
          <div class="aktionen">
            <button type="button" class="btn primaer klein" (click)="aktion('freigabe', { text: anmerkung })" [disabled]="arbeitet()">Freigeben</button>
            <button type="button" class="btn klein" (click)="aktion('rueckgabe', { grund: anmerkung })" [disabled]="arbeitet()">Zurückgeben</button>
          </div>
        </section>
      }

      <div class="raster">
        <section class="vs-box" aria-labelledby="kd-inhalt">
          <h2 id="kd-inhalt">Inhalt</h2>
          @if (x.ziel) { <p class="klein"><strong>Ziel:</strong> {{ x.ziel }}</p> }
          <div class="nachricht" id="kd-nachricht">
            <p class="betreff">{{ x.betreff }}</p>
            <p class="text">{{ x.text }}</p>
            @if (x.zweck === 'BEFRAGUNG') { <p class="link">Befragung: „{{ x.frage }}“ (1–5 Sterne und Kommentar)</p> }
            @else if (x.linkZiel) { <p class="link">{{ x.linkText }} → {{ kat()?.linkziele?.[x.linkZiel] ?? x.linkZiel }}</p> }
            <p class="fuss">+ Hinweis zum Grund der Nachricht und Abmeldelink</p>
          </div>
          <p class="klein leise">Platzhalter wie {{ '{' }}vorname{{ '}' }} werden beim Versand je Person ersetzt. Zielaktion: {{ kat()?.zielaktionen?.[x.zielaktion] }}.</p>
        </section>
        <section class="vs-box" aria-labelledby="kd-zielgruppe">
          <h2 id="kd-zielgruppe">Zielgruppe</h2>
          <p>{{ zg() }}</p>
          @if (x.vorschau; as v) {
            <p id="kd-erreichbar"><strong>{{ v.erreichbar }}</strong> von {{ v.treffer }} Personen derzeit erreichbar</p>
            <ul class="gruende klein">@for (g of gruende(v.ausgeschlossen, kat()); track g[0]) { <li>{{ g[1] }} × {{ g[0] }}</li> }</ul>
          }
          @if (x.versand; as s) {
            <p id="kd-versand">Versandt am {{ s.am | datum: true }} an <strong>{{ s.empfaenger }}</strong> von {{ s.treffer }} Personen.</p>
            <ul class="gruende klein">@for (g of gruende(s.ausgeschlossen, kat()); track g[0]) { <li>{{ g[1] }} × {{ g[0] }}</li> }</ul>
          }
        </section>
      </div>

      @if (x.auswertung; as a) {
        <section class="vs-box" aria-labelledby="kd-auswertung">
          <h2 id="kd-auswertung">Erfolgsmessung</h2>
          @if (a.zuWenige) {
            <p class="hinweis-dv" id="kd-zuwenige">{{ a.empfaenger }} Empfänger/innen – ausgewertet wird erst ab {{ a.mindestens }}, damit keine Rückschlüsse auf einzelne
              Personen möglich sind.</p>
          } @else {
            <div class="kacheln" id="kd-kennzahlen">
              <div class="kachel"><p class="titel">Empfänger/innen</p><p class="wert">{{ a.empfaenger }}</p><p class="unter">{{ a.zugestellt }} zugestellt</p></div>
              <div class="kachel"><p class="titel">Klicks</p><p class="wert">{{ prozent(a.klickquote) }} %</p><p class="unter">{{ a.geklickt }} {{ a.geklickt === 1 ? 'Person' : 'Personen' }}</p></div>
              <div class="kachel"><p class="titel">Zielaktion</p><p class="wert">{{ prozent(a.zielquote) }} %</p><p class="unter">{{ a.zielaktionen }} · {{ kat()?.zielaktionen?.[x.zielaktion] }}</p></div>
              <div class="kachel"><p class="titel">Abmeldungen</p><p class="wert">{{ prozent(a.abmeldequote) }} %</p><p class="unter">{{ a.abmeldungen }} {{ a.abmeldungen === 1 ? 'Person' : 'Personen' }}</p></div>
            </div>
            @if (a.befragung; as b) {
              @if (b.zuWenige) { <p class="hinweis-dv">{{ b.antworten }} Antwort(en) – Verteilung ab {{ b.mindestens }} Antworten.</p> }
              @else {
                <h3 class="unter-t">Befragung: Ø {{ prozent(b.durchschnitt) }} von 5 Sternen ({{ b.antworten }} Antworten)</h3>
                <table class="tabelle vs-tabelle" id="kd-verteilung"><caption class="sr-only">Verteilung der Sterne</caption>
                  <thead><tr><th scope="col">Bewertung</th><th scope="col" class="zahl">Antworten</th></tr></thead>
                  <tbody>@for (n of b.verteilung ?? []; track $index) { <tr><th scope="row">{{ $index + 1 }} {{ $index === 0 ? 'Stern' : 'Sterne' }}</th><td class="zahl">{{ n }}</td></tr> }</tbody></table>
                @if (b.texte?.length) { <ul class="kommentare">@for (t of b.texte; track $index) { <li>„{{ t }}“</li> }</ul> }
              }
            }
            <p class="klein leise">Ohne Öffnungspixel: gemessen werden Zustellung, Klicks auf den Kampagnenlink, Abmeldungen und die Zielaktion.</p>
          }
        </section>
      }

      <section class="vs-box" aria-labelledby="kd-verlauf">
        <h2 id="kd-verlauf">Verlauf</h2>
        <ol class="verlauf" id="kd-verlaufliste">
          @for (v of x.verlauf; track $index) {
            <li><span class="nowrap">{{ v.am | datum: true }}</span> · <strong>{{ aktionText[v.aktion] ?? v.aktion }}</strong> · {{ v.von }}@if (v.text) { – {{ v.text }} }</li>
          }
        </ol>
      </section>
    } @else if (!fehler()) { <p class="leise" role="status">Kampagne wird geladen …</p> }
  `,
  styles: [VS_STIL, SERVICECENTER_STIL, MARKETING_STIL, `
    .vs-seitenkopf h1 + .status { margin-left: .25rem; }
    .pruefung { border-left: 4px solid #e3c26b; margin-bottom: .75rem; }
    .nachricht { border: 1px solid var(--vp-rand); border-radius: 8px; padding: .6rem .75rem; background: var(--vp-hintergrund); margin-bottom: .5rem; }
    .nachricht .betreff { font-weight: 700; margin: 0 0 .4rem; }
    .nachricht .text { white-space: pre-line; margin: 0 0 .4rem; }
    .nachricht .link { color: var(--vp-primaer-dunkel); font-weight: 600; margin: 0 0 .25rem; }
    .nachricht .fuss { font-size: .78rem; color: var(--vp-text-leise); margin: 0; }
    .gruende { margin: .25rem 0 0; padding-left: 1.1rem; }
    .verlauf { margin: 0; padding-left: 1.2rem; }
    .verlauf li { padding: .1rem 0; }
    .unter-t { font-size: .95rem; margin: .5rem 0 .25rem; }
    .kommentare { margin: .5rem 0; padding-left: 1.2rem; font-style: italic; }
  `],
})
export class KampagneDetailComponent implements OnInit {
  private api = inject(MarketingApi);
  private sitzung = inject(SitzungService);
  private ui = inject(UiService);

  readonly id = input.required<string>();
  readonly x = signal<Kampagne | null>(null);
  readonly kat = signal<Marketingkataloge | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly arbeitet = signal(false);
  readonly aktionText = AKTION_TEXT;
  readonly gruende = gruende;
  anmerkung = '';

  readonly mk = computed(() => this.sitzung.benutzer()?.rolle === 'MARKETING');
  readonly co = computed(() => this.sitzung.benutzer()?.rolle === 'COMPLIANCE');
  readonly zg = computed(() => { const x = this.x(); return x ? zielgruppeText(x.zielgruppe, this.kat()) : ''; });

  async ngOnInit() {
    try {
      const [k, x] = await Promise.all([this.api.kataloge(), this.api.kampagne(this.id())]);
      this.kat.set(k);
      this.x.set(x);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  prozent(n: number | undefined) { return (n ?? 0).toLocaleString('de-DE', { maximumFractionDigits: 1 }); }

  eintraege<T>(m: Record<string, T> | undefined | null): [string, T][] {
    return m ? Object.entries(m) : [];
  }

  async aktion(a: 'einreichung' | 'freigabe' | 'rueckgabe' | 'versand' | 'abbruch', body: object | null = null) {
    this.arbeitet.set(true);
    try {
      this.x.set(await this.api.aktion(this.id(), a, body));
      this.anmerkung = '';
      this.ui.erfolg({ einreichung: 'Kampagne zur Freigabe eingereicht.', freigabe: 'Kampagne freigegeben.', rueckgabe: 'Kampagne an das Marketing zurückgegeben.',
        versand: `Kampagne versandt an ${this.x()?.versand?.empfaenger ?? 0} Personen.`, abbruch: 'Kampagne abgebrochen.' }[a]);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async versenden() {
    const x = this.x();
    if (!x) return;
    const ok = await this.ui.bestaetigen('Kampagne jetzt versenden?',
      `„${x.name}“ geht an alle derzeit erreichbaren Personen (${x.vorschau?.erreichbar ?? 0}). Einwilligungen und Widersprüche werden jetzt erneut geprüft.`,
      { bestaetigen: 'Jetzt versenden' });
    if (ok) await this.aktion('versand');
  }

  async abbrechen() {
    const ok = await this.ui.bestaetigen('Kampagne abbrechen?', 'Die Kampagne wird nicht versandt; sie bleibt mit ihrem Verlauf erhalten.', { bestaetigen: 'Kampagne abbrechen', gefaehrlich: true });
    if (ok) await this.aktion('abbruch');
  }
}

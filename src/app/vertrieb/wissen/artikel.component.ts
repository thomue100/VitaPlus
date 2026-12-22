import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { WISSEN_STIL } from './wissen-stil';
import { Artikel, Sprachfassung, WissenApi, Wissenskataloge, ZUSTAND_TEXT } from './wissen-api.service';

/**
 * Ein Wissensartikel: angezeigte Fassung (maßgeblich oder per ?version=), Gültigkeit und Warnhinweise, regionale Hinweise (das
 * eigene Bundesland zuerst), Fassungsverlauf, Meldung „veraltet“. Die Redaktion steuert hier den Freigabeprozess (Vier-Augen-Prinzip),
 * bestätigt Überprüfungen, erledigt Meldungen und zieht Artikel zurück.
 */
@Component({
  selector: 'vs-wissensartikel',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="klein"><a routerLink="/vertrieb/wissen"><vp-symbol name="chevron-left" [groesse]="14" /> Zur Wissenssuche</a></p>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (a(); as a) {
      <div class="vs-seitenkopf">
        <span class="art">{{ a.artText }}</span>
        <h1>{{ a.fassung?.titel || '(ohne Titel)' }}</h1>
        <span class="leise klein">{{ a.id }}@if (a.fassung) { · Fassung {{ a.fassung.nr }} · {{ a.fassung.statusText }} }</span>
      </div>

      <div class="warnungen" aria-live="polite">
        @if (a.zurueckgezogen; as z) {
          <div class="hinweis fehler" role="note"><strong>Zurückgezogen</strong> am {{ z.am | datum }} von {{ z.von }}: {{ z.grund }}. Nicht mehr verwenden.</div>
        }
        @if (aeltere()) {
          <div class="hinweis warnung" role="note"><strong>Sie sehen Fassung {{ a.fassung?.nr }}</strong>@if (a.fassung?.status === 'ERSETZT' || (a.fassung?.gueltigBis && !a.angezeigtGilt)) { – diese Fassung gilt nicht mehr }.
            <a [routerLink]="[]" [queryParams]="{ version: null }">Zur maßgeblichen Fassung</a></div>
        } @else {
          @if (a.zustand === 'ABGELAUFEN') { <div class="hinweis warnung" role="note"><strong>Nicht mehr gültig</strong> – gilt nur bis {{ a.gueltigBis | datum }}. Inhalt nicht mehr verwenden.</div> }
          @if (a.zustand === 'GEPLANT') { <div class="hinweis info" role="note"><strong>Gilt erst ab {{ a.gueltigAb | datum }}.</strong></div> }
          @if (a.zustand === 'NICHT_FREIGEGEBEN') { <div class="hinweis info" role="note"><strong>Noch nicht freigegeben</strong> – nur für die Redaktion sichtbar.</div> }
          @if (a.neueFassungAb) { <div class="hinweis info" role="note">Ab {{ a.neueFassungAb | datum }} gilt eine neue Fassung.
            @if (geplant(); as g) { <a [routerLink]="[]" [queryParams]="{ version: g }">Fassung {{ g }} ansehen</a> }</div> }
        }
        @if (a.pruefungUeberfaellig && !a.zurueckgezogen) { <div class="hinweis warnung" role="note"><strong>Überprüfung überfällig</strong>@if (a.naechstePruefung) { (fällig seit {{ a.naechstePruefung | datum }}) } – Inhalt vor Verwendung bitte kritisch prüfen.</div> }
        @if (a.rechte.redaktion && a.offeneMeldungen) { <div class="hinweis warnung" role="note"><strong>{{ a.offeneMeldungen }} offene Meldung{{ a.offeneMeldungen === 1 ? '' : 'en' }}</strong> – siehe unten.</div> }
      </div>

      <div class="raster">
        <article class="vs-box inhalt" aria-labelledby="inhalt-titel">
          <h2 id="inhalt-titel" class="sr-only">Inhalt</h2>
          @if (a.fassung; as f) {
            @if (f.zusammenfassung) { <p class="zf">{{ f.zusammenfassung }}</p> }
            @if (hinweiseEigene().length) {
              <aside class="regional eigen" aria-label="Hinweis für Ihr Bundesland">
                @for (h of hinweiseEigene(); track h.region) { <p><strong>{{ regionText(h.region) }}:</strong> {{ h.text }}</p> }
              </aside>
            }
            @for (s of f.abschnitte; track $index) {
              <section><h3>{{ s.ueberschrift }}</h3><p class="text">{{ s.text }}</p></section>
            }
            @if (f.antwortbaustein) {
              <section class="baustein" aria-labelledby="wa-baustein-t"><h3 id="wa-baustein-t">Antwortbaustein für Versicherte</h3>
                <p class="text">{{ f.antwortbaustein }}</p>
                <p class="leise klein">Wird in KI-Antwortvorschlägen zu passenden Eingängen angeboten.</p>
                @if (f.antwortbausteinSprachen?.length) {
                  <details class="sprachen" id="wa-sprachen">
                    <summary>In weiteren Sprachen ({{ f.antwortbausteinSprachen!.length }}): {{ sprachnamen(f.antwortbausteinSprachen!) }}</summary>
                    @for (s of f.antwortbausteinSprachen; track s.sprache) {
                      <div class="sprachfassung">
                        <h4>{{ s.spracheText ?? s.sprache }}
                          @if (s.aktuell) { <span class="marke ok">geprüft</span> } @else if (s.geprueft) { <span class="marke alt">veraltet – deutscher Baustein geändert</span> }
                          @else { <span class="marke alt">Prüfung nicht bestätigt</span> }</h4>
                        <p class="text" [attr.lang]="s.sprache" [attr.dir]="s.sprache === 'ar' ? 'rtl' : null">{{ s.text }}</p>
                        <p class="leise klein">@if (s.bestaetigtVon) { Prüfung bestätigt von {{ s.bestaetigtVon }} am {{ s.bestaetigtAm | datum }}@if (s.vermerk) { · {{ s.vermerk }} } }</p>
                        @if (s.demoHinweis) { <p class="klein demo">{{ s.demoHinweis }}</p> }
                      </div>
                    }
                  </details>
                }</section>
            }
            @if (hinweiseAndere().length) {
              <details class="regional">
                <summary>Regionale Hinweise für weitere Bundesländer ({{ hinweiseAndere().length }})</summary>
                @for (h of hinweiseAndere(); track h.region) { <p><strong>{{ regionText(h.region) }}:</strong> {{ h.text }}</p> }
              </details>
            }
            <dl class="werte fuss">
              @if (f.fundstelle) { <dt>Fundstelle</dt><dd>{{ f.fundstelle }}</dd> }
              <dt>Gültig</dt><dd>ab {{ f.gueltigAb | datum }}{{ f.gueltigBis ? " bis " + (f.gueltigBis | datum) : ", unbefristet" }}</dd>
              <dt>Gilt für</dt><dd>@if (f.regionen.length) { {{ regionenText(f.regionen) }} } @else { bundesweit }@if (f.rollen.length) { · nur {{ rollenText(f.rollen) }} }</dd>
              @if (f.schlagwoerter.length) { <dt>Schlagwörter</dt><dd>{{ f.schlagwoerter.join(', ') }}</dd> }
              @if (bezuegeText(); as b) { <dt>Passt zu</dt><dd>{{ b }}</dd> }
              @if (f.freigegeben; as fr) { <dt>Freigegeben</dt><dd>{{ fr.am | datum }} von {{ fr.von }}</dd> }
              <dt>Verfasst</dt><dd>{{ f.autor }}@if (f.bearbeitet?.length) { · bearbeitet von {{ f.bearbeitet!.join(', ') }} }</dd>
              @if (f.aenderungsgrund) { <dt>Änderungsgrund</dt><dd>{{ f.aenderungsgrund }}</dd> }
            </dl>
            @if (f.rueckmeldungen?.length) {
              <h3>Rückgaben der Freigabe</h3>
              <ul class="liste">@for (r of f.rueckmeldungen; track $index) { <li>{{ r.am | datum: true }} · {{ r.von }}: {{ r.text }}</li> }</ul>
            }
          } @else { <p class="leise">Keine Fassung vorhanden.</p> }
        </article>

        <div class="seite">
          @if (a.rechte.redaktion) {
            <section class="vs-box formular-dicht" aria-labelledby="red-titel">
              <h2 id="red-titel">Redaktion</h2>
              @if (a.offeneFassung; as o) {
                <p class="klein">Fassung {{ o.nr }}: <strong>{{ o.statusText }}</strong> ({{ o.autor }})
                  @if (a.fassung?.nr !== o.nr) { · <a [routerLink]="[]" [queryParams]="{ version: o.nr }">ansehen</a> }</p>
              }
              <div class="knoepfe">
                @if (a.rechte.neueFassung) { <button type="button" class="btn klein primaer" (click)="neueFassung()" [disabled]="arbeitet()"><vp-symbol name="plus" [groesse]="15" /> Neue Fassung</button> }
                @if (a.rechte.bearbeiten) { <a class="btn klein primaer" [routerLink]="['/vertrieb/wissen', a.id, 'entwurf']"><vp-symbol name="file-text" [groesse]="15" /> Entwurf bearbeiten</a> }
                @if (a.rechte.einreichen) { <button type="button" class="btn klein" (click)="ausfuehren('einreichung', {}, 'Zur Freigabe eingereicht')" [disabled]="arbeitet()">Zur Freigabe einreichen</button> }
                @if (a.rechte.verwerfen) { <button type="button" class="btn klein gefahr" (click)="verwerfen()" [disabled]="arbeitet()">Entwurf verwerfen</button> }
                @if (a.rechte.freigeben) { <button type="button" class="btn klein primaer" (click)="ausfuehren('freigabe', {}, 'Fassung freigegeben')" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Freigeben</button> }
              </div>
              @if (a.rechte.vierAugen) { <p class="klein warn-t">Vier-Augen-Prinzip: Sie haben diese Fassung bearbeitet und können sie nicht selbst freigeben.</p> }
              @if (a.rechte.zurueckweisen) {
                <div class="feld"><label for="ar-rueck">Begründung der Rückgabe</label>
                  <textarea id="ar-rueck" rows="2" [(ngModel)]="eingabe.rueckgabe" [attr.aria-invalid]="!!f().begruendung && aktionFeld() === 'rueckgabe'"></textarea>
                  @if (f().begruendung && aktionFeld() === 'rueckgabe') { <span class="feldfehler">{{ f().begruendung }}</span> }</div>
                <button type="button" class="btn klein" (click)="ausfuehren('rueckgabe', { begruendung: eingabe.rueckgabe }, 'Zur Überarbeitung zurückgegeben')" [disabled]="arbeitet()">Zurückgeben</button>
              }
              @if (a.rechte.pruefen) {
                <h3>Überprüfung</h3>
                <p class="klein leise">@if (a.letztePruefung; as p) { Zuletzt {{ p.am | datum }} von {{ p.von }} ({{ p.anlass }}). }
                  @if (a.naechstePruefung) { Nächste fällig {{ a.naechstePruefung | datum }}. }</p>
                <div class="feld"><label for="ar-pruef">Vermerk (optional)</label><input id="ar-pruef" [(ngModel)]="eingabe.pruefung" /></div>
                <button type="button" class="btn klein" (click)="ausfuehren('pruefung', { vermerk: eingabe.pruefung }, 'Überprüfung bestätigt')" [disabled]="arbeitet()">Inhalt ist aktuell</button>
              }
              @if (a.rechte.zurueckziehen) {
                <h3>Zurückziehen</h3>
                <div class="feld"><label for="ar-zurueck">Begründung</label>
                  <textarea id="ar-zurueck" rows="2" [(ngModel)]="eingabe.zurueckziehen" [attr.aria-invalid]="!!f().begruendung && aktionFeld() === 'zurueckziehen'"></textarea>
                  @if (f().begruendung && aktionFeld() === 'zurueckziehen') { <span class="feldfehler">{{ f().begruendung }}</span> }</div>
                <button type="button" class="btn klein gefahr" (click)="zurueckziehen()" [disabled]="arbeitet()">Artikel zurückziehen</button>
              }
              @if (a.rechte.reaktivieren) { <button type="button" class="btn klein" (click)="ausfuehren('reaktivieren', {}, 'Artikel wieder veröffentlicht')" [disabled]="arbeitet()">Wieder veröffentlichen</button> }
            </section>
          }

          <section class="vs-box" aria-labelledby="ver-titel">
            <h2 id="ver-titel">Fassungen</h2>
            <ol class="liste fassungen" reversed>
              @for (v of a.versionen; track v.nr) {
                <li [class.aktiv]="v.nr === a.fassung?.nr">
                  <a [routerLink]="[]" [queryParams]="{ version: v.nr === massgeblichNr() ? null : v.nr }" [attr.aria-current]="v.nr === a.fassung?.nr ? 'true' : null">Fassung {{ v.nr }}</a>
                  <span class="klein">@if (v.gilt) { <span class="gut">gilt</span> · } {{ v.statusText }} · ab {{ v.gueltigAb | datum }}@if (v.gueltigBis) { bis {{ v.gueltigBis | datum }} }</span>
                  @if (v.aenderungsgrund) { <span class="klein leise">{{ v.aenderungsgrund }}</span> }
                </li>
              }
            </ol>
          </section>

          @if (a.meldungen.length || a.rechte.melden) {
            <section class="vs-box formular-dicht" aria-labelledby="mel-titel">
              <h2 id="mel-titel">{{ a.rechte.redaktion ? 'Meldungen' : 'Veraltet oder fehlerhaft?' }}</h2>
              <ul class="liste">
                @for (m of a.meldungen; track m.id) {
                  <li [class.offen]="m.offen">
                    <span class="klein">{{ m.am | datum: true }} · {{ m.von }} · Fassung {{ m.fassung }} · {{ m.offen ? 'offen' : 'erledigt' }}</span>
                    <span>{{ m.text }}</span>
                    @if (m.erledigt; as e) { <span class="klein leise">Erledigt {{ e.am | datum }} von {{ e.von }}: {{ e.vermerk }}</span> }
                    @if (m.offen && a.rechte.redaktion) {
                      <div class="feld"><label [for]="'ar-erl-' + m.id">Vermerk zur Erledigung</label><input [id]="'ar-erl-' + m.id" [(ngModel)]="vermerke[m.id]" /></div>
                      <button type="button" class="btn klein" (click)="erledigen(m.id)" [disabled]="arbeitet()">Meldung erledigt</button>
                    }
                  </li>
                }
              </ul>
              @if (a.rechte.melden) {
                <div class="feld"><label for="ar-meld">Was stimmt nicht mehr?</label>
                  <textarea id="ar-meld" rows="2" [(ngModel)]="eingabe.meldung" [attr.aria-invalid]="!!f().text"></textarea>
                  @if (f().text) { <span class="feldfehler">{{ f().text }}</span> }</div>
                <button type="button" class="btn klein" (click)="ausfuehren('meldungen', { text: eingabe.meldung }, 'Danke – die Redaktion ist informiert')" [disabled]="arbeitet()"><vp-symbol name="triangle-alert" [groesse]="15" /> An die Redaktion melden</button>
              }
            </section>
          }

          @if (a.verlauf?.length) {
            <details class="vs-box">
              <summary><strong>Verlauf</strong> ({{ a.verlauf!.length }})</summary>
              <ul class="liste">@for (v of verlaufNeu(); track $index) { <li><span class="klein leise">{{ v.zeitpunkt | datum: true }} · {{ v.von }}</span> {{ v.text }}</li> }</ul>
            </details>
          }
        </div>
      </div>
    } @else if (!fehler()) { <p class="leise" role="status">Artikel wird geladen …</p> }
  `,
  styles: [VS_STIL, VORGANG_STIL, WISSEN_STIL, `
    .baustein { border-left: 3px solid var(--vp-primaer, #0b6b5d); padding-left: .7rem; margin: .8rem 0; }
    .sprachen summary { cursor: pointer; font-size: .9rem; }
    .sprachfassung { border-top: 1px dashed var(--vp-rand); padding-top: .4rem; margin-top: .4rem; }
    .sprachfassung h4 { margin: 0 0 .2rem; font-size: .9rem; display: flex; gap: .5rem; align-items: center; flex-wrap: wrap; }
    .marke { font-size: .75rem; font-weight: 600; padding: .05rem .4rem; border-radius: 999px; }
    .marke.ok { background: var(--vp-erfolg-hell); color: var(--vp-text); }
    .marke.alt { background: var(--vp-warnung-hell); color: var(--vp-text); }
    .demo { font-style: italic; color: var(--vp-text-leise); }
    .vs-seitenkopf h1 { flex: 0 1 auto; }
    .warnungen { display: grid; gap: .4rem; margin-bottom: .6rem; }
    .warnungen:empty { display: none; }
    .raster { display: grid; grid-template-columns: minmax(0, 1fr) 21rem; gap: .75rem; align-items: start; }
    @media (max-width: 1100px) { .raster { grid-template-columns: 1fr; } }
    .seite { display: grid; gap: .75rem; }
    .inhalt .zf { font-size: 1rem; font-weight: 500; margin-top: 0; }
    .inhalt section h3 { font-size: 1rem; margin: 1rem 0 .3rem; }
    .inhalt .text { white-space: pre-line; margin: 0; line-height: 1.55; max-width: 75ch; }
    .regional { border-left: 3px solid var(--vp-primaer); background: var(--vp-primaer-hell); padding: .4rem .7rem; margin: .6rem 0; border-radius: var(--vp-radius-klein); }
    .regional p { margin: .25rem 0; }
    details.regional { background: transparent; }
    .fuss { margin-top: 1rem; padding-top: .6rem; border-top: 1px solid var(--vp-rand); }
    .liste { list-style: none; margin: 0; padding: 0; }
    .liste li { display: flex; flex-direction: column; gap: .1rem; padding: .35rem 0; border-bottom: 1px solid var(--vp-rand); }
    .liste li:last-child { border-bottom: none; }
    .liste li.offen { box-shadow: inset 3px 0 0 var(--vp-warnung, #b7791f); padding-left: .45rem; }
    .fassungen li.aktiv a { font-weight: 700; }
    .feldfehler { color: var(--vp-fehler); font-size: .8rem; }
    .knoepfe { margin-bottom: .4rem; }
  `],
})
export class ArtikelComponent implements OnInit {
  private api = inject(WissenApi);
  private ui = inject(UiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly zustandText = ZUSTAND_TEXT;

  private id = '';
  private readonly version = signal<number | undefined>(undefined);
  readonly a = signal<Artikel | null>(null);
  readonly katalog = signal<Wissenskataloge | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly arbeitet = signal(false);
  /** Feldfehler der letzten Aktion und deren Name (dieselben Feldnamen kommen in mehreren Formularen vor) */
  readonly f = signal<Record<string, string>>({});
  readonly aktionFeld = signal('');
  eingabe = { rueckgabe: '', pruefung: '', zurueckziehen: '', meldung: '' };
  vermerke: Record<string, string> = {};

  /** Nummer der maßgeblichen (gültigen oder zuletzt gültigen) Fassung: die erste freigegebene, die heute gilt, sonst die angezeigte ohne ?version */
  readonly massgeblichNr = signal<number | null>(null);
  readonly aeltere = computed(() => !!this.version() && this.a()?.fassung?.nr !== this.massgeblichNr() && this.a()?.fassung?.status !== 'ENTWURF'
    && this.a()?.fassung?.status !== 'ZUR_FREIGABE');
  readonly geplant = computed(() => this.a()?.versionen.find(v => v.status === 'FREIGEGEBEN' && !v.gilt && v.gueltigAb > (this.a()?.gueltigAb ?? ''))?.nr ?? null);
  readonly hinweiseEigene = computed(() => (this.a()?.fassung?.regionaleHinweise ?? []).filter(h => h.region === this.katalog()?.eigeneRegion));
  readonly hinweiseAndere = computed(() => (this.a()?.fassung?.regionaleHinweise ?? []).filter(h => h.region !== this.katalog()?.eigeneRegion));
  readonly verlaufNeu = computed(() => [...(this.a()?.verlauf ?? [])].reverse());
  readonly bezuegeText = computed(() => {
    const b = this.a()?.fassung?.bezuege, k = this.katalog();
    if (!b || !k) return '';
    return [...b.vorgangsarten.map(x => 'Vorgang ' + (k.vorgangsarten[x] ?? x)), ...b.anliegen.map(x => 'Anliegen ' + (k.anliegen[x] ?? x))].join(', ');
  });

  ngOnInit() {
    this.api.kataloge().then(k => this.katalog.set(k)).catch(() => undefined);
    this.route.paramMap.subscribe(p => {
      this.id = p.get('id') ?? '';
      this.massgeblichNr.set(null);
      this.laden();
    });
    this.route.queryParamMap.subscribe(p => {
      const v = Number(p.get('version'));
      const neu = Number.isInteger(v) && v > 0 ? v : undefined;
      if (neu !== this.version()) {
        this.version.set(neu);
        if (this.id) this.laden();
      }
    });
  }

  async laden() {
    this.fehler.set(null);
    try {
      const a = await this.api.artikel(this.id, this.version());
      if (this.massgeblichNr() === null) this.massgeblichNr.set(this.version() ? (await this.api.artikel(this.id)).fassung?.nr ?? null : a.fassung?.nr ?? null);
      this.a.set(a);
    } catch (e) {
      this.a.set(null);
      this.fehler.set(fehlerAus(e).text);
    }
  }

  sprachnamen(l: Sprachfassung[]) {
    return l.map(s => s.spracheText ?? s.sprache).join(", ");
  }

  regionText(r: string) {
    return this.katalog()?.regionen[r] ?? r;
  }

  regionenText(r: string[]) {
    return r.map(x => this.regionText(x)).join(', ');
  }

  rollenText(r: string[]) {
    const k = this.katalog()?.rollen ?? {};
    return r.map(x => k[x] ?? x).join(', ');
  }

  /** Führt eine Aktion aus; Feldfehler erscheinen am Feld, sonst als Hinweis. Danach gilt wieder die maßgebliche Fassung. */
  async ausfuehren(pfad: 'einreichung' | 'freigabe' | 'rueckgabe' | 'pruefung' | 'zurueckziehen' | 'reaktivieren' | 'meldungen', d: object, erfolg: string) {
    await this.mit(pfad, () => this.api.aktion(this.id, pfad, d), erfolg);
  }

  private async mit(name: string, aufruf: () => Promise<Artikel>, erfolg: string) {
    this.f.set({});
    this.aktionFeld.set(name);
    this.arbeitet.set(true);
    try {
      await aufruf();
      this.eingabe = { rueckgabe: '', pruefung: '', zurueckziehen: '', meldung: '' };
      this.vermerke = {};
      this.zurMassgeblichen();
      await this.laden();
      this.ui.erfolg(erfolg);
    } catch (e) {
      const x = fehlerAus(e);
      if (Object.keys(x.felder).length) this.f.set(x.felder);
      this.ui.fehler(x.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  /** Nach einer Aktion: wieder die maßgebliche Fassung anzeigen (sie kann sich geändert haben). */
  private zurMassgeblichen() {
    this.massgeblichNr.set(null);
    if (this.version()) {
      this.version.set(undefined);
      this.router.navigate([], { queryParams: { version: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }
  }

  async neueFassung() {
    this.arbeitet.set(true);
    try {
      await this.api.neueFassung(this.id);
      this.router.navigate(['/vertrieb/wissen', this.id, 'entwurf']);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async verwerfen() {
    const nr = this.a()?.offeneFassung?.nr;
    if (!await this.ui.bestaetigen('Entwurf verwerfen?', `Der Entwurf (Fassung ${nr}) wird gelöscht. Das lässt sich nicht rückgängig machen.`,
      { bestaetigen: 'Verwerfen', gefaehrlich: true })) return;
    this.arbeitet.set(true);
    try {
      const a = await this.api.verwerfen(this.id);
      this.ui.erfolg('Entwurf verworfen');
      if (a.geloescht) {
        this.router.navigate(['/vertrieb/wissen'], { queryParams: { ansicht: 'ENTWUERFE' } });
        return;
      }
      this.zurMassgeblichen();
      await this.laden();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async zurueckziehen() {
    if (!this.eingabe.zurueckziehen.trim()) {
      this.aktionFeld.set('zurueckziehen');
      this.f.set({ begruendung: 'Bitte begründen Sie, warum der Artikel zurückgezogen wird.' });
      return;
    }
    if (!await this.ui.bestaetigen('Artikel zurückziehen?', 'Der Artikel ist danach für niemanden außer der Redaktion mehr sichtbar.',
      { bestaetigen: 'Zurückziehen', gefaehrlich: true })) return;
    await this.ausfuehren('zurueckziehen', { begruendung: this.eingabe.zurueckziehen }, 'Artikel zurückgezogen');
  }

  async erledigen(mid: string) {
    await this.mit('erledigt', () => this.api.meldungErledigen(this.id, mid, this.vermerke[mid] ?? ''), 'Meldung erledigt');
  }
}

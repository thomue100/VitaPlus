import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HatUngespeicherteAenderungen } from '../../core/services/guards';
import { UiService } from '../../core/services/ui.service';
import { heuteIso } from '../../core/util/datum';
import { SymbolComponent } from '../../shared/symbol.component';
import { DatumPipe } from '../../shared/pipes';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Fassungsinhalt, leererInhalt, WissenApi, Wissenskataloge } from './wissen-api.service';

/**
 * Artikel anlegen (/vertrieb/wissen/neu) oder den offenen Entwurf bearbeiten (/vertrieb/wissen/:id/entwurf). Ein Entwurf darf
 * unvollständig gespeichert werden (nur der Titel ist Pflicht); vollständig geprüft wird beim Einreichen zur Freigabe.
 */
@Component({
  selector: 'vs-wissensartikel-editor',
  imports: [FormsModule, RouterLink, SymbolComponent, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="klein"><a [routerLink]="zurueck()"><vp-symbol name="chevron-left" [groesse]="14" /> {{ id ? 'Zum Artikel' : 'Zur Wissenssuche' }}</a></p>
    <div class="vs-seitenkopf">
      <h1>{{ id ? 'Entwurf bearbeiten' : 'Neuer Wissensartikel' }}</h1>
      @if (id) { <span class="leise klein">{{ id }} · Fassung {{ nr() }}@if (nr() > 1) { (Grundlage Fassung {{ basis() }}) }</span> }
    </div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (bereit()) {
      <form class="vs-box formular-dicht editor" (submit)="$event.preventDefault(); speichern(false)" aria-label="Wissensartikel" novalidate (input)="geaendert = true" (change)="geaendert = true">
        <div class="zwei">
          <div class="feld"><label for="we-art">Art <span aria-hidden="true">*</span></label>
            @if (id) { <input id="we-art" [value]="katalog()?.arten?.[art] ?? art" disabled /> }
            @else {
              <select id="we-art" name="art" [(ngModel)]="art" [attr.aria-invalid]="f()['art'] ? true : null">
                <option value="">Bitte wählen</option>
                @for (a of artenListe(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }
              </select>
              @if (f()['art']) { <span class="feldfehler">{{ f()['art'] }}</span> }
            }
          </div>
          <div class="feld"><label for="we-fund">Fundstelle @if (art === 'RECHT') { <span aria-hidden="true">*</span> }</label>
            <input id="we-fund" name="fundstelle" [(ngModel)]="d.fundstelle" [maxlength]="g()?.fundstelle ?? 300" placeholder="z. B. § 45 Abs. 2 SGB V"
              [attr.aria-invalid]="f()['fundstelle'] ? true : null" aria-describedby="we-fund-h" />
            <span id="we-fund-h" class="klein leise">Bei rechtlichen Grundlagen Pflicht beim Einreichen.</span>
            @if (f()['fundstelle']) { <span class="feldfehler">{{ f()['fundstelle'] }}</span> }</div>
        </div>
        <div class="feld"><label for="we-titel">Titel <span aria-hidden="true">*</span></label>
          <input id="we-titel" name="titel" [(ngModel)]="d.titel" [maxlength]="g()?.titel ?? 150" [attr.aria-invalid]="f()['titel'] ? true : null" />
          @if (f()['titel']) { <span class="feldfehler">{{ f()['titel'] }}</span> }</div>
        <div class="feld"><label for="we-zf">Zusammenfassung</label>
          <textarea id="we-zf" name="zusammenfassung" rows="2" [(ngModel)]="d.zusammenfassung" [maxlength]="g()?.zusammenfassung ?? 500"></textarea></div>

        <fieldset>
          <legend>Abschnitte</legend>
          @if (f()['abschnitte']) { <span class="feldfehler">{{ f()['abschnitte'] }}</span> }
          @for (s of d.abschnitte; track $index; let i = $index) {
            <div class="abschnitt">
              <div class="feld"><label [for]="'we-u-' + i">Überschrift {{ i + 1 }}</label>
                <input [id]="'we-u-' + i" [name]="'u' + i" [(ngModel)]="s.ueberschrift" [maxlength]="g()?.ueberschrift ?? 120" /></div>
              <div class="feld"><label [for]="'we-t-' + i">Text {{ i + 1 }}</label>
                <textarea [id]="'we-t-' + i" [name]="'t' + i" rows="4" [(ngModel)]="s.text" [maxlength]="g()?.abschnitt ?? 4000"
                  [attr.aria-invalid]="f()['abschnitte.' + i + '.text'] ? true : null"></textarea>
                @if (f()['abschnitte.' + i + '.text']) { <span class="feldfehler">{{ f()['abschnitte.' + i + '.text'] }}</span> }</div>
              <div class="knoepfe">
                <button type="button" class="btn klein" (click)="verschieben(i, -1)" [disabled]="i === 0" [attr.aria-label]="'Abschnitt ' + (i + 1) + ' nach oben'"><span aria-hidden="true">↑</span></button>
                <button type="button" class="btn klein" (click)="verschieben(i, 1)" [disabled]="i === d.abschnitte.length - 1" [attr.aria-label]="'Abschnitt ' + (i + 1) + ' nach unten'"><span aria-hidden="true">↓</span></button>
                <button type="button" class="btn klein" (click)="abschnittEntfernen(i)" [attr.aria-label]="'Abschnitt ' + (i + 1) + ' entfernen'"><vp-symbol name="trash-2" [groesse]="14" /> Entfernen</button>
              </div>
            </div>
          }
          @if (d.abschnitte.length < (g()?.abschnitte ?? 20)) {
            <button type="button" class="btn klein" (click)="abschnittHinzu()"><vp-symbol name="plus" [groesse]="14" /> Abschnitt hinzufügen</button>
          }
        </fieldset>

        <div class="feld"><label for="we-ab-baustein">Antwortbaustein für Versicherte (optional)</label>
          <textarea id="we-ab-baustein" name="antwortbaustein" rows="4" [(ngModel)]="d.antwortbaustein" [maxlength]="g()?.antwortbaustein ?? 1500"
            aria-describedby="we-ab-baustein-h" [attr.aria-invalid]="f()['antwortbaustein'] ? true : null"></textarea>
          <span id="we-ab-baustein-h" class="klein leise">Verständlicher Text für Antworten an Versicherte, ohne Anrede, Gruß und Platzhalter. Die KI schlägt ihn bei passenden
            Eingängen vor (nicht bei Leistungsanliegen); er gilt erst nach der Freigabe der Fassung. Interne Hinweise gehören in die Abschnitte.</span>
          @if (f()['antwortbaustein']) { <span class="feldfehler">{{ f()['antwortbaustein'] }}</span> }</div>

        <fieldset aria-describedby="we-sp-h">
          <legend>Antwortbaustein in weiteren Sprachen</legend>
          <p id="we-sp-h" class="klein leise">Nur Übersetzungen eintragen, die der Übersetzungsdienst geprüft hat – keine maschinellen Übersetzungen. Die KI bietet eine Fassung
            bei Eingängen in dieser Sprache an, wenn die Prüfung bestätigt ist und zum freigegebenen deutschen Baustein passt; darunter steht immer die deutsche Fassung.</p>
          @if (f()['antwortbausteinSprachen']) { <span class="feldfehler">{{ f()['antwortbausteinSprachen'] }}</span> }
          @for (s of sprachfassungen(); track $index; let i = $index) {
            <div class="sprachfassung">
              <div class="zwei">
                <div class="feld"><label [for]="'we-sp-' + i">Sprache</label>
                  <select [id]="'we-sp-' + i" [name]="'sp' + i" [(ngModel)]="s.sprache" [attr.aria-invalid]="f()['antwortbausteinSprachen.' + i + '.sprache'] ? true : null">
                    <option value="">Bitte wählen</option>
                    @for (l of sprachenListe(); track l[0]) { <option [value]="l[0]" [disabled]="belegt(l[0], i)">{{ l[1] }}</option> }
                  </select>
                  @if (f()['antwortbausteinSprachen.' + i + '.sprache']) { <span class="feldfehler">{{ f()['antwortbausteinSprachen.' + i + '.sprache'] }}</span> }</div>
                <div class="feld"><label [for]="'we-spv-' + i">Prüfvermerk (optional)</label>
                  <input [id]="'we-spv-' + i" [name]="'spv' + i" [(ngModel)]="s.vermerk" [maxlength]="g()?.pruefvermerk ?? 200" placeholder="z. B. Übersetzungsbüro, Auftragsnummer" /></div>
              </div>
              <div class="feld"><label [for]="'we-spt-' + i">Text{{ s.sprache ? ' (' + (katalog()?.bausteinSprachen?.[s.sprache] ?? s.sprache) + ')' : '' }}</label>
                <textarea [id]="'we-spt-' + i" [name]="'spt' + i" rows="4" [(ngModel)]="s.text" [maxlength]="g()?.antwortbaustein ?? 1500"
                  [attr.lang]="s.sprache || null" [attr.dir]="s.sprache === 'ar' ? 'rtl' : null" [attr.aria-invalid]="f()['antwortbausteinSprachen.' + i + '.text'] ? true : null"></textarea>
                @if (f()['antwortbausteinSprachen.' + i + '.text']) { <span class="feldfehler">{{ f()['antwortbausteinSprachen.' + i + '.text'] }}</span> }</div>
              @if (s.demoHinweis) { <p class="klein hinweis-demo">{{ s.demoHinweis }}</p> }
              @if (s.geprueft && s.aktuell === false) {
                <p class="klein warnung" role="note">Veraltet: Der deutsche Baustein wurde seit der Prüfung geändert. Lassen Sie die Fassung erneut prüfen.</p>
                <label class="check"><input type="checkbox" [id]="'we-spe-' + i" [(ngModel)]="s.erneutBestaetigen" [name]="'spe' + i" />
                  Der Übersetzungsdienst hat die Fassung für den geänderten deutschen Baustein geprüft</label>
              }
              <label class="check"><input type="checkbox" [id]="'we-spg-' + i" [(ngModel)]="s.geprueft" [name]="'spg' + i"
                [attr.aria-invalid]="f()['antwortbausteinSprachen.' + i + '.geprueft'] ? true : null" />
                Vom Übersetzungsdienst geprüft@if (s.bestaetigtVon) { <span class="leise"> · bestätigt von {{ s.bestaetigtVon }} am {{ s.bestaetigtAm | datum }}</span> }</label>
              @if (f()['antwortbausteinSprachen.' + i + '.geprueft']) { <span class="feldfehler">{{ f()['antwortbausteinSprachen.' + i + '.geprueft'] }}</span> }
              <div class="knoepfe"><button type="button" class="btn klein" (click)="sprachfassungEntfernen(i)" [attr.aria-label]="'Sprachfassung ' + (i + 1) + ' entfernen'">
                <vp-symbol name="trash-2" [groesse]="14" /> Entfernen</button></div>
            </div>
          }
          @if (sprachfassungen().length < sprachenListe().length) {
            <button type="button" class="btn klein" id="we-sp-neu" (click)="sprachfassungHinzu()" [disabled]="!d.antwortbaustein?.trim()">
              <vp-symbol name="plus" [groesse]="14" /> Sprache hinzufügen</button>
            @if (!d.antwortbaustein?.trim()) { <span class="klein leise"> Erst den deutschen Antwortbaustein eintragen.</span> }
          }
        </fieldset>

        <div class="feld"><label for="we-sw">Schlagwörter</label>
          <input id="we-sw" name="schlagwoerter" [(ngModel)]="schlagwoerter" aria-describedby="we-sw-h" [attr.aria-invalid]="f()['schlagwoerter'] ? true : null" />
          <span id="we-sw-h" class="klein leise">Durch Komma getrennt, höchstens {{ g()?.schlagwoerter ?? 15 }}. Sie verbessern die Suche.</span>
          @if (f()['schlagwoerter']) { <span class="feldfehler">{{ f()['schlagwoerter'] }}</span> }</div>

        <div class="zwei">
          <fieldset>
            <legend>Gilt für Bundesländer</legend>
            <p class="klein leise">Keine Auswahl: bundesweit.</p>
            <div class="auswahl">
              @for (r of regionenListe(); track r[0]) {
                <label class="check"><input type="checkbox" [checked]="d.regionen.includes(r[0])" (change)="umschalten(d.regionen, r[0])" /> {{ r[1] }}</label>
              }
            </div>
          </fieldset>
          <fieldset>
            <legend>Sichtbar für Rollen</legend>
            <p class="klein leise">Keine Auswahl: alle Rollen mit Zugriff auf das Wissensmanagement.</p>
            <div class="auswahl">
              @for (r of rollenListe(); track r[0]) {
                <label class="check"><input type="checkbox" [checked]="d.rollen.includes(r[0])" (change)="umschalten(d.rollen, r[0])" /> {{ r[1] }}</label>
              }
            </div>
          </fieldset>
        </div>

        <fieldset>
          <legend>Regionale Hinweise</legend>
          <p class="klein leise">Ergänzungen für einzelne Bundesländer, z. B. Feiertage. Wer in diesem Bundesland arbeitet, sieht den Hinweis oben im Artikel.</p>
          @for (h of d.regionaleHinweise; track $index; let i = $index) {
            <div class="hinweiszeile">
              <div class="feld"><label [for]="'we-hr-' + i">Bundesland</label>
                <select [id]="'we-hr-' + i" [name]="'hr' + i" [(ngModel)]="h.region" [attr.aria-invalid]="f()['regionaleHinweise.' + i + '.region'] ? true : null">
                  <option value="">Bitte wählen</option>
                  @for (r of regionenListe(); track r[0]) { <option [value]="r[0]">{{ r[1] }}</option> }
                </select>
                @if (f()['regionaleHinweise.' + i + '.region']) { <span class="feldfehler">{{ f()['regionaleHinweise.' + i + '.region'] }}</span> }</div>
              <div class="feld breit"><label [for]="'we-ht-' + i">Hinweis</label>
                <input [id]="'we-ht-' + i" [name]="'ht' + i" [(ngModel)]="h.text" [maxlength]="g()?.hinweis ?? 1000" [attr.aria-invalid]="f()['regionaleHinweise.' + i + '.text'] ? true : null" />
                @if (f()['regionaleHinweise.' + i + '.text']) { <span class="feldfehler">{{ f()['regionaleHinweise.' + i + '.text'] }}</span> }</div>
              <button type="button" class="btn klein" (click)="d.regionaleHinweise.splice(i, 1); geaendert = true" [attr.aria-label]="'Hinweis ' + (i + 1) + ' entfernen'"><vp-symbol name="trash-2" [groesse]="14" /></button>
            </div>
          }
          <button type="button" class="btn klein" (click)="d.regionaleHinweise.push({ region: '', text: '' }); geaendert = true"><vp-symbol name="plus" [groesse]="14" /> Hinweis hinzufügen</button>
        </fieldset>

        <fieldset>
          <legend>Passt zu</legend>
          <p class="klein leise">Der Artikel wird in Vorgängen dieser Arten und bei Kontakten mit diesen Anliegen vorgeschlagen.</p>
          @if (f()['bezuege']) { <span class="feldfehler">{{ f()['bezuege'] }}</span> }
          <div class="zwei">
            <div><h3>Vorgangsarten</h3><div class="auswahl">
              @for (v of vorgangsartenListe(); track v[0]) {
                <label class="check"><input type="checkbox" [checked]="d.bezuege.vorgangsarten.includes(v[0])" (change)="umschalten(d.bezuege.vorgangsarten, v[0])" /> {{ v[1] }}</label>
              }</div></div>
            <div><h3>Anliegen</h3><div class="auswahl">
              @for (v of anliegenListe(); track v[0]) {
                <label class="check"><input type="checkbox" [checked]="d.bezuege.anliegen.includes(v[0])" (change)="umschalten(d.bezuege.anliegen, v[0])" /> {{ v[1] }}</label>
              }</div></div>
          </div>
        </fieldset>

        <div class="drei">
          <div class="feld"><label for="we-ab">Gültig ab <span aria-hidden="true">*</span></label>
            <input id="we-ab" name="gueltigAb" type="date" [(ngModel)]="d.gueltigAb" [attr.aria-invalid]="f()['gueltigAb'] ? true : null" />
            @if (f()['gueltigAb']) { <span class="feldfehler">{{ f()['gueltigAb'] }}</span> }</div>
          <div class="feld"><label for="we-bis">Gültig bis</label>
            <input id="we-bis" name="gueltigBis" type="date" [(ngModel)]="d.gueltigBis" aria-describedby="we-bis-h" [attr.aria-invalid]="f()['gueltigBis'] ? true : null" />
            <span id="we-bis-h" class="klein leise">Leer: unbefristet.</span>
            @if (f()['gueltigBis']) { <span class="feldfehler">{{ f()['gueltigBis'] }}</span> }</div>
          <div class="feld"><label for="we-pi">Überprüfung alle … Monate</label>
            <input id="we-pi" name="pruefintervallMonate" type="number" [min]="g()?.pruefintervallMin ?? 1" [max]="g()?.pruefintervallMax ?? 36" [(ngModel)]="d.pruefintervallMonate"
              [attr.aria-invalid]="f()['pruefintervallMonate'] ? true : null" />
            @if (f()['pruefintervallMonate']) { <span class="feldfehler">{{ f()['pruefintervallMonate'] }}</span> }</div>
        </div>
        @if (nr() > 1) {
          <div class="feld"><label for="we-grund">Änderungsgrund <span aria-hidden="true">*</span></label>
            <textarea id="we-grund" name="aenderungsgrund" rows="2" [(ngModel)]="d.aenderungsgrund" [maxlength]="g()?.begruendung ?? 1000" aria-describedby="we-grund-h"
              [attr.aria-invalid]="f()['aenderungsgrund'] ? true : null"></textarea>
            <span id="we-grund-h" class="klein leise">Was hat sich gegenüber Fassung {{ basis() }} geändert? Pflicht beim Einreichen.</span>
            @if (f()['aenderungsgrund']) { <span class="feldfehler">{{ f()['aenderungsgrund'] }}</span> }</div>
        }

        <div class="knoepfe">
          <button type="submit" class="btn primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="16" /> Entwurf speichern</button>
          <button type="button" class="btn" (click)="speichern(true)" [disabled]="arbeitet()"><vp-symbol name="send" [groesse]="16" /> Speichern und zur Freigabe einreichen</button>
          <a class="btn link" [routerLink]="zurueck()">Abbrechen</a>
        </div>
        <p class="klein leise">Freigeben muss eine zweite Person aus Wissensredaktion oder Teamleitung (Vier-Augen-Prinzip).</p>
      </form>
    } @else if (!fehler()) { <p class="leise" role="status">Wird geladen …</p> }
  `,
  styles: [VS_STIL, VORGANG_STIL, `
    .editor { max-width: 60rem; }
    fieldset { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .5rem .75rem .65rem; margin: 0 0 .65rem; }
    legend { font-weight: 600; font-size: .9rem; padding: 0 .3rem; }
    .abschnitt { border-bottom: 1px dashed var(--vp-rand); padding-bottom: .5rem; margin-bottom: .5rem; }
    .auswahl { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: .15rem .75rem; }
    .check { display: flex; gap: .35rem; align-items: center; font-size: .875rem; font-weight: normal; }
    .hinweiszeile { display: grid; grid-template-columns: 12rem minmax(0, 1fr) auto; gap: .5rem; align-items: end; }
    @media (max-width: 760px) { .hinweiszeile { grid-template-columns: 1fr; } }
    .feldfehler { color: var(--vp-fehler); font-size: .8rem; }
    .sprachfassung { border-bottom: 1px dashed var(--vp-rand); padding-bottom: .5rem; margin-bottom: .5rem; }
    .warnung { background: var(--vp-warnung-hell); border-left: 3px solid var(--vp-warnung); color: var(--vp-text); padding: .3rem .5rem; margin: .3rem 0; }
    .hinweis-demo { color: var(--vp-text-leise); font-style: italic; margin: .2rem 0; }
  `],
})
export class ArtikelEditorComponent implements OnInit, HatUngespeicherteAenderungen {
  private api = inject(WissenApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ui = inject(UiService);
  private cdr = inject(ChangeDetectorRef);

  id = '';
  art = '';
  d: Fassungsinhalt = leererInhalt(heuteIso());
  schlagwoerter = '';
  geaendert = false;
  private gespeichert = false;
  readonly nr = signal(1);
  readonly basis = signal(0);
  readonly bereit = signal(false);
  readonly katalog = signal<Wissenskataloge | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly arbeitet = signal(false);

  readonly g = computed(() => this.katalog()?.grenzen);
  readonly artenListe = computed(() => Object.entries(this.katalog()?.arten ?? {}));
  readonly regionenListe = computed(() => Object.entries(this.katalog()?.regionen ?? {}));
  readonly rollenListe = computed(() => Object.entries(this.katalog()?.rollen ?? {}));
  readonly vorgangsartenListe = computed(() => Object.entries(this.katalog()?.vorgangsarten ?? {}));
  readonly anliegenListe = computed(() => Object.entries(this.katalog()?.anliegen ?? {}));
  readonly sprachenListe = computed(() => Object.entries(this.katalog()?.bausteinSprachen ?? {}));
  /** Zähler, damit die Liste der Sprachfassungen nach Änderungen neu gezeichnet wird (OnPush) */
  private readonly sprachstand = signal(0);
  readonly sprachfassungen = computed(() => { this.sprachstand(); this.bereit(); return [...(this.d.antwortbausteinSprachen ?? [])]; });
  readonly zurueck = computed(() => this.id ? ['/vertrieb/wissen', this.id] : ['/vertrieb/wissen']);

  async ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') ?? '';
    try {
      const k = await this.api.kataloge();
      this.katalog.set(k);
      if (!this.id) {
        this.d = leererInhalt(heuteIso(), k.grenzen.pruefintervall);
      } else {
        const kurz = await this.api.artikel(this.id);
        const o = kurz.offeneFassung;
        if (!o || o.status !== 'ENTWURF') {
          this.fehler.set(o ? 'Die Fassung liegt zur Freigabe vor und lässt sich nicht mehr ändern.' : 'Es gibt keinen offenen Entwurf. Legen Sie im Artikel eine neue Fassung an.');
          return;
        }
        const a = await this.api.artikel(this.id, o.nr);
        const f = a.fassung!;
        this.art = a.art;
        this.nr.set(f.nr);
        this.basis.set(f.basis ?? 0);
        this.d = {
          titel: f.titel ?? '', zusammenfassung: f.zusammenfassung ?? '', abschnitte: (f.abschnitte ?? []).map(s => ({ ...s })), schlagwoerter: [...(f.schlagwoerter ?? [])],
          fundstelle: f.fundstelle ?? '', regionen: [...(f.regionen ?? [])], rollen: [...(f.rollen ?? [])], regionaleHinweise: (f.regionaleHinweise ?? []).map(h => ({ ...h })),
          bezuege: { vorgangsarten: [...(f.bezuege?.vorgangsarten ?? [])], anliegen: [...(f.bezuege?.anliegen ?? [])] },
          pruefintervallMonate: f.pruefintervallMonate ?? k.grenzen.pruefintervall, gueltigAb: f.gueltigAb ?? '', gueltigBis: f.gueltigBis ?? '', aenderungsgrund: f.aenderungsgrund ?? '',
          antwortbaustein: f.antwortbaustein ?? '',
          antwortbausteinSprachen: (f.antwortbausteinSprachen ?? []).map(s => ({ ...s, vermerk: s.vermerk ?? '' })),
        };
        this.schlagwoerter = this.d.schlagwoerter.join(', ');
      }
      this.bereit.set(true);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    } finally {
      this.cdr.markForCheck();
    }
  }

  ungespeichert() {
    return this.geaendert && !this.gespeichert;
  }

  umschalten(liste: string[], wert: string) {
    const i = liste.indexOf(wert);
    if (i >= 0) liste.splice(i, 1); else liste.push(wert);
    this.geaendert = true;
  }

  belegt(sprache: string, i: number) {
    return (this.d.antwortbausteinSprachen ?? []).some((s, j) => j !== i && s.sprache === sprache);
  }

  sprachfassungHinzu() {
    const l = (this.d.antwortbausteinSprachen ??= []);
    const frei = this.sprachenListe().find(([c]) => !l.some(s => s.sprache === c));
    l.push({ sprache: frei?.[0] ?? '', text: '', geprueft: false, vermerk: '' });
    this.geaendert = true;
    this.sprachstand.update(x => x + 1);
    const i = l.length - 1;
    setTimeout(() => document.getElementById('we-spt-' + i)?.focus());
  }

  sprachfassungEntfernen(i: number) {
    this.d.antwortbausteinSprachen?.splice(i, 1);
    this.geaendert = true;
    this.sprachstand.update(x => x + 1);
  }

  abschnittHinzu() {
    this.d.abschnitte.push({ ueberschrift: '', text: '' });
    this.geaendert = true;
    const i = this.d.abschnitte.length - 1;
    setTimeout(() => document.getElementById('we-u-' + i)?.focus());
  }

  abschnittEntfernen(i: number) {
    this.d.abschnitte.splice(i, 1);
    this.geaendert = true;
  }

  verschieben(i: number, um: number) {
    const [s] = this.d.abschnitte.splice(i, 1);
    this.d.abschnitte.splice(i + um, 0, s);
    this.geaendert = true;
    setTimeout(() => document.getElementById('we-u-' + (i + um))?.focus());
  }

  private inhalt(): Fassungsinhalt {
    const sw = this.schlagwoerter.split(',').map(s => s.trim()).filter(s => s);
    const sprachen = (this.d.antwortbausteinSprachen ?? []).map(s => ({ sprache: s.sprache, text: s.text, geprueft: !!s.geprueft, vermerk: s.vermerk ?? '',
      erneutBestaetigen: !!s.erneutBestaetigen }));
    return { ...this.d, schlagwoerter: [...new Set(sw)], pruefintervallMonate: Number(this.d.pruefintervallMonate) || 0, antwortbausteinSprachen: sprachen };
  }

  async speichern(einreichen: boolean) {
    this.f.set({});
    this.fehler.set(null);
    this.arbeitet.set(true);
    const neu = !this.id;
    try {
      let id = this.id;
      try {
        if (neu) id = (await this.api.anlegen(this.art, this.inhalt())).id;
        else await this.api.entwurfSpeichern(id, this.inhalt());
      } catch (e) {
        this.fehlerZeigen(e);
        return;
      }
      this.gespeichert = true;
      if (einreichen) {
        try {
          await this.api.aktion(id, 'einreichung');
        } catch (e) {
          if (!neu) {
            // Entwurf ist gespeichert; Fehler beim Einreichen am Feld zeigen und weiter bearbeiten lassen
            this.gespeichert = false;
            this.geaendert = false;
            this.fehlerZeigen(e);
            return;
          }
          this.ui.fehler(`Artikel ${id} als Entwurf angelegt, aber nicht eingereicht: ${fehlerAus(e).text}`);
          this.router.navigate(['/vertrieb/wissen', id, 'entwurf']);
          return;
        }
        this.ui.erfolg('Entwurf gespeichert und zur Freigabe eingereicht');
      } else {
        this.ui.erfolg(neu ? `Artikel ${id} als Entwurf angelegt` : 'Entwurf gespeichert');
      }
      this.router.navigate(['/vertrieb/wissen', id]);
    } finally {
      this.arbeitet.set(false);
      this.cdr.markForCheck();
    }
  }

  /** Feldfehler am Feld (Fokus auf das erste), sonst als Hinweis über dem Formular. */
  private fehlerZeigen(e: unknown) {
    const x = fehlerAus(e);
    if (!Object.keys(x.felder).length) {
      this.fehler.set(x.text);
      return;
    }
    this.f.set(x.felder);
    this.ui.fehler(x.text);
    const erstes = Object.keys(x.felder)[0] ?? '';
    const teil = erstes.split('.');
    const ziel = (<Record<string, string>>{ art: 'we-art', titel: 'we-titel', fundstelle: 'we-fund', schlagwoerter: 'we-sw', gueltigAb: 'we-ab', gueltigBis: 'we-bis', pruefintervallMonate: 'we-pi',
      aenderungsgrund: 'we-grund', antwortbaustein: 'we-ab-baustein' })[erstes] ?? (teil[0] === 'abschnitte' ? 'we-t-' + teil[1] : teil[0] === 'regionaleHinweise' ? (teil[2] === 'region' ? 'we-hr-' : 'we-ht-') + teil[1]
      : teil[0] === 'antwortbausteinSprachen' ? (teil.length < 3 ? 'we-ab-baustein' : ({ sprache: 'we-sp-', text: 'we-spt-', geprueft: 'we-spg-' } as Record<string, string>)[teil[2]] + teil[1]) : '');
    if (ziel) setTimeout(() => document.getElementById(ziel)?.focus());
  }
}

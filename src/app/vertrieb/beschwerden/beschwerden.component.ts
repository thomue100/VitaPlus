import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SitzungService } from '../../core/services/sitzung.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Beschwerdekataloge, BeschwerdenApi, Cockpit } from './beschwerden-api.service';
import { QualitaetsberichtComponent } from './qualitaetsbericht.component';

type Ansicht = 'COCKPIT' | 'BERICHT';

/**
 * Beschwerdemanagement (Modul 6): Cockpit mit Fristen, Eskalationen, Wiederholungs- und Aufsichtsbeschwerden, noch nicht erfassten
 * Beschwerden aus Kontakten und dem Portal sowie der Qualitätsbericht. Bearbeitet wird jede Beschwerde als Vorgang.
 */
@Component({
  selector: 'vs-beschwerden',
  imports: [RouterLink, DatumPipe, SymbolComponent, QualitaetsberichtComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Beschwerden</h1>
      @if (bm()) { <div class="rechts"><a class="btn primaer klein" routerLink="/vertrieb/vorgaenge/neu" [queryParams]="{ art: 'BESCHWERDE' }"><vp-symbol name="plus" [groesse]="15" /> Beschwerde erfassen</a></div> }
    </div>
    <nav class="reiter" aria-label="Ansichten">
      <a routerLink="." [queryParams]="{ ansicht: 'COCKPIT' }" [attr.aria-current]="ansicht() === 'COCKPIT' ? 'page' : null">Cockpit</a>
      <a routerLink="." [queryParams]="{ ansicht: 'BERICHT' }" [attr.aria-current]="ansicht() === 'BERICHT' ? 'page' : null">Qualitätsbericht</a>
    </nav>
    @if (k(); as k) { <p class="hinweis-dv">{{ k.hinweisPersonen }}</p> }
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (ansicht() === 'BERICHT') {
      <vs-qualitaetsbericht />
    } @else if (c(); as c) {
      <div class="kacheln" id="cockpit-kennzahlen">
        <div class="kachel"><p class="titel">Offene Beschwerden</p><p class="wert">{{ c.kennzahlen.offen }}</p><p class="unter">{{ c.kennzahlen.unzugewiesen }} nicht zugewiesen</p></div>
        <div class="kachel" [class.alarm]="c.kennzahlen.bestaetigungUeberfaellig > 0" id="k-bestaetigung"><p class="titel">Eingangsbestätigung</p>
          <p class="wert">{{ c.kennzahlen.bestaetigungUeberfaellig }}</p><p class="unter">überfällig · {{ c.kennzahlen.bestaetigungFaellig }} fällig</p></div>
        <div class="kachel" [class.alarm]="c.kennzahlen.antwortUeberfaellig > 0" id="k-antwort"><p class="titel">Antwortfrist überschritten</p>
          <p class="wert">{{ c.kennzahlen.antwortUeberfaellig }}</p><p class="unter">{{ c.kennzahlen.laeuftAb }} laufen bald ab</p></div>
        <div class="kachel" [class.alarm]="c.kennzahlen.eskaliert > 0"><p class="titel">Eskaliert</p><p class="wert">{{ c.kennzahlen.eskaliert }}</p><p class="unter">offene Eskalationen</p></div>
        <div class="kachel" id="k-wiederholung"><p class="titel">Wiederholungen</p><p class="wert">{{ c.kennzahlen.wiederholungen }}</p><p class="unter">frühere Beschwerde in 12 Monaten</p></div>
        <div class="kachel" id="k-aufsicht"><p class="titel">Aufsichtsbeschwerden</p><p class="wert">{{ c.kennzahlen.aufsicht }}</p><p class="unter">über BAS bzw. Landesaufsicht</p></div>
      </div>

      @if (c.weitergaben.length) {
        <section class="vs-box" aria-labelledby="bc-weiter">
          <h2 id="bc-weiter">An Sie weitergegeben</h2>
          <p class="klein leise">Beschwerden über Mitglieder Ihres Teams; den Namen sehen nur Sie und das Beschwerdemanagement.</p>
          <ul class="liste-ohne">@for (b of c.weitergaben; track b.id) { <li><a [routerLink]="['/vertrieb/vorgaenge', b.id]">{{ b.nummer }}</a> · {{ b.titel }}</li> }</ul>
        </section>
      }

      <section class="vs-box" aria-labelledby="bc-offen">
        <h2 id="bc-offen">Offene Beschwerden</h2>
        <div class="tabelle-rahmen" tabindex="0" role="region" aria-labelledby="bc-offen">
          <table class="tabelle vs-tabelle" id="offene-beschwerden">
            <caption class="sr-only">Offene Beschwerden, dringende zuerst</caption>
            <thead><tr><th scope="col">Nr.</th><th scope="col">Person und Titel</th><th scope="col">Kategorie</th><th scope="col">Bestätigung</th>
              <th scope="col">Antwortfrist</th><th scope="col">Zuständig</th></tr></thead>
            <tbody>
              @for (b of c.beschwerden; track b.id) {
                <tr [attr.data-id]="b.id">
                  <th scope="row" class="nowrap"><a [routerLink]="['/vertrieb/vorgaenge', b.id]">{{ b.nummer }}</a></th>
                  <td>{{ b.kundenName }}<div class="leise klein">{{ b.titel }}</div>
                    <div class="marken">
                      @if (b.aufsicht) { <span class="marke esk">Aufsicht</span> }
                      @if (b.wiederholung) { <span class="marke hinweis-m">Wiederholung</span> }
                      @if (b.eskalationOffen) { <span class="marke esk">Eskaliert, Stufe {{ b.eskalationsstufe }}</span> }
                      @if (b.betrifftPerson) { <span class="marke neutral">betrifft Mitarbeitende</span> }
                    </div></td>
                  <td>{{ b.kategorieText || 'noch offen' }}</td>
                  <td class="nowrap">@if (b.bestaetigt) { erledigt } @else { <span [class.rot]="b.bestaetigungUeberfaellig">bis {{ b.bestaetigungsfrist | datum }}@if (b.bestaetigungUeberfaellig) { · überfällig }</span> }</td>
                  <td class="nowrap"><span [class.rot]="b.ueberfaellig" [class.warn-t]="b.laeuftAb">{{ b.frist | datum }}@if (b.ueberfaellig) { · überschritten } @else if (b.laeuftAb) { · läuft ab }</span></td>
                  <td>{{ b.bearbeiter || 'nicht zugewiesen' }}</td>
                </tr>
              } @empty { <tr><td colspan="6" class="leise">Keine offenen Beschwerden.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>

      <section class="vs-box" aria-labelledby="bc-eingang">
        <h2 id="bc-eingang">Noch nicht erfasst</h2>
        <p class="klein leise">Kontakte der letzten 30 Tage mit dem Anliegen „Beschwerde“ ohne Vorgang und offene Beschwerden aus dem Beschwerdeformular der Online-Geschäftsstelle.</p>
        <div class="tabelle-rahmen" tabindex="0" role="region" aria-labelledby="bc-eingang">
          <table class="tabelle vs-tabelle" id="eingang">
            <caption class="sr-only">Noch nicht als Beschwerde erfasst</caption>
            <thead><tr><th scope="col">Eingang</th><th scope="col">Person</th><th scope="col">Betreff</th><th scope="col">Kanal</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
            <tbody>
              @for (e of c.eingang; track e.quelle + e.id) {
                <tr [attr.data-id]="e.id">
                  <td class="nowrap">{{ e.eingang | datum: true }}</td>
                  <td>{{ e.kundenName }} <span class="leise klein">{{ e.kundenId }}</span></td>
                  <td>{{ e.betreff }}@if (e.nummer) { <div class="leise klein">{{ e.nummer }} · {{ e.statusText }}</div> }</td>
                  <td>{{ e.kanalText }}</td>
                  <td>@if (darfErfassen()) { <a class="btn klein" routerLink="/vertrieb/vorgaenge/neu" [queryParams]="erfassen(e)" [attr.aria-label]="'Als Beschwerde erfassen: ' + e.betreff">Als Beschwerde erfassen</a> }</td>
                </tr>
              } @empty { <tr><td colspan="5" class="leise">Alles erfasst.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    } @else if (!fehler()) { <p class="leise" role="status">Cockpit wird geladen …</p> }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, `
    .marken { display: flex; flex-wrap: wrap; gap: .25rem; margin-top: .15rem; }
    .marken:empty { display: none; }
    .marken .marke { margin-left: 0; }
    .marke.neutral { background: var(--vp-hintergrund); color: var(--vp-text); border: 1px solid var(--vp-rand); }
    .rot { color: var(--vp-fehler, #b3261e); font-weight: 600; }
    .kachel.alarm { border-color: var(--vp-fehler); }
  `],
})
export class BeschwerdenComponent implements OnInit {
  private api = inject(BeschwerdenApi);
  private route = inject(ActivatedRoute);
  private sitzung = inject(SitzungService);

  readonly ansicht = signal<Ansicht>('COCKPIT');
  readonly k = signal<Beschwerdekataloge | null>(null);
  readonly c = signal<Cockpit | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly bm = computed(() => this.sitzung.benutzer()?.rolle === 'BESCHWERDEMANAGEMENT');
  /** Erfassen aus dem Eingang: Beschwerdemanagement und Teamleitung (beide legen Beschwerde-Vorgänge an) */
  readonly darfErfassen = computed(() => ['BESCHWERDEMANAGEMENT', 'TEAMLEITER'].includes(this.sitzung.benutzer()?.rolle ?? ''));

  ngOnInit() {
    this.api.uebersicht().then(k => this.k.set(k)).catch(e => this.fehler.set(fehlerAus(e).text));
    this.route.queryParamMap.subscribe(q => {
      const a = q.get('ansicht') === 'BERICHT' ? 'BERICHT' : 'COCKPIT';
      this.ansicht.set(a);
      if (a === 'COCKPIT') this.laden();
    });
  }

  async laden() {
    this.fehler.set(null);
    try {
      this.c.set(await this.api.cockpit());
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  erfassen(e: { quelle: string; id: string; kundenId: string }) {
    return e.quelle === 'KONTAKT' ? { art: 'BESCHWERDE', kunde: e.kundenId, kontakt: e.id } : { art: 'BESCHWERDE', kunde: e.kundenId, fach: e.id };
  }
}

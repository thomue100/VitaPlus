import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { PassendesWissenComponent } from '../wissen/passendes-wissen.component';
import { BeschwerdeBereichComponent } from '../beschwerden/beschwerde-bereich.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { fristText, VorgaengeApi, Vorgangsdetail, Vorgangskataloge } from './vorgaenge-api.service';
import { VORGANG_STIL } from './vorgang-stil';

/**
 * Ein CRM-Vorgang mit Workflow, Zuständigkeit, Priorität, Frist, Aufgaben, Wiedervorlage, Dokumenten, internen Kommentaren,
 * Eskalationen und lückenloser Historie. Abschluss mit Vermerk, Wiedereröffnung mit Grund. Über Leistungen entscheidet das
 * Fachsystem; ein verknüpfter Antrag wird nur angezeigt.
 */
@Component({
  selector: 'vs-vorgang-detail',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, PassendesWissenComponent, BeschwerdeBereichComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (v(); as v) {
      <div class="vs-seitenkopf">
        <h1>{{ v.nummer }} · {{ v.titel }}</h1>
        @if (v.eskalationOffen) { <span class="marke esk">Eskaliert, Stufe {{ v.eskalationsstufe }}</span> }
        @if (v.ueberfaellig) { <span class="marke esk">Frist überschritten</span> }
        @if (v.hinweisOffen && !v.eskalationOffen) { <span class="marke hinweis-m">Frist läuft ab</span> }
        @if (!v.offen) { <span class="marke fertig">Abgeschlossen</span> }
        <div class="rechts"><a class="btn klein" routerLink="/vertrieb/vorgaenge"><vp-symbol name="chevron-left" [groesse]="15" /> Arbeitskorb</a></div>
      </div>

      <ol class="schritte" aria-label="Workflow {{ v.workflowText }}">
        @for (s of v.schritte; track s.code) {
          <li [class]="s.zustand" [attr.aria-current]="s.zustand === 'AKTUELL' ? 'step' : null">
            <span class="punkt" aria-hidden="true">@if (s.zustand === 'ERLEDIGT') { ✓ }</span>
            <span>{{ s.name }}@if (s.optional) { <span class="leise klein"> (optional)</span> }@if (s.typ === 'WARTET') { <span class="leise klein"> · Frist ruht</span> }</span>
            @if (s.zustand !== 'OFFEN') { <span class="sr-only">{{ s.zustand === 'AKTUELL' ? '(aktueller Schritt)' : '(erledigt)' }}</span> }
          </li>
        }
      </ol>

      <div class="raster">
        <div class="spalte">
          <section class="vs-box" aria-labelledby="vd-eckdaten">
            <h2 id="vd-eckdaten">Eckdaten</h2>
            <dl class="werte">
              <dt>Person</dt><dd>@if (kundensicht()) { <a [routerLink]="['/vertrieb/kunden', v.kundenId]">{{ v.kundenName }}</a> } @else { {{ v.kundenName }} } <span class="leise">· {{ v.kundenId }}</span></dd>
              <dt>Vorgangsart</dt><dd>{{ v.artText }}@if (v.leistungsbezug) { <span class="leise"> · mit Leistungsbezug</span> }</dd>
              @if (v.rechtsgrundlage) { <dt>Grundlage</dt><dd>{{ v.rechtsgrundlage }}</dd> }
              <dt>Zuständig</dt><dd id="vd-zustaendig"><strong>{{ v.bearbeiter || 'nicht zugewiesen' }}</strong> · {{ v.abteilungText }}</dd>
              <dt>Priorität</dt><dd><span class="prio" [class]="'prio ' + v.prioritaet">{{ v.prioritaetText }}</span></dd>
              <dt>Frist</dt><dd id="vd-frist">{{ v.frist | datum }}@if (frist(); as f) { · <span [class.rot]="v.ueberfaellig">{{ f }}</span> }
                @if (v.fristManuell) { <span class="leise klein"> (von der Teamleitung gesetzt)</span> }
                @else if (v.grundfrist) { <span class="leise klein"> ({{ v.grundfrist }} Arbeitstage je Art, angepasst an die Priorität)</span> }</dd>
              <dt>Angelegt</dt><dd>{{ v.erstellt | datum: true }} von {{ v.erstelltVon }}@if (v.quelle) { · aus Kontakt @if (kundensicht()) { <a [routerLink]="['/vertrieb/kontakte', v.quelle.kontaktId]">{{ v.quelle.kontaktId }}</a> } @else { {{ v.quelle.kontaktId }} } }</dd>
              @if (v.wiedervorlage) { <dt>Wiedervorlage</dt><dd [class.warn-t]="v.wiedervorlageFaellig">{{ v.wiedervorlage.datum | datum }} – {{ v.wiedervorlage.text }}</dd> }
            </dl>
            @if (v.beschreibung) { <p class="beschreibung">{{ v.beschreibung }}</p> }
          </section>

          @if (v.beschwerde) { <vs-beschwerde-bereich [vorgang]="v" (geaendert)="setzen($event)" /> }

          @if (v.rechte.bearbeiten) {
            <section class="vs-box" aria-labelledby="vd-bearb">
              <h2 id="vd-bearb">Bearbeitung</h2>
              <div class="knoepfe">
                @for (w of v.weiter; track w) {
                  <button type="button" class="btn klein primaer" (click)="aktion('schritt', { schritt: w }, 'Schritt „' + schrittName(w) + '“')" [disabled]="arbeitet()">
                    <vp-symbol name="arrow-right" [groesse]="15" /> Weiter: {{ schrittName(w) }}</button>
                }
              </div>
              @if (v.zurueck.length) {
                <form class="formular-dicht zurueck" (submit)="$event.preventDefault(); zurueckSetzen()" aria-label="Zu einem früheren Schritt">
                  <div class="zwei">
                    <div class="feld"><label for="vd-zurueck">Zurück zu</label>
                      <select id="vd-zurueck" name="zurueck" [(ngModel)]="eingabe.zurueck">
                        @for (z of v.zurueck; track z) { <option [value]="z">{{ schrittName(z) }}</option> }</select></div>
                    <div class="feld"><label for="vd-zurueck-grund">Begründung</label>
                      <input id="vd-zurueck-grund" name="begruendung" [(ngModel)]="eingabe.zurueckGrund" [attr.aria-invalid]="f()['begruendung'] ? true : null" /></div>
                  </div>
                  @if (f()['begruendung']) { <span class="feldfehler">{{ f()['begruendung'] }}</span> }
                  <button type="submit" class="btn klein" [disabled]="arbeitet()">Zurücksetzen</button>
                </form>
              }

              <h3>Zuständigkeit</h3>
              <form class="formular-dicht" (submit)="$event.preventDefault(); zuweisen()" aria-label="Zuständigkeit ändern">
                <div class="zwei">
                  <div class="feld"><label for="vd-abt">Abteilung</label>
                    <select id="vd-abt" name="abteilung" [(ngModel)]="eingabe.abteilung">
                      @for (a of abtListe(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
                  <div class="feld"><label for="vd-bearbeiter">Bearbeitung</label>
                    <select id="vd-bearbeiter" name="bearbeiterId" [(ngModel)]="eingabe.bearbeiterId" [attr.aria-invalid]="f()['bearbeiterId'] ? true : null">
                      <option value="">Niemand (Team)</option>
                      @for (m of zuweisbar(); track m.id) { <option [value]="m.id">{{ m.name }}</option> }</select>
                    @if (f()['bearbeiterId']) { <span class="feldfehler">{{ f()['bearbeiterId'] }}</span> }</div>
                </div>
                <div class="knoepfe">
                  <button type="submit" class="btn klein" [disabled]="arbeitet()">Zuständigkeit speichern</button>
                  @if (v.bearbeiterId !== ich()) { <button type="button" class="btn klein link" (click)="uebernehmen()" [disabled]="arbeitet()">Selbst übernehmen</button> }
                </div>
              </form>

              <h3>Priorität</h3>
              <form class="formular-dicht" (submit)="$event.preventDefault(); prioritaet()" aria-label="Priorität ändern">
                <div class="zwei">
                  <div class="feld"><label for="vd-prio">Priorität</label>
                    <select id="vd-prio" name="prioritaet" [(ngModel)]="eingabe.prioritaet">
                      @for (p of prioListe(); track p[0]) { <option [value]="p[0]">{{ p[1] }}</option> }</select></div>
                  <div class="feld"><label for="vd-prio-grund">Begründung (beim Herabsetzen nötig)</label>
                    <input id="vd-prio-grund" name="begruendung" [(ngModel)]="eingabe.prioGrund" /></div>
                </div>
                <button type="submit" class="btn klein" [disabled]="arbeitet() || eingabe.prioritaet === v.prioritaet">Priorität ändern</button>
              </form>

              @if (v.rechte.fristAendern) {
                <h3>Frist (Teamleitung)</h3>
                <form class="formular-dicht" (submit)="$event.preventDefault(); fristSetzen()" aria-label="Frist ändern">
                  <div class="zwei">
                    <div class="feld"><label for="vd-frist-neu">Neue Frist</label>
                      <input id="vd-frist-neu" name="frist" type="date" [(ngModel)]="eingabe.frist" [attr.aria-invalid]="f()['frist'] ? true : null" />
                      @if (f()['frist']) { <span class="feldfehler">{{ f()['frist'] }}</span> }</div>
                    <div class="feld"><label for="vd-frist-grund">Begründung</label>
                      <input id="vd-frist-grund" name="fristGrund" [(ngModel)]="eingabe.fristGrund" /></div>
                  </div>
                  <button type="submit" class="btn klein" [disabled]="arbeitet()">Frist ändern</button>
                </form>
              }

              <h3>Abschließen</h3>
              <form class="formular-dicht" (submit)="$event.preventDefault(); abschliessen()" aria-label="Vorgang abschließen">
                <div class="feld"><label for="vd-vermerk">Abschlussvermerk</label>
                  <textarea id="vd-vermerk" name="vermerk" rows="2" [(ngModel)]="eingabe.vermerk" [attr.aria-invalid]="f()['vermerk'] ? true : null"></textarea>
                  @if (f()['vermerk']) { <span class="feldfehler">{{ f()['vermerk'] }}</span> }</div>
                @if (v.beschwerde?.fehlt?.length) { <p class="klein warn-t">Vor dem Abschluss bitte unter „Beschwerde“ ergänzen: {{ v.beschwerde!.fehlt.join(', ') }}.</p> }
                <button type="submit" class="btn klein" [disabled]="arbeitet()"><vp-symbol name="circle-check" [groesse]="15" /> Vorgang abschließen</button>
              </form>
            </section>
          } @else if (v.abschluss) {
            <section class="vs-box" aria-labelledby="vd-abschluss">
              <h2 id="vd-abschluss">Abschluss</h2>
              <p>{{ v.abschluss.am | datum: true }} von {{ v.abschluss.von }}: {{ v.abschluss.vermerk }}</p>
              <form class="formular-dicht" (submit)="$event.preventDefault(); wiedereroeffnen()" aria-label="Vorgang wiedereröffnen">
                <div class="feld"><label for="vd-grund">Grund der Wiedereröffnung</label>
                  <input id="vd-grund" name="grund" [(ngModel)]="eingabe.grund" [attr.aria-invalid]="f()['grund'] ? true : null" />
                  @if (f()['grund']) { <span class="feldfehler">{{ f()['grund'] }}</span> }</div>
                <button type="submit" class="btn klein" [disabled]="arbeitet()"><vp-symbol name="refresh-cw" [groesse]="15" /> Wiedereröffnen</button>
              </form>
            </section>
          }

          @if (v.eskalationen.length) {
            <section class="vs-box" aria-labelledby="vd-esk">
              <h2 id="vd-esk">Eskalationen und Hinweise</h2>
              <ul class="liste">
                @for (e of v.eskalationen; track $index) {
                  <li><span [class.rot]="e.stufe > 0 && !e.quittiert">{{ e.stufe === 0 ? 'Hinweis' : 'Stufe ' + e.stufe }}: {{ e.regel }}</span>
                    <span class="leise klein">{{ e.am | datum: true }}@if (e.runde) { · nach Wiedereröffnung }</span>
                    @if (e.quittiert) { <span class="klein">Übernommen von {{ e.quittiert.von }}: {{ e.quittiert.massnahme }}</span> }</li>
                }
              </ul>
              @if (v.rechte.quittieren) {
                <form class="formular-dicht" (submit)="$event.preventDefault(); quittieren()" aria-label="Eskalation übernehmen">
                  <div class="feld"><label for="vd-massnahme">Maßnahme der Teamleitung</label>
                    <input id="vd-massnahme" name="massnahme" [(ngModel)]="eingabe.massnahme" [attr.aria-invalid]="f()['massnahme'] ? true : null" />
                    @if (f()['massnahme']) { <span class="feldfehler">{{ f()['massnahme'] }}</span> }</div>
                  <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Eskalation übernehmen</button>
                </form>
              }
            </section>
          }
        </div>

        <div class="spalte">
          <vs-passendes-wissen [vorgangsart]="v.art" />
          <section class="vs-box" aria-labelledby="vd-aufgaben">
            <h2 id="vd-aufgaben">Aufgaben</h2>
            <ul class="liste">
              @for (a of v.aufgaben; track a.id) {
                <li [class.erledigt]="a.erledigt">
                  <span>{{ a.text }}</span>
                  <span class="leise klein">{{ a.zustaendig || 'Team' }}@if (a.faellig) { · fällig {{ a.faellig | datum }} }
                    @if (a.erledigt) { · erledigt {{ a.erledigtAm | datum }} von {{ a.erledigtVon }} }</span>
                  @if (a.ueberfaellig) { <span class="rot klein">überfällig</span> }
                  @if (!a.erledigt && v.rechte.bearbeiten) { <button type="button" class="btn klein link" (click)="aktion('aufgaben/' + a.id + '/erledigt', {}, 'Aufgabe erledigt')">Erledigt: {{ a.text }}</button> }
                </li>
              } @empty { <li class="leise">Keine Aufgaben.</li> }
            </ul>
            @if (v.rechte.bearbeiten) {
              <form class="formular-dicht" (submit)="$event.preventDefault(); aufgabe()" aria-label="Aufgabe anlegen">
                <div class="feld"><label for="vd-aufgabe">Neue Aufgabe</label>
                  <input id="vd-aufgabe" name="aufgabe" [(ngModel)]="eingabe.aufgabe" maxlength="500" [attr.aria-invalid]="f()['text'] ? true : null" /></div>
                <div class="zwei">
                  <div class="feld"><label for="vd-aufgabe-wer">Zuständig</label>
                    <select id="vd-aufgabe-wer" name="aufgabeWer" [(ngModel)]="eingabe.aufgabeWer"><option value="">Team</option>
                      @for (m of zuweisbar(); track m.id) { <option [value]="m.id">{{ m.name }}</option> }</select></div>
                  <div class="feld"><label for="vd-aufgabe-faellig">Fällig am</label>
                    <input id="vd-aufgabe-faellig" name="aufgabeFaellig" type="date" [(ngModel)]="eingabe.aufgabeFaellig" /></div>
                </div>
                @if (f()['text'] || f()['faellig']) { <span class="feldfehler">{{ f()['text'] || f()['faellig'] }}</span> }
                <button type="submit" class="btn klein" [disabled]="arbeitet()"><vp-symbol name="plus" [groesse]="15" /> Aufgabe anlegen</button>
              </form>

              <h3>Wiedervorlage</h3>
              <form class="formular-dicht" (submit)="$event.preventDefault(); wiedervorlage()" aria-label="Wiedervorlage">
                <div class="zwei">
                  <div class="feld"><label for="vd-wv-datum">Datum</label>
                    <input id="vd-wv-datum" name="wvDatum" type="date" [(ngModel)]="eingabe.wvDatum" [attr.aria-invalid]="f()['datum'] ? true : null" /></div>
                  <div class="feld"><label for="vd-wv-text">Anlass</label>
                    <input id="vd-wv-text" name="wvText" [(ngModel)]="eingabe.wvText" maxlength="500" /></div>
                </div>
                @if (f()['datum'] || f()['text']) { <span class="feldfehler">{{ f()['datum'] || f()['text'] }}</span> }
                <div class="knoepfe">
                  <button type="submit" class="btn klein" [disabled]="arbeitet()">Wiedervorlage setzen</button>
                  @if (v.wiedervorlage) { <button type="button" class="btn klein link" (click)="wiedervorlageEntfernen()">Wiedervorlage entfernen</button> }
                </div>
              </form>
            }
          </section>

          <section class="vs-box" aria-labelledby="vd-fach">
            <h2 id="vd-fach">Antrag im Fachsystem</h2>
            @if (v.fachvorgang; as fv) {
              <p><strong>{{ fv.nummer }}</strong> – {{ fv.typText }}@if (fv.titel) { : {{ fv.titel }} } · Stand: <strong>{{ fv.statusText }}</strong></p>
            } @else if (v.fachvorgangNummer) { <p>{{ v.fachvorgangNummer }} <span class="leise klein">(Stand nur mit Leistungsbezug sichtbar)</span></p> }
            @else { <p class="leise">Kein Antrag verknüpft.</p> }
            <p class="leise klein">Über die Leistung entscheidet die Sachbearbeitung im Fachsystem; hier steht nur deren Stand.</p>
            @if (v.rechte.bearbeiten && v.fachvorgaenge.length) {
              <form class="formular-dicht inline" (submit)="$event.preventDefault(); fachvorgang()" aria-label="Antrag verknüpfen">
                <label for="vd-fach-wahl" class="sr-only">Antrag</label>
                <select id="vd-fach-wahl" name="fach" [(ngModel)]="eingabe.fach"><option value="">Keiner</option>
                  @for (x of v.fachvorgaenge; track x.id) { <option [value]="x.id">{{ x.nummer }} – {{ x.typText }} ({{ x.statusText }})</option> }</select>
                <button type="submit" class="btn klein" [disabled]="arbeitet() || eingabe.fach === (v.fachvorgangId ?? '')">Übernehmen</button>
              </form>
            }
          </section>

          <section class="vs-box" aria-labelledby="vd-dok">
            <h2 id="vd-dok">Dokumente</h2>
            <ul class="liste">
              @for (d of v.dokumente; track d.ref) {
                <li><span>{{ d.name }}</span><span class="leise klein">{{ d.herkunft }}@if (d.datum) { · {{ d.datum | datum }} } · zugeordnet von {{ d.zugeordnetVon }}</span>
                  @if (v.rechte.bearbeiten) { <button type="button" class="btn klein link" (click)="aktion('dokumente/entfernen', { ref: d.ref }, 'Zuordnung entfernt')">Zuordnung entfernen: {{ d.name }}</button> }</li>
              } @empty { <li class="leise">Keine Dokumente zugeordnet.</li> }
            </ul>
            @if (v.rechte.bearbeiten && v.verfuegbareDokumente.length) {
              <form class="formular-dicht inline" (submit)="$event.preventDefault(); dokument()" aria-label="Dokument zuordnen">
                <label for="vd-dok-wahl" class="sr-only">Dokument der Person</label>
                <select id="vd-dok-wahl" name="dok" [(ngModel)]="eingabe.dok"><option value="">Dokument der Person wählen</option>
                  @for (d of v.verfuegbareDokumente; track d.ref) { <option [value]="d.ref">{{ d.name }} ({{ d.herkunft }}{{ d.datum ? ', ' + (d.datum | datum) : '' }})</option> }</select>
                <button type="submit" class="btn klein" [disabled]="arbeitet() || !eingabe.dok">Zuordnen</button>
              </form>
            }
          </section>

          <section class="vs-box" aria-labelledby="vd-kommentare">
            <h2 id="vd-kommentare">Interne Kommentare</h2>
            <ul class="liste">
              @for (k of v.kommentare; track $index) { <li><span>{{ k.text }}</span><span class="leise klein">{{ k.von }} · {{ k.zeitpunkt | datum: true }}</span></li> }
              @empty { <li class="leise">Keine Kommentare.</li> }
            </ul>
            @if (v.rechte.bearbeiten) {
              <form class="formular-dicht" (submit)="$event.preventDefault(); kommentar()" aria-label="Kommentar schreiben">
                <div class="feld"><label for="vd-kommentar">Kommentar (nur intern sichtbar)</label>
                  <textarea id="vd-kommentar" name="kommentar" rows="2" [(ngModel)]="eingabe.kommentar" [attr.aria-invalid]="f()['text'] ? true : null"></textarea></div>
                <button type="submit" class="btn klein" [disabled]="arbeitet()">Kommentar speichern</button>
              </form>
            }
          </section>

          <section class="vs-box" aria-labelledby="vd-kontakte">
            <h2 id="vd-kontakte">Kontakte zum Vorgang</h2>
            <ul class="liste">
              @for (c of v.kontakte; track c.id) {
                <li><a [routerLink]="['/vertrieb/kontakte', c.id]">{{ c.betreff }}</a><span class="leise klein">{{ c.kanalText }} · {{ c.eingang | datum: true }} · {{ c.statusText }}</span></li>
              } @empty { <li class="leise">Keine Kontakte verknüpft.</li> }
            </ul>
          </section>
        </div>

        <section class="vs-box historie" aria-labelledby="vd-verlauf">
          <h2 id="vd-verlauf">Historie</h2>
          <ol class="liste verlauf">
            @for (e of verlauf(); track $index) {
              <li><span class="leise klein nowrap">{{ e.zeitpunkt | datum: true }}</span><span>{{ e.text }}</span><span class="leise klein">{{ e.von }}</span></li>
            }
          </ol>
        </section>
      </div>
    } @else if (!fehler()) { <p class="leise" role="status">Vorgang wird geladen …</p> }
  `,
  styles: [VS_STIL, VORGANG_STIL, `
    .vs-seitenkopf h1 { font-size: 1.2rem; }
    .marke.fertig { background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); }
    .schritte { display: flex; flex-wrap: wrap; gap: .25rem; list-style: none; padding: 0; margin: 0 0 .75rem; }
    .schritte li { display: flex; align-items: center; gap: .35rem; padding: .3rem .6rem; border: 1px solid var(--vp-rand); border-radius: 999px; background: var(--vp-flaeche); font-size: .85rem; color: var(--vp-text-leise); }
    .schritte li.ERLEDIGT { color: var(--vp-primaer-dunkel); }
    .schritte li.AKTUELL { background: var(--vp-primaer-dunkel); color: #fff; border-color: var(--vp-primaer-dunkel); font-weight: 600; }
    .schritte li.AKTUELL .leise { color: #d7ecea; }
    .punkt { width: 1rem; height: 1rem; border-radius: 50%; border: 1px solid currentColor; display: inline-grid; place-items: center; font-size: .7rem; }
    .raster { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: .75rem; align-items: start; }
    .historie { grid-column: 1 / -1; }
    @media (max-width: 1000px) { .raster { grid-template-columns: 1fr; } }
    .spalte { display: flex; flex-direction: column; gap: .75rem; min-width: 0; }
    .beschreibung { white-space: pre-line; margin: .25rem 0 0; }
    .liste { list-style: none; margin: 0 0 .5rem; padding: 0; }
    .liste li { display: flex; flex-direction: column; padding: .3rem 0; border-bottom: 1px solid var(--vp-rand); }
    .liste li.erledigt > span:first-child { text-decoration: line-through; color: var(--vp-text-leise); }
    .liste .btn.link { align-self: flex-start; padding-left: 0; }
    .verlauf li { display: grid; grid-template-columns: 9.5rem 1fr max-content; gap: .75rem; flex-direction: row; }
    @media (max-width: 760px) { .verlauf li { grid-template-columns: 1fr; gap: 0; } }
    .zurueck { margin-top: .5rem; }
    .inline { display: flex; gap: .4rem; align-items: center; }
    .inline select { flex: 1; min-width: 0; }
  `],
})
export class VorgangDetailComponent implements OnInit {
  private api = inject(VorgaengeApi);
  private route = inject(ActivatedRoute);
  private ui = inject(UiService);
  private sitzung = inject(SitzungService);

  readonly v = signal<Vorgangsdetail | null>(null);
  readonly katalog = signal<Vorgangskataloge | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly arbeitet = signal(false);
  readonly ich = computed(() => this.sitzung.benutzer()?.id ?? '');
  /** Versichertenübersicht und Kontakte: nicht für das Beschwerdemanagement */
  readonly kundensicht = computed(() => this.sitzung.benutzer()?.rolle !== 'BESCHWERDEMANAGEMENT');
  eingabe = this.leer(null);

  readonly frist = computed(() => { const v = this.v(); return v ? fristText(v) : ''; });
  readonly abtListe = computed(() => Object.entries(this.katalog()?.abteilungen ?? {}));
  readonly prioListe = computed(() => Object.entries(this.katalog()?.prioritaeten ?? {}));
  readonly zuweisbar = computed(() => (this.v()?.mitarbeitende ?? []).filter(m => !this.v()?.leistungsbezug || m.leistungsbezug));
  /** Neueste Einträge zuerst */
  readonly verlauf = computed(() => [...(this.v()?.verlauf ?? [])].reverse());

  private id = '';

  ngOnInit() {
    this.api.kataloge().then(k => this.katalog.set(k)).catch(() => undefined);
    this.route.paramMap.subscribe(p => {
      this.id = p.get('id') ?? '';
      this.laden();
    });
  }

  private leer(v: Vorgangsdetail | null) {
    return {
      zurueck: v?.zurueck[v.zurueck.length - 1] ?? '', zurueckGrund: '', abteilung: v?.abteilung ?? '', bearbeiterId: v?.bearbeiterId ?? '',
      prioritaet: v?.prioritaet ?? 'NORMAL', prioGrund: '', frist: '', fristGrund: '', vermerk: '', grund: '', massnahme: '',
      aufgabe: '', aufgabeWer: '', aufgabeFaellig: '', wvDatum: v?.wiedervorlage?.datum ?? '', wvText: v?.wiedervorlage?.text ?? '',
      fach: v?.fachvorgangId ?? '', dok: '', kommentar: '',
    };
  }

  setzen(v: Vorgangsdetail) {
    this.v.set(v);
    this.eingabe = this.leer(v);
  }

  async laden() {
    this.fehler.set(null);
    try {
      this.setzen(await this.api.detail(this.id));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  schrittName(code: string) {
    return this.v()?.schritte.find(s => s.code === code)?.name ?? code;
  }

  /** Führt eine Aktion aus; Feldfehler erscheinen am Feld, sonst als Hinweis. */
  async aktion(pfad: string, d: object, erfolg: string, methode: 'post' | 'wiedervorlage' | 'fachvorgang' = 'post') {
    this.f.set({});
    this.arbeitet.set(true);
    try {
      const v = methode === 'post' ? await this.api.aktion(this.id, pfad, d) : await this.api.setzen(this.id, methode, d);
      this.setzen(v);
      this.ui.erfolg(erfolg);
    } catch (e) {
      const x = fehlerAus(e);
      if (Object.keys(x.felder).length) this.f.set(x.felder);
      this.ui.fehler(x.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  zurueckSetzen() {
    this.aktion('schritt', { schritt: this.eingabe.zurueck, begruendung: this.eingabe.zurueckGrund }, `Zurück zu „${this.schrittName(this.eingabe.zurueck)}“`);
  }

  zuweisen() {
    this.aktion('zustaendigkeit', { abteilung: this.eingabe.abteilung, bearbeiterId: this.eingabe.bearbeiterId }, 'Zuständigkeit gespeichert');
  }

  uebernehmen() {
    this.aktion('zustaendigkeit', { bearbeiterId: this.ich() }, 'Vorgang übernommen');
  }

  prioritaet() {
    this.aktion('prioritaet', { prioritaet: this.eingabe.prioritaet, begruendung: this.eingabe.prioGrund }, 'Priorität geändert');
  }

  fristSetzen() {
    this.aktion('frist', { frist: this.eingabe.frist, begruendung: this.eingabe.fristGrund }, 'Frist geändert');
  }

  abschliessen() {
    this.aktion('abschluss', { vermerk: this.eingabe.vermerk }, 'Vorgang abgeschlossen');
  }

  wiedereroeffnen() {
    this.aktion('wiedereroeffnung', { grund: this.eingabe.grund }, 'Vorgang wiedereröffnet');
  }

  quittieren() {
    this.aktion('eskalation/quittung', { massnahme: this.eingabe.massnahme }, 'Eskalation übernommen');
  }

  aufgabe() {
    this.aktion('aufgaben', { text: this.eingabe.aufgabe, zustaendigId: this.eingabe.aufgabeWer, faellig: this.eingabe.aufgabeFaellig }, 'Aufgabe angelegt');
  }

  kommentar() {
    this.aktion('kommentare', { text: this.eingabe.kommentar }, 'Kommentar gespeichert');
  }

  dokument() {
    this.aktion('dokumente', { ref: this.eingabe.dok }, 'Dokument zugeordnet');
  }

  wiedervorlage() {
    this.aktion('', { datum: this.eingabe.wvDatum, text: this.eingabe.wvText }, 'Wiedervorlage gesetzt', 'wiedervorlage');
  }

  wiedervorlageEntfernen() {
    this.aktion('', {}, 'Wiedervorlage entfernt', 'wiedervorlage');
  }

  fachvorgang() {
    this.aktion('', { fachvorgangId: this.eingabe.fach }, this.eingabe.fach ? 'Antrag verknüpft' : 'Verknüpfung entfernt', 'fachvorgang');
  }
}

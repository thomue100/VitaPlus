import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { laufzeit } from '../../core/laufzeit';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import {
  dauer, Kontaktkataloge, Kontaktliste, Kontaktstatistik, KundenApi, NeuerKontakt, Rueckruf, Telefonie, ZUORDNUNG_TEXT,
} from './kunden-api.service';

type Ansicht = 'eingang' | 'telefonie' | 'rueckrufe' | 'statistik';

/**
 * Kontaktcenter (Omnichannel): Eingangskorb aller Kanäle, simulierte Telefonie mit Warteschlangen, Rückrufliste und Statistik.
 * Die Ansicht steht in der URL (?ansicht=…); aktualisiert wird auf Knopfdruck.
 */
@Component({
  selector: 'vs-kontakte',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Kontakte</h1>
      <span class="leise klein">Alle Kanäle an einer Stelle</span>
      <div class="rechts">
        <button type="button" class="btn klein" (click)="laden()" [disabled]="arbeitet()"><vp-symbol name="refresh-cw" [groesse]="15" /> Aktualisieren</button>
      </div>
    </div>
    <nav class="ansichten" aria-label="Bereiche des Kontaktcenters">
      @for (a of ansichten; track a[0]) {
        <a [routerLink]="[]" [queryParams]="{ ansicht: a[0] === 'eingang' ? null : a[0] }" [attr.aria-current]="ansicht() === a[0] ? 'page' : null">
          <vp-symbol [name]="a[2]" [groesse]="15" /> {{ a[1] }}@if (a[0] === 'eingang' && liste(); as l) { <span class="zahl">{{ l.neu }} neu</span> }
          @if (a[0] === 'telefonie' && liste(); as l) { @if (l.wartend) { <span class="zahl warn">{{ l.wartend }} wartend</span> } }</a>
      }
    </nav>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @switch (ansicht()) {
      @case ('eingang') {
        <form class="vs-filter" (submit)="$event.preventDefault(); filtern()" aria-label="Kontakte filtern">
          <div class="feld"><label for="kf-status">Status</label>
            <select id="kf-status" name="status" [(ngModel)]="filter.status">
              <option value="OFFEN">Offen</option><option value="NEU">Neu – nicht zugeordnet</option><option value="IN_BEARBEITUNG">In Bearbeitung</option>
              <option value="WEITERGELEITET">Weitergeleitet</option><option value="ERLEDIGT">Erledigt</option><option value="ALLE">Alle</option></select></div>
          <div class="feld"><label for="kf-kanal">Kanal</label>
            <select id="kf-kanal" name="kanal" [(ngModel)]="filter.kanal"><option value="">Alle Kanäle</option>
              @for (k of kanalListe(); track k[0]) { <option [value]="k[0]">{{ k[1] }}</option> }</select></div>
          <div class="feld breit"><label for="kf-q">Suche</label>
            <input id="kf-q" name="q" type="search" [(ngModel)]="filter.q" placeholder="Nummer, Name, Absender, Betreff, Vorgang" /></div>
          <button type="submit" class="btn klein primaer"><vp-symbol name="search" [groesse]="15" /> Anzeigen</button>
          <button type="button" class="btn klein" (click)="erfassenOeffnen()" [attr.aria-expanded]="erfassen()"><vp-symbol name="plus" [groesse]="15" /> Kontakt erfassen</button>
          @if (demo) {
            <span class="demo-eingang">
              <label for="kf-demo" class="sr-only">Kanal des Beispiel-Eingangs</label>
              <select id="kf-demo" name="demoKanal" [(ngModel)]="demoKanal">
                @for (k of demoKanaele; track k) { <option [value]="k">{{ katalog()?.kanaele?.[k] ?? k }}</option> }
                <option value="EMAIL_STUDIUM">E-Mail mit Anhang (Studienbescheinigung)</option></select>
              <button type="button" class="btn klein" (click)="eingangSimulieren()" [disabled]="arbeitet()"><vp-symbol name="inbox" [groesse]="15" /> Demo: Eingang simulieren</button>
            </span>
          }
        </form>

        @if (erfassen()) {
          <section class="vs-box erfassen" aria-labelledby="ke-titel">
            <h2 id="ke-titel">Kontakt erfassen</h2>
            <form (submit)="$event.preventDefault(); erfassenSpeichern()" class="formular-dicht" aria-label="Kontakt erfassen">
              <div class="drei">
                <div class="feld"><label for="ke-kanal">Kanal <span aria-hidden="true">*</span></label>
                  <select id="ke-kanal" name="kanal" [(ngModel)]="neu.kanal" [attr.aria-invalid]="eFehler()['kanal'] ? true : null">
                    @for (k of kanalListe(); track k[0]) { <option [value]="k[0]">{{ k[1] }}</option> }</select></div>
                <div class="feld"><label for="ke-richtung">Richtung</label>
                  <select id="ke-richtung" name="richtung" [(ngModel)]="neu.richtung"><option value="EIN">eingehend</option><option value="AUS">ausgehend</option></select></div>
                <div class="feld"><label for="ke-anliegen">Anliegen</label>
                  <select id="ke-anliegen" name="anliegen" [(ngModel)]="neu.anliegen"><option value="">automatisch erkennen</option>
                    @for (a of anliegenListe(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
              </div>
              <div class="feld"><label for="ke-betreff">Betreff <span aria-hidden="true">*</span></label>
                <input id="ke-betreff" name="betreff" maxlength="150" [(ngModel)]="neu.betreff" [attr.aria-invalid]="eFehler()['betreff'] ? true : null" [attr.aria-describedby]="eFehler()['betreff'] ? 'ke-betreff-f' : null" />
                @if (eFehler()['betreff']) { <span id="ke-betreff-f" class="feldfehler">{{ eFehler()['betreff'] }}</span> }</div>
              <div class="feld"><label for="ke-inhalt">Inhalt bzw. Gesprächsnotiz</label>
                <textarea id="ke-inhalt" name="inhalt" rows="3" maxlength="5000" [(ngModel)]="neu.inhalt"></textarea></div>
              <div class="drei">
                <div class="feld"><label for="ke-name">Absender: Name</label><input id="ke-name" name="name" [(ngModel)]="absender.name" autocomplete="off" /></div>
                <div class="feld"><label for="ke-email">Absender: E-Mail</label><input id="ke-email" name="email" type="email" [(ngModel)]="absender.email" autocomplete="off" /></div>
                <div class="feld"><label for="ke-tel">Absender: Telefon</label><input id="ke-tel" name="telefon" [(ngModel)]="absender.telefon" autocomplete="off" [attr.aria-invalid]="eFehler()['absender.telefon'] ? true : null" />
                  @if (eFehler()['absender.telefon']) { <span class="feldfehler">{{ eFehler()['absender.telefon'] }}</span> }</div>
              </div>
              <div class="drei">
                <div class="feld"><label for="ke-kunde">Kunden-ID (optional)</label>
                  <input id="ke-kunde" name="kundenId" [(ngModel)]="neu.kundenId" placeholder="K-… oder I-…" aria-describedby="ke-kunde-h" [attr.aria-invalid]="eFehler()['kundenId'] ? true : null" />
                  <span id="ke-kunde-h" class="leise klein">Ohne Angabe ordnet das Kontaktcenter über E-Mail, Telefon oder Versichertennummer zu.</span></div>
                <label class="auswahl unten"><input type="checkbox" name="erledigt" [(ngModel)]="neu.erledigt" /> Bereits erledigt</label>
              </div>
              @if (eMeldung()) { <div class="hinweis fehler" role="alert">{{ eMeldung() }}</div> }
              <div class="knoepfe">
                <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Erfassen</button>
                <button type="button" class="btn klein" (click)="erfassen.set(false)">Abbrechen</button>
              </div>
            </form>
          </section>
        }

        @if (liste(); as l) {
          <p class="leise klein" role="status">{{ l.kontakte.length }} Kontakte · {{ l.neu }} nicht zugeordnet · {{ l.offen }} offen</p>
          <div class="tabelle-wrapper vs-box" style="padding:0">
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">Kontakte, neueste zuerst</caption>
              <thead><tr><th scope="col">Eingang</th><th scope="col">Nr.</th><th scope="col">Kanal</th><th scope="col">Betreff</th><th scope="col">Person</th>
                <th scope="col">Anliegen</th><th scope="col">Vorgang</th><th scope="col">Status</th></tr></thead>
              <tbody>
                @for (c of l.kontakte; track c.id) {
                  <tr class="klickbar" (click)="oeffnen(c.id)">
                    <td class="nowrap">{{ c.eingang | datum: true }}</td>
                    <td class="nowrap leise">{{ c.id }}</td>
                    <td class="nowrap">{{ c.kanalText }}@if (c.richtung === 'AUS') { <span class="leise"> · aus</span> }</td>
                    <td><a class="zeile" [routerLink]="['/vertrieb/kontakte', c.id]" (click)="$event.stopPropagation()" [class.leise]="c.geschuetzt">{{ c.betreff }}</a></td>
                    <td>@if (c.kundenId) { {{ c.kundenName }} <span class="leise klein">· {{ zuordnungText[c.zuordnung?.art ?? ''] ?? '' }}</span> }
                      @else { <span class="leise">{{ c.absender.name || c.absender.email || c.absender.telefon || '–' }}</span> }</td>
                    <td>{{ c.anliegenText }}@if (c.ki?.status === 'OFFEN') { <span class="ki-marke">KI<span class="sr-only">-Vorschlag, noch nicht bestätigt</span></span> }@if (c.ki?.dringlichkeit?.stufe === 'HOCH') { <span class="dringend">dringend</span> }</td>
                    <td class="nowrap">{{ c.vorgangNummer ?? '' }}</td>
                    <td class="nowrap"><span class="status" [class]="'status ' + c.status">{{ c.statusText }}</span></td>
                  </tr>
                } @empty { <tr><td colspan="8" class="leise">Keine Kontakte für diese Auswahl.</td></tr> }
              </tbody>
            </table>
          </div>
        }
      }

      @case ('telefonie') {
        @if (tel(); as t) {
          <div class="raster2">
            <section class="vs-box" aria-labelledby="tw-titel">
              <h2 id="tw-titel">Warteschlangen</h2>
              <table class="tabelle vs-tabelle">
                <caption class="sr-only">Warteschlangen mit wartenden Anrufen</caption>
                <thead><tr><th scope="col">Warteschlange</th><th scope="col">Wartend</th><th scope="col">Längste Wartezeit</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
                <tbody>
                  @for (w of t.warteschlangen; track w.code) {
                    <tr>
                      <td>{{ w.text }}@if (!w.darf) { <span class="leise klein"> · nur Kundenberatung</span> }</td>
                      <td>{{ w.wartend }}</td>
                      <td>{{ w.wartend ? dauer(w.laengsteWartezeitSek) : '–' }}</td>
                      <td><button type="button" class="btn klein" (click)="annehmen(w.code)" [disabled]="!w.darf || !w.wartend || !!t.gespraech || arbeitet()"
                        [attr.aria-label]="'Nächsten Anruf aus ' + w.text + ' annehmen'"><vp-symbol name="phone" [groesse]="15" /> Annehmen</button></td>
                    </tr>
                  }
                </tbody>
              </table>
              @if (t.anrufe.length) {
                <h3>Wartende Anrufe</h3>
                <ul class="liste-ohne zeilen klein">
                  @for (a of t.anrufe; track a.id) {
                    <li>{{ a.rufnummer }} · {{ a.warteschlangeText }} · wartet {{ dauer(a.wartetSek) }}@if (a.weitergeleitet) { · weitergeleitet }</li>
                  }
                </ul>
              }
              <p class="leise klein"><vp-symbol name="info" [groesse]="14" /> Gespräche werden nicht aufgezeichnet. Eine Aufzeichnung wäre nur mit Einwilligung aller Beteiligten zulässig (§ 201 StGB) und ist hier nicht vorgesehen.</p>
            </section>

            <div class="spalte">
              <section class="vs-box" aria-labelledby="tg-titel">
                <h2 id="tg-titel">Mein Gespräch</h2>
                @if (t.gespraech; as g) {
                  <p><strong>{{ g.anruf?.rufnummer }}</strong> · {{ g.anruf?.warteschlangeText }} · läuft seit {{ dauer(g.anruf?.laeuftSek) }}</p>
                  <p>{{ g.kundenId ? g.kundenName + ' (identifiziert)' : 'Noch nicht identifiziert' }}</p>
                  <a class="btn klein primaer" [routerLink]="['/vertrieb/kontakte', g.id]"><vp-symbol name="headset" [groesse]="15" /> Zum Gespräch</a>
                } @else { <p class="leise klein">Kein laufendes Gespräch.</p> }
              </section>

              @if (demo) {
                <section class="vs-box" aria-labelledby="ts-titel">
                  <h2 id="ts-titel">Demo: Anruf simulieren</h2>
                  <form (submit)="$event.preventDefault(); anrufSimulieren()" class="formular-dicht" aria-label="Eingehenden Anruf simulieren">
                    <div class="zwei">
                      <div class="feld"><label for="ts-nr">Rufnummer</label>
                        <input id="ts-nr" name="rufnummer" [(ngModel)]="anruf.rufnummer" list="ts-nummern" autocomplete="off" aria-describedby="ts-nr-h" [attr.aria-invalid]="aFehler() ? true : null" />
                        <datalist id="ts-nummern"><option value="030 1234567">Anna Schmidt</option><option value="0152 9876543">Max Mustermann</option>
                          <option value="089 445566">Erika Weber</option><option value="0170 1112233">unbekannt</option></datalist>
                        <span id="ts-nr-h" class="leise klein">Bekannte Nummern: 030 1234567, 0152 9876543, 089 445566</span>
                        @if (aFehler()) { <span class="feldfehler">{{ aFehler() }}</span> }</div>
                      <div class="feld"><label for="ts-ws">Warteschlange</label>
                        <select id="ts-ws" name="warteschlange" [(ngModel)]="anruf.warteschlange">
                          @for (w of t.warteschlangen; track w.code) { <option [value]="w.code">{{ w.text }}</option> }</select></div>
                    </div>
                    <button type="submit" class="btn klein" [disabled]="arbeitet()"><vp-symbol name="phone" [groesse]="15" /> Eingehenden Anruf simulieren</button>
                  </form>
                </section>
              }

              <section class="vs-box" aria-labelledby="th-titel">
                <h2 id="th-titel">Heute</h2>
                <dl class="werte">
                  <dt>Eingegangen</dt><dd>{{ t.heute.eingegangen }}</dd>
                  <dt>Angenommen</dt><dd>{{ t.heute.angenommen }}</dd>
                  <dt>Ø Wartezeit</dt><dd>{{ dauer(t.heute.wartezeitDurchschnittSek) }}</dd>
                  <dt>Ø Gesprächsdauer</dt><dd>{{ dauer(t.heute.gespraechsdauerDurchschnittSek) }}</dd>
                  <dt>Servicelevel</dt><dd>{{ t.heute.servicelevelProzent === null ? '–' : t.heute.servicelevelProzent + ' %' }} <span class="leise klein">(angenommen in ≤ {{ katalog()?.servicelevelSekunden ?? 20 }} s)</span></dd>
                  <dt>Weitergeleitet</dt><dd>{{ t.heute.weitergeleitet }}</dd>
                </dl>
              </section>
            </div>
          </div>
        }
      }

      @case ('rueckrufe') {
        <div class="vs-filter">
          <fieldset class="feld"><legend class="sr-only">Auswahl</legend>
            <label class="auswahl"><input type="radio" name="rr-alle" [value]="false" [ngModel]="rrAlle()" (ngModelChange)="rrAlle.set($event); rueckrufeLaden()" /> Offen – meine und Team</label>
            <label class="auswahl"><input type="radio" name="rr-alle" [value]="true" [ngModel]="rrAlle()" (ngModelChange)="rrAlle.set($event); rueckrufeLaden()" /> Alle, auch abgeschlossene</label>
          </fieldset>
          <span class="leise klein">Rückrufe vereinbaren Sie in der Versichertenübersicht. Nach {{ katalog()?.rueckruf?.maxVersuche ?? 3 }} erfolglosen Versuchen endet der Rückruf.</span>
        </div>
        <div class="tabelle-wrapper vs-box" style="padding:0">
          <table class="tabelle vs-tabelle">
            <caption class="sr-only">Rückrufe nach Fälligkeit</caption>
            <thead><tr><th scope="col">Fällig</th><th scope="col">Person</th><th scope="col">Telefon</th><th scope="col">Anliegen</th><th scope="col">Zuständig</th>
              <th scope="col">Versuche</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
            <tbody>
              @for (r of rueckrufe(); track r.id) {
                <tr [class.ueberfaellig]="r.ueberfaellig">
                  <td class="nowrap">{{ r.datum | datum }}, {{ r.von }}–{{ r.bis }}
                    @if (r.ueberfaellig) { <span class="rot klein"> · überfällig</span> } @else if (r.faellig) { <span class="gut klein"> · jetzt fällig</span> }</td>
                  <td><a [routerLink]="['/vertrieb/kunden', r.kundenId]">{{ r.kundenName }}</a><div class="leise klein">{{ r.id }}</div></td>
                  <td class="nowrap">{{ r.telefon }}</td>
                  <td>{{ r.anliegenText }}@if (r.notiz) { <div class="leise klein">{{ r.notiz }}</div> }</td>
                  <td>{{ r.zustaendig }}</td>
                  <td>{{ r.versuche.length }}/{{ katalog()?.rueckruf?.maxVersuche ?? 3 }}</td>
                  <td>{{ r.statusText }}</td>
                  <td>
                    @if (r.status === 'OFFEN') {
                      @if (versuchId() === r.id) {
                        <form (submit)="$event.preventDefault(); versuchSpeichern(r)" class="formular-dicht versuch" [attr.aria-label]="'Rückrufversuch ' + r.id + ' festhalten'">
                          <fieldset class="feld"><legend>Ergebnis</legend>
                            <label class="auswahl"><input type="radio" name="ergebnis" value="ERREICHT" [(ngModel)]="versuch.ergebnis" /> Erreicht</label>
                            <label class="auswahl"><input type="radio" name="ergebnis" value="NICHT_ERREICHT" [(ngModel)]="versuch.ergebnis" /> Nicht erreicht</label></fieldset>
                          <div class="feld"><label [for]="'rv-notiz-' + r.id">Notiz</label><textarea [id]="'rv-notiz-' + r.id" name="notiz" rows="2" [(ngModel)]="versuch.notiz"></textarea></div>
                          @if (vMeldung()) { <span class="feldfehler" role="alert">{{ vMeldung() }}</span> }
                          <div class="knoepfe"><button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Speichern</button>
                            <button type="button" class="btn klein" (click)="versuchId.set(null)">Abbrechen</button></div>
                        </form>
                      } @else {
                        <button type="button" class="btn klein" (click)="versuchStarten(r)" [attr.aria-label]="'Ergebnis des Rückrufs ' + r.id + ' erfassen'"><vp-symbol name="phone" [groesse]="15" /> Ergebnis</button>
                      }
                    }
                  </td>
                </tr>
              } @empty { <tr><td colspan="8" class="leise">Keine Rückrufe.</td></tr> }
            </tbody>
          </table>
        </div>
      }

      @case ('statistik') {
        <div class="vs-filter">
          <div class="feld"><label for="st-tage">Zeitraum</label>
            <select id="st-tage" [ngModel]="tage()" (ngModelChange)="tage.set(+$event); statistikLaden()">
              <option [value]="1">Heute</option><option [value]="7">Letzte 7 Tage</option><option [value]="30">Letzte 30 Tage</option></select></div>
          @if (stat(); as s) { <span class="leise klein">{{ s.von | datum }} bis {{ s.bis | datum }}</span> }
        </div>
        @if (stat(); as s) {
          <div class="raster3">
            <section class="vs-box" aria-labelledby="st-kanal">
              <h2 id="st-kanal">Eingänge nach Kanal</h2>
              <table class="tabelle vs-tabelle balken">
                <caption class="sr-only">Eingehende Kontakte je Kanal</caption>
                <thead><tr><th scope="col">Kanal</th><th scope="col">Anzahl</th></tr></thead>
                <tbody>
                  @for (k of kanalListe(); track k[0]) {
                    <tr><td>{{ k[1] }}</td><td><span class="balken-wert" [style.width.%]="anteil(s.eingehendNachKanal[k[0]], maxKanal())"></span> {{ s.eingehendNachKanal[k[0]] }}</td></tr>
                  }
                </tbody>
                <tfoot><tr><th scope="row">Eingehend gesamt</th><td>{{ s.eingehend }} <span class="leise klein">· ausgehend {{ s.ausgehend }}</span></td></tr></tfoot>
              </table>
            </section>
            <section class="vs-box" aria-labelledby="st-tel">
              <h2 id="st-tel">Telefonie</h2>
              <dl class="werte">
                <dt>Eingegangen</dt><dd>{{ s.anrufe.eingegangen }}</dd>
                <dt>Angenommen</dt><dd>{{ s.anrufe.angenommen }}</dd>
                <dt>Ø Wartezeit</dt><dd>{{ dauer(s.anrufe.wartezeitDurchschnittSek) }}</dd>
                <dt>Ø Gesprächsdauer</dt><dd>{{ dauer(s.anrufe.gespraechsdauerDurchschnittSek) }}</dd>
                <dt>Servicelevel</dt><dd>{{ s.anrufe.servicelevelProzent === null ? '–' : s.anrufe.servicelevelProzent + ' %' }}</dd>
                <dt>Identifiziert</dt><dd>{{ s.anrufe.identifiziert }}</dd>
                <dt>Weitergeleitet</dt><dd>{{ s.anrufe.weitergeleitet }}</dd>
              </dl>
              <h3>Rückrufe (aktueller Stand)</h3>
              <dl class="werte">
                <dt>Offen</dt><dd>{{ s.rueckrufe.offen }}@if (s.rueckrufe.ueberfaellig) { <span class="rot"> · {{ s.rueckrufe.ueberfaellig }} überfällig</span> }</dd>
                <dt>Erreicht</dt><dd>{{ s.rueckrufe.erreicht }}</dd>
                <dt>Nicht erreicht</dt><dd>{{ s.rueckrufe.nichtErreicht }}</dd>
              </dl>
            </section>
            <section class="vs-box" aria-labelledby="st-bearb">
              <h2 id="st-bearb">Bearbeitung</h2>
              <h3>Zuordnung eingehender Kontakte</h3>
              <dl class="werte">
                <dt>Automatisch</dt><dd>{{ s.zuordnung.AUTOMATISCH }}</dd>
                <dt>Nach Identifikation</dt><dd>{{ s.zuordnung.IDENTIFIZIERT }}</dd>
                <dt>Von Hand</dt><dd>{{ s.zuordnung.MANUELL }}</dd>
                <dt>Noch offen</dt><dd>{{ s.zuordnung.offen }}</dd>
              </dl>
              <h3>Status</h3>
              <dl class="werte">
                @for (st of statusListe(); track st[0]) { <dt>{{ st[1] }}</dt><dd>{{ s.status[st[0]] }}</dd> }
              </dl>
              <h3>Weiterleitungen</h3>
              <dl class="werte">
                @for (a of abteilungListe(); track a[0]) { @if (s.weiterleitungen[a[0]]) { <dt>{{ a[1] }}</dt><dd>{{ s.weiterleitungen[a[0]] }}</dd> } }
                <dt>Doppelte Anliegen</dt><dd>{{ s.doppelErkannt }}</dd>
                <dt>Eingangsbestätigungen</dt><dd>{{ s.eingangsbestaetigungen }}</dd>
              </dl>
            </section>
          </div>
        }
      }
    }
  `,
  styles: [VS_STIL, `
    .ki-marke { background: #6b4fbb; color: #fff; border-radius: 999px; padding: 0 .4rem; font-size: .72rem; font-weight: 600; margin-left: .3rem; }
    .dringend { color: #8a1c1c; font-weight: 600; font-size: .78rem; margin-left: .3rem; }
    .ansichten { display: flex; flex-wrap: wrap; gap: .25rem; border-bottom: 1px solid var(--vp-rand); margin-bottom: .75rem; }
    .ansichten a { display: inline-flex; align-items: center; gap: .3rem; padding: .4rem .75rem; border: 1px solid transparent; border-bottom: none;
      border-radius: var(--vp-radius-klein) var(--vp-radius-klein) 0 0; color: var(--vp-text-leise); text-decoration: none; }
    .ansichten a[aria-current=page] { background: var(--vp-flaeche); border-color: var(--vp-rand); color: var(--vp-text); font-weight: 600; margin-bottom: -1px; }
    .zahl { font-size: .72rem; background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); border-radius: 999px; padding: 0 .4rem; font-weight: 600; }
    .zahl.warn { background: var(--vp-warnung-hell); color: #5c3c00; }
    .vs-filter .feld.breit { flex: 1 1 260px; }
    .demo-eingang { display: inline-flex; gap: .4rem; align-items: center; margin-left: auto; }
    .demo-eingang select { padding: .3rem .45rem; font-size: .875rem; }
    .erfassen { margin-bottom: .75rem; }
    .formular-dicht .feld { margin-bottom: .45rem; }
    .formular-dicht input, .formular-dicht select, .formular-dicht textarea { padding: .3rem .45rem; font-size: .875rem; }
    .formular-dicht fieldset { border: 0; padding: 0; margin: 0 0 .45rem; }
    .formular-dicht legend { font-size: .8rem; font-weight: 600; color: var(--vp-text-leise); }
    .drei { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; align-items: start; }
    .zwei { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
    @media (max-width: 760px) { .drei, .zwei { grid-template-columns: 1fr; } }
    .auswahl.unten { align-self: end; margin-bottom: .6rem; }
    .knoepfe { display: flex; gap: .5rem; }
    .status { font-size: .78rem; font-weight: 600; padding: .05rem .4rem; border-radius: var(--vp-radius-klein); border: 1px solid var(--vp-rand); }
    .status.NEU { background: var(--vp-warnung-hell); color: #5c3c00; }
    .status.ZUGEORDNET, .status.IN_BEARBEITUNG { background: var(--vp-info-hell); color: #12395e; }
    .status.WEITERGELEITET { background: #efe9f8; color: #3f2a6b; }
    .status.ERLEDIGT { background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); }
    .status.IM_GESPRAECH, .status.WARTEND { background: var(--vp-fehler-hell, #fde8e8); color: #7a1d1d; }
    .raster2 { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: .75rem; align-items: start; }
    .raster3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .75rem; align-items: start; }
    @media (max-width: 1000px) { .raster2, .raster3 { grid-template-columns: 1fr; } }
    .spalte { display: flex; flex-direction: column; gap: .75rem; min-width: 0; }
    h3 { font-size: .9rem; margin: .75rem 0 .25rem; }
    .werte { display: grid; grid-template-columns: max-content 1fr; gap: .2rem .75rem; margin: 0 0 .5rem; font-size: .875rem; }
    .werte dt { color: var(--vp-text-leise); }
    .werte dd { margin: 0; }
    .zeilen li { padding: .25rem 0; border-bottom: 1px solid var(--vp-rand); }
    tr.ueberfaellig td:first-child { box-shadow: inset 3px 0 0 var(--vp-fehler); }
    .versuch { min-width: 14rem; }
    .balken td:last-child { white-space: nowrap; }
    .balken-wert { display: inline-block; height: .6rem; background: var(--vp-primaer); border-radius: 2px; vertical-align: middle; max-width: 8rem; margin-right: .3rem; }
    .gut { color: var(--vp-erfolg); font-weight: 600; }
    .rot { color: var(--vp-fehler); font-weight: 600; }
  `],
})
export class KontakteComponent implements OnInit {
  private api = inject(KundenApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ui = inject(UiService);
  readonly demo = laufzeit.demo;
  readonly dauer = dauer;
  readonly zuordnungText = ZUORDNUNG_TEXT;
  readonly ansichten: [Ansicht, string, string][] = [['eingang', 'Eingang', 'inbox'], ['telefonie', 'Telefonie', 'headset'],
    ['rueckrufe', 'Rückrufe', 'phone'], ['statistik', 'Statistik', 'gauge']];
  readonly demoKanaele = ['EMAIL', 'DIGITALER_POSTEINGANG', 'BRIEF', 'WEBSITE', 'LIVECHAT', 'CHATBOT', 'APP'];

  readonly ansicht = signal<Ansicht>('eingang');
  readonly katalog = signal<Kontaktkataloge | null>(null);
  readonly liste = signal<Kontaktliste | null>(null);
  readonly tel = signal<Telefonie | null>(null);
  readonly rueckrufe = signal<Rueckruf[]>([]);
  readonly stat = signal<Kontaktstatistik | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly arbeitet = signal(false);
  readonly erfassen = signal(false);
  readonly eFehler = signal<Record<string, string>>({});
  readonly eMeldung = signal<string | null>(null);
  readonly aFehler = signal<string | null>(null);
  readonly rrAlle = signal(false);
  readonly versuchId = signal<string | null>(null);
  readonly vMeldung = signal<string | null>(null);
  readonly tage = signal(7);

  filter = { status: 'OFFEN', kanal: '', q: '' };
  neu: NeuerKontakt = this.leererKontakt();
  absender = { name: '', email: '', telefon: '' };
  demoKanal = 'EMAIL';
  anruf = { rufnummer: '030 1234567', warteschlange: 'ALLGEMEIN' };
  versuch: { ergebnis: 'ERREICHT' | 'NICHT_ERREICHT'; notiz: string } = { ergebnis: 'NICHT_ERREICHT', notiz: '' };

  readonly kanalListe = computed(() => Object.entries(this.katalog()?.kanaele ?? {}));
  readonly anliegenListe = computed(() => Object.entries(this.katalog()?.anliegen ?? {}));
  readonly statusListe = computed(() => Object.entries(this.katalog()?.status ?? {}));
  readonly abteilungListe = computed(() => Object.entries(this.katalog()?.abteilungen ?? {}));
  readonly maxKanal = computed(() => Math.max(1, ...Object.values(this.stat()?.eingehendNachKanal ?? {})));

  ngOnInit() {
    this.api.kataloge().then(k => this.katalog.set(k)).catch(e => this.fehler.set(fehlerAus(e).text));
    this.route.queryParamMap.subscribe(p => {
      const a = p.get('ansicht') as Ansicht | null;
      this.ansicht.set(a && ['telefonie', 'rueckrufe', 'statistik'].includes(a) ? a : 'eingang');
      this.filter.status = p.get('status') ?? 'OFFEN';
      this.filter.kanal = p.get('kanal') ?? '';
      this.filter.q = p.get('q') ?? '';
      this.laden();
    });
  }

  private leererKontakt(): NeuerKontakt {
    return { kanal: 'GESCHAEFTSSTELLE', richtung: 'EIN', betreff: '', inhalt: '', anliegen: '', kundenId: '', erledigt: false };
  }

  anteil(wert: number | undefined, max: number) {
    return Math.round(100 * (wert ?? 0) / max);
  }

  async laden() {
    this.fehler.set(null);
    try {
      const liste = this.api.kontakte({ status: this.filter.status, kanal: this.filter.kanal, q: this.filter.q });
      switch (this.ansicht()) {
        case 'telefonie': this.tel.set(await this.api.telefonie()); break;
        case 'rueckrufe': await this.rueckrufeLaden(); break;
        case 'statistik': await this.statistikLaden(); break;
      }
      this.liste.set(await liste);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  filtern() {
    this.router.navigate([], { queryParams: { status: this.filter.status === 'OFFEN' ? null : this.filter.status, kanal: this.filter.kanal || null, q: this.filter.q || null } });
  }

  oeffnen(id: string) {
    this.router.navigate(['/vertrieb/kontakte', id]);
  }

  erfassenOeffnen() {
    this.neu = this.leererKontakt();
    this.absender = { name: '', email: '', telefon: '' };
    this.eFehler.set({});
    this.eMeldung.set(null);
    this.erfassen.set(true);
    setTimeout(() => document.getElementById('ke-kanal')?.focus());
  }

  async erfassenSpeichern() {
    this.eFehler.set({});
    this.eMeldung.set(null);
    if (!this.neu.betreff.trim()) {
      this.eFehler.set({ betreff: 'Bitte geben Sie einen Betreff an.' });
      document.getElementById('ke-betreff')?.focus();
      return;
    }
    this.arbeitet.set(true);
    try {
      const a = Object.fromEntries(Object.entries(this.absender).filter(([, v]) => v.trim()));
      const d = await this.api.kontaktErfassen({ ...this.neu, absender: a, kundenId: this.neu.kundenId?.trim() || undefined, anliegen: this.neu.anliegen || undefined });
      this.ui.erfolg(`Kontakt ${d.id} erfasst.`);
      this.router.navigate(['/vertrieb/kontakte', d.id]);
    } catch (e) {
      const f = fehlerAus(e);
      if (f.feld) this.eFehler.set({ [f.feld]: f.text, ...f.felder });
      this.eMeldung.set(f.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async eingangSimulieren() {
    this.arbeitet.set(true);
    try {
      const d = await (this.demoKanal === 'EMAIL_STUDIUM' ? this.api.eingangSimulieren('EMAIL', 'EMAIL_STUDIUM') : this.api.eingangSimulieren(this.demoKanal));
      this.ui.erfolg(d.kundenId ? `Eingang ${d.id} – automatisch zugeordnet: ${d.kundenName}.` : `Eingang ${d.id} – nicht zugeordnet.`);
      await this.laden();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async anrufSimulieren() {
    this.aFehler.set(null);
    this.arbeitet.set(true);
    try {
      this.tel.set(await this.api.anrufSimulieren(this.anruf.rufnummer, this.anruf.warteschlange));
      this.liste.set(await this.api.kontakte({ status: this.filter.status }));
      this.ui.erfolg('Ein Anruf wartet in der Warteschlange.');
    } catch (e) {
      this.aFehler.set(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async annehmen(warteschlange: string) {
    this.arbeitet.set(true);
    try {
      const d = await this.api.annehmen(warteschlange);
      this.router.navigate(['/vertrieb/kontakte', d.id]);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
      await this.laden();
    } finally {
      this.arbeitet.set(false);
    }
  }

  async rueckrufeLaden() {
    try {
      this.rueckrufe.set(await this.api.rueckrufe(this.rrAlle()));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  async statistikLaden() {
    try {
      this.stat.set(await this.api.statistik(this.tage()));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  versuchStarten(r: Rueckruf) {
    this.versuch = { ergebnis: 'NICHT_ERREICHT', notiz: '' };
    this.vMeldung.set(null);
    this.versuchId.set(r.id);
    setTimeout(() => document.getElementById('rv-notiz-' + r.id)?.focus());
  }

  async versuchSpeichern(r: Rueckruf) {
    this.vMeldung.set(null);
    this.arbeitet.set(true);
    try {
      const neu = await this.api.rueckrufVersuch(r.id, this.versuch.ergebnis, this.versuch.notiz);
      this.versuchId.set(null);
      this.ui.erfolg(neu.status === 'OFFEN' ? 'Der Versuch ist festgehalten.' : neu.status === 'ERLEDIGT' ? 'Der Rückruf ist erledigt.'
        : 'Nach drei Versuchen ist der Rückruf beendet' + (neu.benachrichtigt ? '; die Person hat eine Nachricht im Postfach.' : '.'));
      await this.rueckrufeLaden();
    } catch (e) {
      this.vMeldung.set(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

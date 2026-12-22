import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { PassendesWissenComponent } from '../wissen/passendes-wissen.component';
import { GespraechsleitfadenComponent, Leitfadenstand } from '../servicecenter/gespraechsleitfaden.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { KiEntscheidung, KiVorschlagComponent } from '../assistenz/ki-vorschlag.component';
import { Dokumentaktion, KontaktDokumenteComponent } from './kontakt-dokumente.component';
import { KiZusammenfassungComponent } from './ki-zusammenfassung.component';
import { ART_TEXT, dauer, Kontaktdetail, Kontaktkataloge, KundenApi, Loesung, LOESUNG_TEXT, loesungFuer, MERKMAL_TEXT, Suchtreffer, ZUORDNUNG_TEXT } from './kunden-api.service';

/**
 * Ein Kontakt im Kontaktcenter: Inhalt, Zuordnung zu Person und offenem Vorgang, mögliche Doppel, Notizen, Weiterleitung,
 * Kommunikationsstatus und Eingangsbestätigung. Bei einem laufenden Anruf zusätzlich Identifikation und Gesprächsende;
 * nach erfolgreicher Identifikation öffnet sich die Versichertenübersicht.
 */
@Component({
  selector: 'vs-kontakt-detail',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, PassendesWissenComponent, GespraechsleitfadenComponent, KiVorschlagComponent, KontaktDokumenteComponent, KiZusammenfassungComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="klein" aria-label="Brotkrumen"><a routerLink="/vertrieb/kontakte">Kontakte</a> › Kontakt</nav>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (c(); as c) {
      <div class="vs-seitenkopf">
        <h1>{{ c.id }}</h1>
        <span class="status" [class]="'status ' + c.status">{{ c.statusText }}</span>
        <span class="leise klein">{{ c.kanalText }} · {{ c.richtung === 'EIN' ? 'eingehend' : 'ausgehend' }} · {{ c.eingang | datum: true }} · erfasst von {{ c.erfasstVon }}</span>
        <div class="rechts"><button type="button" class="btn klein" (click)="laden()" [disabled]="arbeitet()"><vp-symbol name="refresh-cw" [groesse]="15" /> Aktualisieren</button></div>
      </div>

      @if (c.anruf && c.status === 'IM_GESPRAECH') {
        <section class="vs-box gespraech" aria-labelledby="g-titel">
          <h2 id="g-titel"><vp-symbol name="headset" [groesse]="16" /> Gespräch mit {{ c.anruf.rufnummer }}</h2>
          <p class="klein">{{ c.anruf.warteschlangeText }} · angenommen von {{ c.bearbeiter }} · Wartezeit {{ dauer(c.anruf.wartezeitSek) }} · läuft seit {{ dauer(c.anruf.laeuftSek) }}
            · <span class="leise">keine Aufzeichnung</span></p>
          @if (!c.rechte.gespraech) { <p class="hinweis">Dieses Gespräch führt {{ c.bearbeiter }}.</p> }
          @if (c.rechte.identifizieren) {
            <form (submit)="$event.preventDefault(); identifizieren()" class="formular-dicht ident" aria-label="Anrufende Person identifizieren">
              <h3>Identifikation</h3>
              <p class="leise klein">Erst nach der Identifikation Auskunft zu Sozialdaten geben. Erfragen Sie das Geburtsdatum und die Postleitzahl oder die Versichertennummer – nennen Sie selbst keine Daten.</p>
              <fieldset class="feld"><legend>Person</legend>
                @for (v of kandidaten(); track v.kundenId) {
                  <label class="auswahl"><input type="radio" name="ident-person" [value]="v.kundenId" [(ngModel)]="ident.kundenId" />
                    {{ v.name }} <span class="leise klein">· {{ artText[v.art] }}@if (v.ort) { · {{ v.ort }} }@if (v.merkmal) { · passt über {{ merkmalText[v.merkmal] }} }</span></label>
                } @empty { <p class="leise klein">Die Rufnummer passt zu niemandem. Suchen Sie die Person über den Namen.</p> }
              </fieldset>
              <div class="inline">
                <label for="ident-suche" class="sr-only">Andere Person suchen</label>
                <input id="ident-suche" name="identSuche" [(ngModel)]="identSuche" placeholder="Andere Person suchen (Name)" />
                <button type="button" class="btn klein" (click)="identSuchen()"><vp-symbol name="search" [groesse]="15" /> Suchen</button>
              </div>
              <div class="drei">
                <div class="feld"><label for="ident-geb">Geburtsdatum <span aria-hidden="true">*</span></label>
                  <input id="ident-geb" name="geburtsdatum" type="date" [(ngModel)]="ident.geburtsdatum" [attr.aria-invalid]="iFehler()['geburtsdatum'] ? true : null" /></div>
                <div class="feld"><label for="ident-plz">Postleitzahl</label><input id="ident-plz" name="plz" inputmode="numeric" maxlength="5" [(ngModel)]="ident.plz" [attr.aria-invalid]="iFehler()['plz'] ? true : null" /></div>
                <div class="feld"><label for="ident-vnr">oder Versichertennummer</label><input id="ident-vnr" name="versichertennummer" maxlength="10" [(ngModel)]="ident.versichertennummer" /></div>
              </div>
              @if (iMeldung()) { <div class="hinweis fehler" role="alert">{{ iMeldung() }}</div> }
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="user-check" [groesse]="15" /> Identität bestätigen</button>
            </form>
          } @else if (c.anruf.identifikationGesperrt) {
            <div class="hinweis fehler" role="alert">Die Identifikation ist dreimal gescheitert. Bitte keine Auskunft zu Sozialdaten geben.</div>
          } @else if (c.person) {
            <p><vp-symbol name="user-check" [groesse]="15" /> Identifiziert: <a [routerLink]="['/vertrieb/kunden', c.person.kundenId]" [queryParams]="{ gespraech: c.id }">{{ c.person.name }}</a>
              <span class="leise klein"> · {{ c.anruf.identifiziert?.merkmale ?? zuordnungText[c.zuordnung?.art ?? ''] }}</span></p>
          }
          @if (c.rechte.gespraech) {
            <vs-gespraechsleitfaden [anliegen]="c.anliegen" [(stand)]="leitfaden" />
            <div class="gespraech-aktionen">
              <form (submit)="$event.preventDefault(); inWarteschlange()" class="inline" aria-label="Anruf weiterleiten">
                <label for="g-ws">Weiterleiten an</label>
                <select id="g-ws" name="warteschlange" [(ngModel)]="zielWarteschlange">
                  @for (w of katalog()?.warteschlangen ?? []; track w.code) { @if (w.code !== c.anruf.warteschlange) { <option [value]="w.code">{{ w.text }}</option> } }</select>
                <button type="submit" class="btn klein" [disabled]="arbeitet() || !zielWarteschlange"><vp-symbol name="arrow-right" [groesse]="15" /> Weiterleiten</button>
              </form>
              <form (submit)="$event.preventDefault(); beenden()" class="formular-dicht ende" aria-label="Gespräch beenden">
                <div class="feld"><label for="g-notiz">Gesprächsnotiz</label><textarea id="g-notiz" name="notiz" rows="2" maxlength="2000" [(ngModel)]="ende.notiz"></textarea></div>
                <div class="inline">
                  <label for="g-erg">Ergebnis</label>
                  <select id="g-erg" name="ergebnis" [(ngModel)]="ende.ergebnis" (ngModelChange)="ende.loesung = loesungFuer($event, ende.loesung)"><option value="ERLEDIGT">Erledigt</option><option value="IN_BEARBEITUNG">Weiter in Bearbeitung</option></select>
                  <label for="g-loesung">Lösung</label>
                  <select id="g-loesung" name="loesung" [(ngModel)]="ende.loesung">
                    @for (l of loesungen; track l[0]) { @if (l[0] !== 'ERSTLOESUNG' || ende.ergebnis === 'ERLEDIGT') { <option [value]="l[0]">{{ l[1] }}</option> } }</select>
                  <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="x" [groesse]="15" /> Gespräch beenden</button>
                </div>
              </form>
            </div>
          }
        </section>
      }

      <div class="raster">
        <div class="spalte">
          @if (c.ki) {
            <vs-ki-vorschlag [ki]="c.ki" [anliegen]="katalog()?.anliegen ?? {}" [darfEntscheiden]="c.rechte.kiEntscheiden" [arbeitet]="arbeitet()" (entscheiden)="kiEntscheiden($event)" />
          }
          <section class="vs-box" aria-labelledby="k-inhalt">
            <h2 id="k-inhalt">{{ c.betreff }}</h2>
            <dl class="werte">
              @if (c.absender.name) { <dt>Absender</dt><dd>{{ c.absender.name }}</dd> }
              @if (c.absender.email) { <dt>E-Mail</dt><dd>{{ c.absender.email }}</dd> }
              @if (c.absender.telefon) { <dt>Telefon</dt><dd>{{ c.absender.telefon }}</dd> }
              @if (c.absender.anschrift) { <dt>Anschrift</dt><dd>{{ c.absender.anschrift }}</dd> }
              <dt>Anliegen</dt><dd>
                @if (c.rechte.anliegenAendern && c.rechte.bearbeiten) {
                  <label for="k-anliegen" class="sr-only">Anliegen</label>
                  <select id="k-anliegen" class="klein" [ngModel]="c.anliegen" (ngModelChange)="anliegenAendern($event)" [disabled]="arbeitet()">
                    @for (a of anliegenListe(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select>
                } @else { {{ c.anliegenText }} }
                @if (c.anliegenErkannt) { <span class="leise klein"> · automatisch erkannt@if (c.ki?.status === 'OFFEN') { (KI-Vorschlag, noch nicht bestätigt) }</span> }</dd>
              @if (c.loesungText) { <dt>Lösung</dt><dd id="kd-loesung">{{ c.loesungText }}</dd> }
              @if (c.anruf?.leitfaden; as lf) { <dt>Leitfaden</dt><dd id="kd-leitfaden">{{ lf.titel }}: {{ lf.erledigt.length }} von {{ lf.schritte }} Schritten abgehakt</dd> }
              @if (c.eingangsbestaetigung; as eb) { <dt>Eingang bestätigt</dt><dd>{{ eb.am | datum: true }} per {{ versandText(eb.kanal) }}</dd> }
              @if (c.angaben?.length) {
                <dt>Bestätigte Angaben</dt>
                <dd id="kd-angaben"><ul class="liste-ohne">@for (a of c.angaben; track $index) { <li>{{ a.name }}: <strong>{{ a.wert }}</strong> <span class="leise klein">· aus Dokument, {{ a.von }}</span></li> }</ul></dd>
              }
            </dl>
            @if (c.geschuetzt) { <p class="hinweis klein">Anliegen mit Leistungsbezug – den Wortlaut sieht nur die Kundenberatung.</p> }
            @if (c.inhalt) { <p class="text">{{ c.inhalt }}</p> }
            @if (c.rechte.eingangsbestaetigung && c.rechte.bearbeiten) {
              <button type="button" class="btn klein" (click)="eingangsbestaetigung()" [disabled]="arbeitet()"><vp-symbol name="send" [groesse]="15" /> Eingangsbestätigung senden</button>
            }
          </section>

          @if (c.dokumente.length || c.rechte.dokumente) {
            <vs-kontakt-dokumente [c]="c" [arbeitet]="arbeitet()" (aktion)="dokumentAktion($event)" />
          }

          <section class="vs-box" aria-labelledby="k-notizen">
            <h2 id="k-notizen">Notizen</h2>
            <ul class="liste-ohne notizen">
              @for (n of c.notizen; track $index) { <li><span class="leise klein">{{ n.zeitpunkt | datum: true }} · {{ n.von }}</span><p class="text">{{ n.text }}</p></li> }
              @empty { <li class="leise klein">Noch keine Notizen.</li> }
            </ul>
            @if (c.rechte.bearbeiten) {
              <form (submit)="$event.preventDefault(); notizSpeichern()" class="formular-dicht" aria-label="Notiz ergänzen">
                <div class="feld"><label for="k-notiz">Notiz ergänzen</label>
                  <textarea id="k-notiz" name="notiz" rows="2" maxlength="2000" [(ngModel)]="notiz" [attr.aria-invalid]="nFehler() ? true : null" [attr.aria-describedby]="nFehler() ? 'k-notiz-f' : null"></textarea>
                  @if (nFehler()) { <span id="k-notiz-f" class="feldfehler">{{ nFehler() }}</span> }</div>
                <button type="submit" class="btn klein" [disabled]="arbeitet()"><vp-symbol name="plus" [groesse]="15" /> Notiz speichern</button>
              </form>
            }
          </section>

          <section class="vs-box" aria-labelledby="k-verlauf">
            <h2 id="k-verlauf">Kommunikationsstatus</h2>
            <ol class="liste-ohne verlauf">
              @for (v of verlaufNeuZuerst(); track $index) {
                <li><span class="leise klein nowrap">{{ v.zeitpunkt | datum: true }}</span> <span>{{ v.text }}</span> <span class="leise klein">{{ v.von }}</span></li>
              }
            </ol>
          </section>
        </div>

        <div class="spalte">
          <vs-passendes-wissen [anliegen]="c.anliegen" />
          <section class="vs-box" aria-labelledby="k-zuordnung">
            <h2 id="k-zuordnung">Zuordnung</h2>
            @if (c.person; as p) {
              <p><a [routerLink]="['/vertrieb/kunden', p.kundenId]" [queryParams]="c.rechte.gespraech ? { gespraech: c.id } : { kontakt: c.id }"><strong>{{ p.name }}</strong></a>
                <span class="leise klein"> · {{ artText[p.art] }} · {{ p.kundenId }}</span></p>
              <p class="leise klein">Zugeordnet {{ zuordnungText[c.zuordnung?.art ?? ''] }}@if (c.zuordnung?.merkmal) { ({{ merkmalAnzeige(c.zuordnung?.merkmal) }}) }@if (c.zuordnung?.von) { von {{ c.zuordnung?.von }} } am {{ c.zuordnung?.am | datum: true }}</p>
              @if (c.rechte.bearbeiten) {
                <form (submit)="$event.preventDefault(); vorgangSpeichern()" class="inline" aria-label="Mit Vorgang verknüpfen">
                  <label for="k-vorgang">Vorgang</label>
                  <select id="k-vorgang" name="vorgang" [(ngModel)]="vorgangId">
                    <option value="">– kein Vorgang –</option>
                    @for (v of c.vorgaenge ?? []; track v.id) { <option [value]="v.id">{{ v.nummer }} · {{ v.typText }}@if (v.titel) { – {{ v.titel }} } ({{ v.statusText }})</option> }</select>
                  <button type="submit" class="btn klein" [disabled]="arbeitet() || vorgangId === (c.vorgangId ?? '')">Verknüpfen</button>
                </form>
                <p class="klein">@if (c.vorgangId && c.vorgangNummer?.startsWith('VG-')) { <a [routerLink]="['/vertrieb/vorgaenge', c.vorgangId]">Vorgang {{ c.vorgangNummer }} öffnen</a> · }
                  @if (!(c.vorgaenge ?? []).length) { <span class="leise">Keine offenen Vorgänge. </span> }
                  <a [routerLink]="['/vertrieb/vorgaenge/neu']" [queryParams]="{ kunde: p.kundenId, kontakt: c.id }">Neuen Vorgang anlegen</a></p>
                @if (c.zuordnung?.art !== 'IDENTIFIZIERT' && !andere()) { <button type="button" class="btn link klein" (click)="andere.set(true)">Andere Person zuordnen</button> }
              }
            } @else {
              <p class="leise klein">Noch keiner Person zugeordnet.</p>
            }
            @if (c.rechte.bearbeiten && !c.rechte.identifizieren && (!c.person || andere())) {
              @if (!c.person && (c.vorschlaege ?? []).length) {
                <h3>Vorschläge</h3>
                <ul class="liste-ohne zeilen">
                  @for (v of c.vorschlaege; track v.kundenId) {
                    <li class="inline"><span>{{ v.name }} <span class="leise klein">· {{ artText[v.art] }}@if (v.geburtsdatum) { · {{ v.geburtsdatum | datum }} } · passt über {{ merkmalText[v.merkmal] }}</span></span>
                      <button type="button" class="btn klein" (click)="zuordnen(v.kundenId)" [disabled]="arbeitet()" [attr.aria-label]="v.name + ' zuordnen'">Zuordnen</button></li>
                  }
                </ul>
              }
              <form (submit)="$event.preventDefault(); suchen()" class="inline suche" aria-label="Person suchen">
                <label for="k-suche" class="sr-only">Person suchen</label>
                <input id="k-suche" name="suche" type="search" [(ngModel)]="suche" placeholder="Name, Versichertennummer, E-Mail oder Telefon" />
                <button type="submit" class="btn klein"><vp-symbol name="search" [groesse]="15" /> Suchen</button>
              </form>
              @if (sMeldung()) { <p class="feldfehler" role="alert">{{ sMeldung() }}</p> }
              <ul class="liste-ohne zeilen" aria-live="polite">
                @for (t of treffer(); track t.kundenId) {
                  <li class="inline"><span>{{ t.name }} <span class="leise klein">· {{ artText[t.art] }} · {{ t.geburtsdatum | datum }} · {{ t.ort || '–' }}</span></span>
                    <button type="button" class="btn klein" (click)="zuordnen(t.kundenId)" [disabled]="arbeitet()" [attr.aria-label]="t.name + ' zuordnen'">Zuordnen</button></li>
                }
              </ul>
            }
          </section>

          @if (c.person; as p) {
            <section class="vs-box" aria-labelledby="k-bisher">
              <h2 id="k-bisher">Bisherige Kontakte</h2>
              <vs-ki-zusammenfassung [kundenId]="p.kundenId" [kontaktId]="c.id" [kurz]="true" (notiz)="notizUebernehmen($event)" />
            </section>
          }

          @if (c.doppel.length) {
            <section class="vs-box doppel" aria-labelledby="k-doppel">
              <h2 id="k-doppel"><vp-symbol name="triangle-alert" [groesse]="16" /> Mögliches doppeltes Anliegen</h2>
              <ul class="liste-ohne zeilen">
                @for (d of c.doppel; track d.id) {
                  <li><a [routerLink]="['/vertrieb/kontakte', d.id]">{{ d.id }}</a> · {{ d.kanalText }} · {{ d.eingang | datum }} · {{ d.betreff }} <span class="leise klein">({{ d.statusText }})</span>
                    @if (kiDoppel(d.id); as t) { <div class="klein ki-doppel"><span class="ki-marke">KI</span> {{ prozent(t.wert) }} inhaltlich ähnlich@if (t.gemeinsam.length) { · gemeinsame Wörter: {{ t.gemeinsam.join(', ') }} }</div> }
                    @if (c.rechte.bearbeiten) {
                      <div class="knoepfe"><button type="button" class="btn klein" (click)="verknuepfen(d.id, true)" [disabled]="arbeitet()">Verknüpfen und als Doppel abschließen</button>
                        <button type="button" class="btn klein" (click)="verknuepfen(d.id, false)" [disabled]="arbeitet()">Nur verknüpfen</button></div>
                    }
                  </li>
                }
              </ul>
              @if (c.rechte.bearbeiten) { <button type="button" class="btn link klein" (click)="keinDoppel()">Kein Doppel</button> }
            </section>
          }

          @if (c.verknuepft.length || c.vorgangskontakte.length) {
            <section class="vs-box" aria-labelledby="k-verkn">
              <h2 id="k-verkn">Verbundene Kontakte</h2>
              <ul class="liste-ohne zeilen klein">
                @for (d of verbunden(); track d.id) {
                  <li><a [routerLink]="['/vertrieb/kontakte', d.id]">{{ d.id }}</a> · {{ d.kanalText }} · {{ d.eingang | datum: true }} · {{ d.betreff }}
                    <span class="leise">({{ d.statusText }}@if (d.vorgangNummer) { · {{ d.vorgangNummer }} })</span></li>
                }
              </ul>
            </section>
          }

          @if (c.rechte.bearbeiten && c.status !== 'IM_GESPRAECH') {
            <section class="vs-box" aria-labelledby="k-bearb">
              <h2 id="k-bearb">Bearbeitung</h2>
              <form (submit)="$event.preventDefault(); weiterleiten()" class="formular-dicht" aria-label="An Abteilung weiterleiten">
                <div class="feld"><label for="k-abt">Weiterleiten an</label>
                  <select id="k-abt" name="abteilung" [(ngModel)]="abteilung">
                    @for (a of abteilungListe(); track a[0]) { <option [value]="a[0]">{{ a[1] }}@if (c.ki && a[0] === c.ki.weiterleitung) { (KI-Vorschlag) } @else if (a[0] === c.abteilungVorschlag) { (Vorschlag) }</option> }</select></div>
                <div class="feld"><label for="k-abt-text">Hinweis für die Abteilung</label><textarea id="k-abt-text" name="text" rows="2" maxlength="2000" [(ngModel)]="weiterText"></textarea></div>
                @if (wMeldung()) { <p class="feldfehler" role="alert">{{ wMeldung() }}</p> }
                <button type="submit" class="btn klein" [disabled]="arbeitet()"><vp-symbol name="arrow-right" [groesse]="15" /> Weiterleiten</button>
              </form>
              <div class="knoepfe status-knoepfe">
                @if (c.status === 'ERLEDIGT') {
                  <button type="button" class="btn klein" (click)="statusSetzen('IN_BEARBEITUNG')" [disabled]="arbeitet()">Wieder öffnen</button>
                } @else {
                  @if (c.status !== 'IN_BEARBEITUNG' && c.person) { <button type="button" class="btn klein" (click)="statusSetzen('IN_BEARBEITUNG')" [disabled]="arbeitet()">In Bearbeitung</button> }
                  <button type="button" class="btn klein primaer" (click)="statusSetzen('ERLEDIGT')" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Erledigt</button>
                }
              </div>
              @if (!c.person && c.status !== 'ERLEDIGT') {
                <div class="feld"><label for="k-grund">Begründung, falls ohne Zuordnung erledigt</label><input id="k-grund" name="grund" [(ngModel)]="grund" /></div>
              }
              @if (stMeldung()) { <p class="feldfehler" role="alert">{{ stMeldung() }}</p> }
              @if (c.person && c.person.art !== 'INTERESSENT') {
                <p class="klein"><a [routerLink]="['/vertrieb/kunden', c.person.kundenId]" [queryParams]="{ kontakt: c.id }" fragment="b-aktionen">Antworten, Rückruf oder Termin vereinbaren …</a></p>
              }
            </section>
          }
        </div>
      </div>
    }
  `,
  styles: [VS_STIL, `
    .status { font-size: .78rem; font-weight: 600; padding: .05rem .4rem; border-radius: var(--vp-radius-klein); border: 1px solid var(--vp-rand); }
    .status.NEU { background: var(--vp-warnung-hell); color: #5c3c00; }
    .status.ZUGEORDNET, .status.IN_BEARBEITUNG { background: var(--vp-info-hell); color: #12395e; }
    .status.WEITERGELEITET { background: #efe9f8; color: #3f2a6b; }
    .status.ERLEDIGT { background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); }
    .status.IM_GESPRAECH, .status.WARTEND { background: #fde8e8; color: #7a1d1d; }
    .raster { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: .75rem; align-items: start; }
    @media (max-width: 1000px) { .raster { grid-template-columns: 1fr; } }
    .spalte { display: flex; flex-direction: column; gap: .75rem; min-width: 0; }
    .gespraech { border-left: 4px solid var(--vp-fehler); margin-bottom: .75rem; }
    .gespraech-aktionen { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: .75rem; align-items: start; margin-top: .5rem; }
    @media (max-width: 900px) { .gespraech-aktionen { grid-template-columns: 1fr; } }
    .ident { border-top: 1px solid var(--vp-rand); padding-top: .5rem; }
    h3 { font-size: .9rem; margin: .5rem 0 .25rem; }
    .werte { display: grid; grid-template-columns: max-content 1fr; gap: .2rem .75rem; margin: 0 0 .5rem; font-size: .875rem; }
    .werte dt { color: var(--vp-text-leise); }
    .werte dd { margin: 0; overflow-wrap: anywhere; }
    .text { white-space: pre-wrap; margin: .2rem 0 .5rem; font-size: .9rem; }
    .notizen li { border-left: 3px solid var(--vp-rand); padding: .2rem .5rem; margin-bottom: .4rem; background: #fafbfb; }
    .notizen .text { margin: 0; }
    .verlauf li { display: flex; flex-wrap: wrap; gap: 0 .5rem; padding: .2rem 0; border-bottom: 1px solid var(--vp-rand); font-size: .85rem; }
    .zeilen li { padding: .3rem 0; border-bottom: 1px solid var(--vp-rand); }
    .zeilen li:last-child { border-bottom: 0; }
    .inline { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
    .inline input, .inline select { padding: .25rem .4rem; font-size: .85rem; max-width: 100%; }
    .zeilen li.inline { justify-content: space-between; }
    .suche { margin-top: .5rem; }
    .suche input { flex: 1 1 200px; }
    .formular-dicht .feld { margin-bottom: .45rem; }
    .formular-dicht input, .formular-dicht select, .formular-dicht textarea { padding: .3rem .45rem; font-size: .875rem; }
    .formular-dicht fieldset { border: 0; padding: 0; margin: 0 0 .45rem; }
    .formular-dicht legend { font-size: .8rem; font-weight: 600; color: var(--vp-text-leise); }
    .drei { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; }
    @media (max-width: 760px) { .drei { grid-template-columns: 1fr; } }
    .knoepfe { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .3rem; }
    .status-knoepfe { margin: .6rem 0 .4rem; }
    .doppel { border-left: 4px solid var(--vp-warnung, #d99a00); }
    .ki-doppel { margin-top: .15rem; color: #3f2a6b; }
    .ki-marke { background: #6b4fbb; color: #fff; border-radius: 999px; padding: 0 .4rem; font-size: .72rem; font-weight: 600; }
  `],
})
export class KontaktDetailComponent implements OnInit {
  private api = inject(KundenApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ui = inject(UiService);
  readonly dauer = dauer;
  readonly artText = ART_TEXT;
  readonly merkmalText = MERKMAL_TEXT;
  readonly zuordnungText = ZUORDNUNG_TEXT;

  readonly c = signal<Kontaktdetail | null>(null);
  readonly katalog = signal<Kontaktkataloge | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly arbeitet = signal(false);
  readonly andere = signal(false);
  readonly treffer = signal<Suchtreffer[]>([]);
  readonly sMeldung = signal<string | null>(null);
  readonly nFehler = signal<string | null>(null);
  readonly wMeldung = signal<string | null>(null);
  readonly stMeldung = signal<string | null>(null);
  readonly iFehler = signal<Record<string, string>>({});
  readonly iMeldung = signal<string | null>(null);
  readonly identTreffer = signal<Suchtreffer[]>([]);
  private id = '';

  suche = '';
  notiz = '';
  vorgangId = '';
  abteilung = '';
  weiterText = '';
  grund = '';
  zielWarteschlange = '';
  identSuche = '';
  ident = { kundenId: '', geburtsdatum: '', plz: '', versichertennummer: '' };
  ende: { notiz: string; ergebnis: 'ERLEDIGT' | 'IN_BEARBEITUNG'; loesung: Loesung } = { notiz: '', ergebnis: 'ERLEDIGT', loesung: 'ERSTLOESUNG' };
  leitfaden: Leitfadenstand | null = null;
  readonly loesungen = Object.entries(LOESUNG_TEXT) as [Loesung, string][];
  readonly loesungFuer = loesungFuer;

  readonly anliegenListe = computed(() => Object.entries(this.katalog()?.anliegen ?? {}));
  readonly abteilungListe = computed(() => Object.entries(this.katalog()?.abteilungen ?? {}));
  readonly verlaufNeuZuerst = computed(() => [...(this.c()?.verlauf ?? [])].reverse());
  readonly verbunden = computed(() => {
    const c = this.c();
    if (!c) return [];
    const ids = new Set<string>();
    return [...c.verknuepft, ...c.vorgangskontakte].filter(d => !ids.has(d.id) && !!ids.add(d.id));
  });
  readonly kandidaten = computed(() => {
    const v = this.c()?.vorschlaege ?? [];
    const andere = this.identTreffer().filter(t => !v.some(x => x.kundenId === t.kundenId) && t.art !== 'INTERESSENT');
    return [...v.filter(x => x.art !== 'INTERESSENT'), ...andere.map(t => ({ ...t, merkmal: undefined }))] as (Suchtreffer & { merkmal?: string })[];
  });

  ngOnInit() {
    this.api.kataloge().then(k => this.katalog.set(k)).catch(() => undefined);
    this.route.paramMap.subscribe((p: ParamMap) => {
      this.id = p.get('id') ?? '';
      this.andere.set(false);
      this.treffer.set([]);
      this.identTreffer.set([]);
      this.laden();
    });
  }

  private setzen(c: Kontaktdetail) {
    this.c.set(c);
    this.vorgangId = c.vorgangId ?? '';
    this.abteilung = c.abteilung ?? c.abteilungVorschlag ?? 'KUNDENBERATUNG';
    const ws = this.katalog()?.warteschlangen.find(w => w.code !== c.anruf?.warteschlange);
    this.zielWarteschlange = this.zielWarteschlange && this.zielWarteschlange !== c.anruf?.warteschlange ? this.zielWarteschlange : ws?.code ?? '';
    if (!this.ident.kundenId && c.vorschlaege?.length === 1) this.ident.kundenId = c.vorschlaege[0].kundenId;
  }

  async laden() {
    this.fehler.set(null);
    try {
      this.setzen(await this.api.kontakt(this.id));
    } catch (e) {
      this.c.set(null);
      this.fehler.set(fehlerAus(e).text);
    }
  }

  versandText(k: string) {
    return this.katalog()?.versandkanaele?.[k] ?? k;
  }

  merkmalAnzeige(m?: string) {
    return m ? this.merkmalText[m] ?? m : '';
  }

  private async ausfuehren(aktion: () => Promise<Kontaktdetail>, erfolg: string, fehler?: (text: string, feld?: string) => void) {
    this.arbeitet.set(true);
    try {
      this.setzen(await aktion());
      if (erfolg) this.ui.erfolg(erfolg);
      return true;
    } catch (e) {
      const f = fehlerAus(e);
      if (fehler) fehler(f.text, f.feld); else this.ui.fehler(f.text);
      return false;
    } finally {
      this.arbeitet.set(false);
    }
  }

  async suchen() {
    this.sMeldung.set(null);
    try {
      this.treffer.set((await this.api.suchen(this.suche)).treffer);
    } catch (e) {
      this.treffer.set([]);
      this.sMeldung.set(fehlerAus(e).text);
    }
  }

  async zuordnen(kundenId: string) {
    if (await this.ausfuehren(() => this.api.zuordnen(this.id, kundenId), 'Der Kontakt ist zugeordnet.')) {
      this.andere.set(false);
      this.treffer.set([]);
      this.suche = '';
      setTimeout(() => document.getElementById('k-vorgang')?.focus());
    }
  }

  vorgangSpeichern() {
    return this.ausfuehren(() => this.api.zuordnen(this.id, this.c()!.kundenId!, this.vorgangId || null),
      this.vorgangId ? 'Der Kontakt ist mit dem Vorgang verknüpft.' : 'Die Verknüpfung ist entfernt.');
  }

  anliegenAendern(a: string) {
    return this.ausfuehren(() => this.api.anliegen(this.id, a), 'Das Anliegen ist geändert.');
  }

  /** Zusammenfassung in das Notizfeld übernehmen – die Person prüft und ändert sie vor dem Speichern. */
  notizUebernehmen(text: string) {
    this.notiz = (this.notiz.trim() ? this.notiz.trim() + '\n\n' : '') + text;
    this.notiz = this.notiz.slice(0, 2000);
    setTimeout(() => document.getElementById('k-notiz')?.focus());
  }

  async notizSpeichern() {
    this.nFehler.set(null);
    if (!this.notiz.trim()) {
      this.nFehler.set('Bitte geben Sie eine Notiz ein.');
      document.getElementById('k-notiz')?.focus();
      return;
    }
    if (await this.ausfuehren(() => this.api.notiz(this.id, this.notiz), 'Die Notiz ist gespeichert.', t => this.nFehler.set(t))) this.notiz = '';
  }

  async weiterleiten() {
    this.wMeldung.set(null);
    if (await this.ausfuehren(() => this.api.weiterleiten(this.id, { abteilung: this.abteilung, text: this.weiterText }),
      'Der Kontakt ist weitergeleitet.', t => this.wMeldung.set(t))) this.weiterText = '';
  }

  async statusSetzen(s: 'IN_BEARBEITUNG' | 'ERLEDIGT') {
    this.stMeldung.set(null);
    if (await this.ausfuehren(() => this.api.status(this.id, s, this.grund), s === 'ERLEDIGT' ? 'Der Kontakt ist erledigt.' : 'Der Kontakt ist in Bearbeitung.',
      t => this.stMeldung.set(t))) this.grund = '';
  }

  verknuepfen(mitId: string, alsDoppel: boolean) {
    return this.ausfuehren(() => this.api.verknuepfen(this.id, mitId, alsDoppel), alsDoppel ? 'Als Doppel abgeschlossen.' : 'Die Kontakte sind verknüpft.');
  }

  dokumentAktion(a: Dokumentaktion) {
    return this.ausfuehren(a.aktion, a.erfolg);
  }

  kiDoppel(id: string) {
    return this.c()?.doppelKi?.treffer.find(t => t.id === id) ?? null;
  }

  prozent(p: number) {
    return `${Math.round(p * 100)} %`;
  }

  kiEntscheiden(e: KiEntscheidung) {
    const text = { UEBERNOMMEN: 'Der KI-Vorschlag ist übernommen.', GEAENDERT: 'Der KI-Vorschlag ist geändert.', ABGELEHNT: 'Der KI-Vorschlag ist abgelehnt.' }[e.entscheidung];
    return this.ausfuehren(() => this.api.kiEntscheiden(this.id, e), text);
  }

  keinDoppel() {
    return this.ausfuehren(() => this.api.keinDoppel(this.id), 'Hinweis verworfen.');
  }

  eingangsbestaetigung() {
    return this.ausfuehren(() => this.api.eingangsbestaetigung(this.id), 'Die Eingangsbestätigung ist versandt.');
  }

  async identSuchen() {
    this.iMeldung.set(null);
    try {
      this.identTreffer.set((await this.api.suchen(this.identSuche)).treffer);
      if (!this.identTreffer().length) this.iMeldung.set('Keine Treffer.');
    } catch (e) {
      this.iMeldung.set(fehlerAus(e).text);
    }
  }

  async identifizieren() {
    this.iFehler.set({});
    this.iMeldung.set(null);
    if (!this.ident.kundenId) {
      this.iMeldung.set('Bitte wählen Sie die Person.');
      return;
    }
    this.arbeitet.set(true);
    try {
      const c = await this.api.identifizieren(this.id, { kundenId: this.ident.kundenId, geburtsdatum: this.ident.geburtsdatum,
        plz: this.ident.plz.trim() || undefined, versichertennummer: this.ident.versichertennummer.trim() || undefined });
      this.ui.erfolg(`Identifiziert: ${c.kundenName}.`);
      this.router.navigate(['/vertrieb/kunden', c.kundenId], { queryParams: { gespraech: c.id } });
    } catch (e) {
      const f = fehlerAus(e);
      if (f.feld) this.iFehler.set({ [f.feld]: f.text });
      this.iMeldung.set(f.text);
      await this.laden();
    } finally {
      this.arbeitet.set(false);
    }
  }

  async inWarteschlange() {
    if (await this.ausfuehren(() => this.api.weiterleiten(this.id, { warteschlange: this.zielWarteschlange, text: this.ende.notiz }), 'Der Anruf ist weitergeleitet.')) {
      this.router.navigate(['/vertrieb/kontakte'], { queryParams: { ansicht: 'telefonie' } });
    }
  }

  async beenden() {
    if (await this.ausfuehren(() => this.api.beenden(this.id, this.ende.ergebnis, this.ende.notiz, { loesung: this.ende.loesung, leitfaden: this.leitfaden }), 'Das Gespräch ist beendet.')) {
      this.ende = { notiz: '', ergebnis: 'ERLEDIGT', loesung: 'ERSTLOESUNG' };
      this.leitfaden = null;
    }
  }
}

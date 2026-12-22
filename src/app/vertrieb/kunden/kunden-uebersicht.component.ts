import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, RouterLink } from '@angular/router';
import { laufzeit } from '../../core/laufzeit';
import { SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import {
  ART_TEXT, BEZIEHUNG_TEXT, KANAL_TEXT, Kontakt, Kontaktaenderung, KundenApi, KundenEinwilligung, Kundenservicekraft, NeuerHinweis, RICHTUNG_TEXT,
  Versichertenuebersicht, VERSICHERUNGSSTATUS_TEXT,
} from './kunden-api.service';
import { KundenAktionenComponent, KundenGespraechComponent } from './kunden-aktionen.component';
import { KiZusammenfassungComponent } from './ki-zusammenfassung.component';
import { fristText } from '../vorgaenge/vorgaenge-api.service';
import { MarketingApi } from '../marketing/marketing-api.service';

/**
 * Versichertenübersicht (360°): alle Angaben, die die angemeldete Person sehen darf, auf einer Seite. Stammdaten und
 * Versicherungsstatus kommen aus dem Bestand und tragen ihren Stand; ist der Bestand nicht erreichbar, ist das deutlich markiert.
 */
@Component({
  selector: 'vs-kunden-uebersicht',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, DatumPipe, SymbolComponent, KundenAktionenComponent, KundenGespraechComponent, KiZusammenfassungComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="klein" aria-label="Brotkrumen"><a routerLink="/vertrieb/kunden">Kunden</a> › Versichertenübersicht</nav>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (k(); as k) {
      <div class="vs-seitenkopf kopf">
        <h1>{{ name() }}</h1>
        <span class="art" [class]="'art ' + k.art">{{ artText[k.art] }}</span>
        <span class="leise klein">Kunden-ID {{ k.kundenId }}</span>
        @if (k.versicherung?.versichertennummer) { <span class="leise klein">· Versichertennr. {{ k.versicherung?.versichertennummer }}</span> }
        <div class="rechts">
          @if (demo && k.bestand.quelle === 'BESTAND') {
            <button type="button" class="btn klein" (click)="bestandUmschalten()" [disabled]="arbeitet()">
              <vp-symbol name="server" [groesse]="15" /> Demo: Bestand {{ k.bestand.erreichbar ? 'nicht erreichbar' : 'wieder erreichbar' }} schalten</button>
          }
          <button type="button" class="btn klein" (click)="laden()" [disabled]="arbeitet()"><vp-symbol name="refresh-cw" [groesse]="15" /> Aktualisieren</button>
        </div>
      </div>
      @if (!k.bestand.aktuell) {
        <div class="hinweis warnung" role="alert">
          <strong>Nicht aktuell:</strong> Das Bestandssystem ist derzeit nicht erreichbar.
          @if (k.bestand.stand) { Stammdaten, Versicherungsstatus und Familie zeigen den letzten Abgleich vom {{ k.bestand.stand | datum: true }}. }
          @else { Für diese Person liegt noch kein Abgleich vor – Stammdaten und Versicherungsstatus sind nicht verfügbar. }
          Änderungen an Kontaktdaten sind erst wieder möglich, wenn der Bestand erreichbar ist.
        </div>
      } @else {
        <p class="leise klein stand">Daten aus dem {{ k.bestand.quelle === 'BESTAND' ? 'Bestand' : 'Vertrieb (VitaSale)' }}: aktuell, Stand {{ k.bestand.stand | datum: true }}</p>
      }
      @if (k.schutzvermerk) {
        <div class="hinweis warnung" role="note" id="k-schutzvermerk"><strong>Geschützt:</strong> {{ k.schutzvermerk }}</div>
      }
      @if (!k.rechte.leistungsbezug) {
        <p class="hinweis info klein">Angaben mit Leistungs- oder Gesundheitsbezug (Leistungsvorgänge, Inhalte der Korrespondenz, Bonuspunkte, Hinweise mit Leistungsbezug) sind für das Servicecenter ausgeblendet.</p>
      }
      <vs-kunden-gespraech [kontaktId]="gespraech()" (beendet)="laden()" />
      <nav class="sprungziele klein" aria-label="Bereiche der Übersicht">
        <a href="#b-aktionen" (click)="springen($event, 'b-aktionen')">Aktionen</a>
        <a href="#b-stamm" (click)="springen($event, 'b-stamm')">Stammdaten</a><a href="#b-vers" (click)="springen($event, 'b-vers')">Versicherung</a>
        <a href="#b-zusammenfassung" (click)="springen($event, 'b-zusammenfassung')">Zusammenfassung</a><a href="#b-kontakt" (click)="springen($event, 'b-kontakt')">Kontaktverlauf</a><a href="#b-vorgang" (click)="springen($event, 'b-vorgang')">Vorgänge</a>
        <a href="#b-beschwerde" (click)="springen($event, 'b-beschwerde')">Beschwerden</a><a href="#b-hinweise" (click)="springen($event, 'b-hinweise')">Hinweise</a>
        <a href="#b-aufgaben" (click)="springen($event, 'b-aufgaben')">Aufgaben</a><a href="#b-kommunikation" (click)="springen($event, 'b-kommunikation')">Kommunikation</a>
        <a href="#b-kampagnen" (click)="springen($event, 'b-kampagnen')">Kampagnen</a><a href="#b-dokumente" (click)="springen($event, 'b-dokumente')">Dokumente</a>
      </nav>

      <div class="raster">
        <div class="spalte">
          <section class="vs-box" id="b-stamm" aria-labelledby="t-stamm" tabindex="-1">
            <h2 id="t-stamm">Stammdaten</h2>
            @if (k.stammdaten; as s) {
              @if (!bearbeiten()) {
                <dl class="werte">
                  <dt>Name</dt><dd>{{ s.anrede === 'FRAU' ? 'Frau ' : s.anrede === 'HERR' ? 'Herr ' : '' }}{{ s.vorname }} {{ s.nachname }}</dd>
                  <dt>Geburtsdatum</dt><dd>{{ s.geburtsdatum | datum }}</dd>
                  <dt>Anschrift</dt><dd>@if (s.adresse; as a) { {{ a.strasse }} {{ a.hausnummer }}@if (a.strasse) {<br />}{{ a.plz }} {{ a.ort }} } @else { – }</dd>
                  <dt>Telefon</dt><dd>{{ s.telefon || '–' }}</dd>
                  <dt>Mobil</dt><dd>{{ s.mobil || '–' }}</dd>
                  <dt>E-Mail</dt><dd>{{ s.email || '–' }}</dd>
                  <dt>Sprache</dt><dd>{{ s.sprache === 'en' ? 'Englisch' : 'Deutsch' }}</dd>
                  <dt>Kontaktwege</dt><dd>{{ kanaele(s.kanaele) }}</dd>
                  <dt>Online-Konto</dt><dd>{{ s.onlineKonto ? (s.kontoStatus === 'GESPERRT' ? 'vorhanden, gesperrt' : 'vorhanden') : 'nein' }}</dd>
                </dl>
                @if (s.hinweis) { <p class="leise klein">{{ s.hinweis }}</p> }
                @if (k.rechte.kontaktAendern) {
                  <button type="button" class="btn klein" (click)="bearbeitenStarten()" [disabled]="!k.bestand.aktuell">
                    <vp-symbol name="phone" [groesse]="15" /> Kontaktdaten ändern</button>
                }
              } @else {
                <form (submit)="$event.preventDefault(); kontaktSpeichern()" class="formular-dicht" aria-label="Kontaktdaten ändern">
                  <div class="feld"><label for="kd-tel">Telefon</label><input id="kd-tel" name="telefon" [(ngModel)]="kd.telefon" autocomplete="off" [attr.aria-invalid]="kdFehler()['telefon'] ? true : null" [attr.aria-describedby]="kdFehler()['telefon'] ? 'kd-tel-f' : null" />
                    @if (kdFehler()['telefon']) { <span id="kd-tel-f" class="feldfehler">{{ kdFehler()['telefon'] }}</span> }</div>
                  <div class="feld"><label for="kd-mobil">Mobil</label><input id="kd-mobil" name="mobil" [(ngModel)]="kd.mobil" autocomplete="off" [attr.aria-invalid]="kdFehler()['mobil'] ? true : null" [attr.aria-describedby]="kdFehler()['mobil'] ? 'kd-mobil-f' : null" />
                    @if (kdFehler()['mobil']) { <span id="kd-mobil-f" class="feldfehler">{{ kdFehler()['mobil'] }}</span> }</div>
                  <div class="feld"><label for="kd-sprache">Sprache</label><select id="kd-sprache" name="sprache" [(ngModel)]="kd.sprache"><option value="de">Deutsch</option><option value="en">Englisch</option></select></div>
                  <fieldset class="feld"><legend>Kontaktwege</legend>
                    <label class="auswahl"><input type="checkbox" name="k-email" [(ngModel)]="kdKanaele.email" /> E-Mail</label>
                    <label class="auswahl"><input type="checkbox" name="k-post" [(ngModel)]="kdKanaele.post" /> Post</label>
                    <label class="auswahl"><input type="checkbox" name="k-sms" [(ngModel)]="kdKanaele.sms" /> SMS</label>
                    @if (kdFehler()['kanaele'] || kdFehler()['sms']) { <span class="feldfehler">{{ kdFehler()['kanaele'] || kdFehler()['sms'] }}</span> }
                  </fieldset>
                  <div class="feld"><label for="kd-anlass">Wie wurde die Änderung mitgeteilt? <span aria-hidden="true">*</span></label>
                    <input id="kd-anlass" name="anlass" [(ngModel)]="kd.anlass" required maxlength="200" placeholder="z. B. telefonisch mitgeteilt" [attr.aria-invalid]="kdFehler()['anlass'] ? true : null" [attr.aria-describedby]="kdFehler()['anlass'] ? 'kd-anlass-f' : null" />
                    @if (kdFehler()['anlass']) { <span id="kd-anlass-f" class="feldfehler">{{ kdFehler()['anlass'] }}</span> }</div>
                  @if (kdMeldung()) { <div class="hinweis fehler klein" role="alert">{{ kdMeldung() }}</div> }
                  <p class="leise klein">Die versicherte Person sieht die Änderung in ihrer Änderungshistorie; bei neuen Telefonnummern erhält sie eine Nachricht.</p>
                  <div class="knoepfe"><button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Speichern</button>
                    <button type="button" class="btn klein link" (click)="bearbeiten.set(false)">Abbrechen</button></div>
                </form>
              }
            } @else { <p class="leise">Nicht verfügbar.</p> }
          </section>

          <section class="vs-box" id="b-vers" aria-labelledby="t-vers" tabindex="-1">
            <h2 id="t-vers">Versicherungsstatus</h2>
            @if (k.versicherung; as v) {
              <dl class="werte">
                <dt>Status</dt><dd><strong>{{ v.statusText ?? statusText[v.status] ?? v.status }}</strong>@if (v.leadStatus) { <span class="leise"> · Lead {{ v.leadNummer }} ({{ v.leadStatus }})</span> }</dd>
                @if (k.art !== 'INTERESSENT') {
                  <dt>Versichertennr.</dt><dd>{{ v.versichertennummer ?? '–' }}</dd>
                  <dt>Beginn</dt><dd>{{ v.mitgliedSeit | datum }}</dd>
                  <dt>Ende</dt><dd>{{ v.mitgliedBis ? (v.mitgliedBis | datum) : 'unbefristet' }}@if (v.kuendigungVorgang) { <span class="leise"> · Kündigung {{ v.kuendigungVorgang }}</span> }</dd>
                  <dt>Versicherungsart</dt><dd>{{ v.versicherungsartText ?? '–' }}</dd>
                  @if (v.tarifName) { <dt>Tarif</dt><dd>{{ v.tarifName }}</dd> }
                  <dt>Organisationseinheit</dt><dd>{{ v.organisationseinheit ?? '–' }}</dd>
                  @if (v.hauptversichert; as h) { <dt>Hauptversichert</dt><dd><a [routerLink]="['/vertrieb/kunden', h.kundenId]">{{ h.name }}</a></dd> }
                }
              </dl>
              @if (v.hinweis) { <p class="leise klein">{{ v.hinweis }}</p> }
              @if (k.leistung; as l) { <p class="klein"><span class="leise">Pflegegrad:</span> {{ l.pflegegrad ? l.pflegegrad : 'keiner' }}</p> }
            } @else { <p class="leise">Nicht verfügbar.</p> }
            @if (k.familie.length) {
              <h3>Familienversicherung</h3>
              <ul class="liste-ohne zeilen">
                @for (f of k.familie; track f.name + f.beziehung) {
                  <li>@if (f.kundenId) { <a [routerLink]="['/vertrieb/kunden', f.kundenId]">{{ f.name }}</a> } @else { {{ f.name }} }
                    <span class="leise klein"> · {{ beziehungText[f.beziehung] ?? f.beziehung }} · {{ statusText[f.status] ?? f.status }}@if (f.geburtsdatum) { · geb. {{ f.geburtsdatum | datum }} }</span></li>
                }
              </ul>
            }
          </section>

          <section class="vs-box" aria-labelledby="t-ansprech">
            <h2 id="t-ansprech">Ansprechpartner</h2>
            @for (a of k.ansprechpartner; track a.rolle + a.name) {
              <p class="zeile-eng"><strong>{{ a.name }}</strong><br /><span class="leise klein">{{ a.rolle }}@if (a.team) { · {{ a.team }} }</span></p>
            } @empty { <p class="leise klein">Keine zuständige Person hinterlegt.</p> }
          </section>

          @if (k.bonus; as b) {
            <section class="vs-box" aria-labelledby="t-bonus">
              <h2 id="t-bonus">Bonusprogramm</h2>
              <p class="klein">{{ b.teilnahme ? 'Teilnahme seit ' : 'Keine Teilnahme' }}@if (b.teilnahme) { {{ b.seit | datum }} }
                @if (b.punkteJahr !== undefined) { <br /><span class="leise">Punkte im laufenden Jahr:</span> {{ b.punkteJahr }} }</p>
            </section>
          }
        </div>

        <div class="spalte">
          <section class="vs-box" id="b-zusammenfassung" aria-labelledby="t-zusammenfassung" tabindex="-1">
            <h2 id="t-zusammenfassung">Zusammenfassung</h2>
            <vs-ki-zusammenfassung [kundenId]="k.kundenId" />
          </section>

          <section class="vs-box" id="b-kontakt" aria-labelledby="t-kontakt" tabindex="-1">
            <div class="box-kopf"><h2 id="t-kontakt">Kontaktverlauf</h2>
              <label class="sr-only" for="kv-kanal">Kanal</label>
              <select id="kv-kanal" class="klein" [ngModel]="kanal()" (ngModelChange)="kanal.set($event)"><option value="">Alle Kanäle</option>
                @for (c of kanaeleImVerlauf(); track c) { <option [value]="c">{{ kanalText[c] ?? c }}</option> }</select></div>
            <ol class="liste-ohne verlauf" aria-label="Kontakte, neueste zuerst">
              @for (e of verlauf(); track $index) {
                <li>
                  <span class="wann nowrap">{{ e.zeitpunkt | datum: true }}</span>
                  <span class="kanal">{{ kanalText[e.kanal] ?? e.kanal }} · {{ richtungText[e.richtung] ?? e.richtung }}</span>
                  <span class="betreff" [class.leise]="e.geschuetzt">@if (e.kontaktId) { <a [routerLink]="['/vertrieb/kontakte', e.kontaktId]">{{ e.betreff }}</a> } @else { {{ e.betreff }} }
                    @if (e.vorgangNummer) { <span class="leise klein"> · @if (e.vorgangNummer.startsWith('VG-')) { <a [routerLink]="['/vertrieb/vorgaenge', e.vorgangNummer]">{{ e.vorgangNummer }}</a> } @else { {{ e.vorgangNummer }} }</span> }</span>
                  @if (e.text) { <details><summary class="klein">Inhalt anzeigen</summary><p class="text klein">{{ e.text }}</p></details> }
                </li>
              } @empty { <li class="leise klein">Keine Kontakte.</li> }
            </ol>
          </section>

          <section class="vs-box" id="b-vorgang" aria-labelledby="t-vorgang" tabindex="-1">
            <div class="kopfzeile"><h2 id="t-vorgang">Vorgänge im Kundenservice</h2>
              <a class="btn klein" [routerLink]="['/vertrieb/vorgaenge/neu']" [queryParams]="{ kunde: k.kundenId }"><vp-symbol name="plus" [groesse]="15" /> Vorgang anlegen</a></div>
            @if (k.servicevorgaenge; as sv) {
              <ul class="liste-ohne zeilen" aria-label="Offene Vorgänge im Kundenservice">
                @for (v of sv.offen; track v.id) {
                  <li><a [routerLink]="['/vertrieb/vorgaenge', v.id]"><strong>{{ v.nummer }}</strong> {{ v.titel }}</a>
                    @if (v.eskalationOffen) { <span class="rot klein"> · eskaliert</span> }
                    <div class="klein">{{ v.artText }} · {{ v.schrittText }} · {{ v.prioritaetText }} · {{ v.zustaendigText }}</div>
                    <div class="klein" [class.rot]="v.ueberfaellig" [class.leise]="!v.ueberfaellig">Frist {{ v.frist | datum }}@if (frist(v); as f) { – {{ f }} }</div></li>
                } @empty { <li class="leise klein">Keine offenen Vorgänge.</li> }
              </ul>
              @if (sv.abgeschlossen.length) {
                <details class="abgeschlossen"><summary>Abgeschlossene Vorgänge im Kundenservice ({{ sv.abgeschlossen.length }})</summary>
                  <ul class="liste-ohne zeilen">
                    @for (v of sv.abgeschlossen; track v.id) { <li><a [routerLink]="['/vertrieb/vorgaenge', v.id]">{{ v.nummer }} {{ v.titel }}</a> <span class="leise klein">· {{ v.artText }} · abgeschlossen {{ v.abgeschlossenAm | datum }}</span></li> }
                  </ul></details>
              }
              @if (sv.mitLeistungsbezugAusgeblendet) { <p class="leise klein">{{ sv.mitLeistungsbezugAusgeblendet === 1 ? 'Einen Vorgang' : sv.mitLeistungsbezugAusgeblendet + ' Vorgänge' }} mit Leistungsbezug bearbeitet die Kundenberatung.</p> }
            }
            <h3 class="unter">Anträge im Fachsystem</h3>
            <ng-container *ngTemplateOutlet="vorgangstabelle; context: { $implicit: k.vorgaenge.offen, leer: 'Keine offenen Anträge.', titel: 'Offene Anträge im Fachsystem' }" />
            <details class="abgeschlossen"><summary>Abgeschlossene Anträge ({{ k.vorgaenge.abgeschlossen.length }})</summary>
              <ng-container *ngTemplateOutlet="vorgangstabelle; context: { $implicit: k.vorgaenge.abgeschlossen, leer: 'Keine abgeschlossenen Anträge.', titel: 'Abgeschlossene Anträge im Fachsystem' }" />
            </details>
            <p class="leise klein">Entscheidungen über Leistungen trifft die Sachbearbeitung im Fachsystem.</p>
          </section>

          <section class="vs-box" id="b-beschwerde" aria-labelledby="t-beschwerde" tabindex="-1">
            <h2 id="t-beschwerde">Beschwerdehistorie</h2>
            <ng-container *ngTemplateOutlet="vorgangstabelle; context: { $implicit: k.beschwerden, leer: 'Keine Beschwerden.', titel: 'Beschwerden' }" />
          </section>
        </div>

        <div class="spalte">
          <section class="vs-box" id="b-aktionen" aria-labelledby="t-aktionen" tabindex="-1">
            <h2 id="t-aktionen">Mit der Person kommunizieren</h2>
            <vs-kunden-aktionen [k]="k" [kontaktId]="kontaktBezug()" (geaendert)="laden()" />
          </section>

          <section class="vs-box" id="b-hinweise" aria-labelledby="t-hinweise" tabindex="-1">
            <h2 id="t-hinweise">Interne Hinweise</h2>
            <form (submit)="$event.preventDefault(); hinweisSpeichern()" class="formular-dicht" aria-label="Internen Hinweis anlegen">
              <div class="feld"><label for="h-text">Neuer Hinweis (nur intern sichtbar)</label>
                <textarea id="h-text" name="text" rows="3" maxlength="2000" [(ngModel)]="neu.text" [attr.aria-invalid]="hFehler()['text'] ? true : null" [attr.aria-describedby]="hFehler()['text'] ? 'h-text-f' : null"></textarea>
                @if (hFehler()['text']) { <span id="h-text-f" class="feldfehler">{{ hFehler()['text'] }}</span> }</div>
              @if (k.rechte.leistungsbezug) {
                <fieldset class="feld"><legend>Sichtbar für</legend>
                  <label class="auswahl"><input type="radio" name="sichtbarkeit" value="SERVICE" [(ngModel)]="neu.sichtbarkeit" /> Kundenservice (auch Servicecenter)</label>
                  <label class="auswahl"><input type="radio" name="sichtbarkeit" value="LEISTUNG" [(ngModel)]="neu.sichtbarkeit" /> nur Kundenberatung (Leistungsbezug)</label>
                </fieldset>
              }
              <div class="zwei">
                <div class="feld"><label for="h-wv">Wiedervorlage</label><input id="h-wv" name="wiedervorlage" type="date" [(ngModel)]="neu.wiedervorlage" [attr.aria-invalid]="hFehler()['wiedervorlage'] ? true : null" />
                  @if (hFehler()['wiedervorlage']) { <span class="feldfehler">{{ hFehler()['wiedervorlage'] }}</span> }</div>
                <div class="feld"><label for="h-z">Zuständig</label>
                  <select id="h-z" name="zustaendigId" [(ngModel)]="neu.zustaendigId" [disabled]="!neu.wiedervorlage">
                    @for (m of zustaendige(); track m.id) { <option [value]="m.id">{{ m.name }}{{ m.rolle === 'SERVICECENTER' ? ' (Servicecenter)' : '' }}</option> }</select>
                  @if (hFehler()['zustaendigId']) { <span class="feldfehler">{{ hFehler()['zustaendigId'] }}</span> }</div>
              </div>
              @if (hMeldung()) { <div class="hinweis fehler klein" role="alert">{{ hMeldung() }}</div> }
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="plus" [groesse]="15" /> Hinweis speichern</button>
            </form>
            <ul class="liste-ohne hinweise">
              @for (h of k.hinweise; track h.id) {
                <li [class.leistung]="h.sichtbarkeit === 'LEISTUNG'">
                  <div class="klein leise">{{ h.erstellt | datum: true }} · {{ h.von }}@if (h.sichtbarkeit === 'LEISTUNG') { · <strong>Leistungsbezug</strong> }</div>
                  <p class="text">{{ h.text }}</p>
                  @if (h.wiedervorlage) {
                    <div class="klein">Wiedervorlage {{ h.wiedervorlage | datum }} · {{ h.zustaendig }}
                      @if (h.erledigt) { <span class="gut"> · erledigt {{ h.erledigtAm | datum }} ({{ h.erledigtVon }})</span> }
                      @else { <button type="button" class="btn link klein" (click)="erledigen(h.id)" [disabled]="arbeitet()">Als erledigt markieren</button> }</div>
                  }
                </li>
              } @empty { <li class="leise klein">Keine Hinweise.</li> }
            </ul>
          </section>

          <section class="vs-box" id="b-aufgaben" aria-labelledby="t-aufgaben" tabindex="-1">
            <h2 id="t-aufgaben">Zugeordnete Aufgaben</h2>
            <ul class="liste-ohne zeilen">
              @for (a of k.aufgaben; track $index) {
                <li><span class="nowrap" [class.rot]="a.ueberfaellig">{{ a.datum | datum }}</span> · {{ aufgabeText[a.art] }}
                  <span class="leise klein">({{ a.zustaendig }})</span>@if (a.ueberfaellig) { <span class="rot klein"> überfällig</span> }
                  <div class="klein text">@if (a.vorgangId) { <a [routerLink]="['/vertrieb/vorgaenge', a.vorgangId]">{{ a.text }}</a> } @else { {{ a.text }} }</div></li>
              } @empty { <li class="leise klein">Keine offenen Aufgaben.</li> }
            </ul>
          </section>

          <section class="vs-box" id="b-kommunikation" aria-labelledby="t-kommunikation" tabindex="-1">
            <h2 id="t-kommunikation">Kommunikation und Einwilligungen</h2>
            @if (k.art === 'INTERESSENT') {
              <p class="klein">Kontakt erlaubt: <strong>{{ k.praeferenzen.kontaktErlaubt ? 'ja' : 'nein' }}</strong>
                @if (k.praeferenzen.einwilligungNachweis) { <br /><span class="leise">{{ k.praeferenzen.einwilligungNachweis }}</span> }</p>
            } @else if (k.einwilligungen.length) {
              <p class="klein"><span class="leise">Newsletter:</span> {{ k.praeferenzen.newsletter ? 'ja' : 'nein' }} · <span class="leise">Vorsorge-Erinnerungen:</span> {{ k.praeferenzen.erinnerungVorsorge ? 'ja' : 'nein' }}</p>
              <div class="tabelle-rahmen" tabindex="0" role="region" aria-label="Einwilligungen"><table class="tabelle vs-tabelle">
                <caption class="sr-only">Einwilligungen</caption>
                <thead><tr><th scope="col">Einwilligung</th><th scope="col">Stand</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
                <tbody>
                  @for (e of k.einwilligungen; track e.code) {
                    <tr>
                      <td>{{ e.titel }}</td>
                      <td class="nowrap">@if (e.erteilt) { <span class="gut">erteilt</span> } @else { <span class="leise">nicht erteilt</span> }
                        @if (e.letzteAenderung) { <div class="leise klein">{{ e.letzteAenderung.zeitpunkt | datum }} · {{ e.letzteAenderung.kanal }}</div> }</td>
                      <td>@if (e.widerrufErfassbar && widerrufCode() !== e.code) { <button type="button" class="btn link klein" (click)="widerrufStarten(e)">Widerruf erfassen</button> }</td>
                    </tr>
                    @if (widerrufCode() === e.code) {
                      <tr><td colspan="3">
                        <form class="inline" (submit)="$event.preventDefault(); widerrufSpeichern(e)" [attr.aria-label]="'Widerruf erfassen: ' + e.titel">
                          <label for="w-anlass" class="klein">Wie wurde widerrufen?</label>
                          <input id="w-anlass" name="anlass" [(ngModel)]="widerrufAnlass" maxlength="200" placeholder="z. B. telefonisch" />
                          <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Widerruf speichern</button>
                          <button type="button" class="btn klein link" (click)="widerrufCode.set(null)">Abbrechen</button>
                        </form>
                        @if (wMeldung()) { <div class="feldfehler">{{ wMeldung() }}</div> }
                      </td></tr>
                    }
                  }
                </tbody>
              </table></div>
              <p class="leise klein">Erteilen kann eine Einwilligung nur die versicherte Person selbst; einen Widerruf zu Werbung oder Befragungen erfasst der Kundenservice.</p>
            } @else { <p class="leise klein">Keine Einwilligungen hinterlegt (kein Online-Konto).</p> }
            @if (k.praeferenzen.informationswiderspruch !== undefined) {
              <p class="klein" id="info-widerspruch"><span class="leise">Allgemeine Informationen (Marketing):</span>&#32;
                <strong>{{ k.praeferenzen.informationswiderspruch ? 'widersprochen' : 'kein Widerspruch' }}</strong>
                <button type="button" class="btn link klein" (click)="infoWiderspruch(!k.praeferenzen.informationswiderspruch)" [disabled]="arbeitet()">
                  {{ k.praeferenzen.informationswiderspruch ? 'Widerspruch aufheben' : 'Widerspruch erfassen' }}</button></p>
            }
            @if (k.aenderungen.length) {
              <details><summary class="klein">Änderungshistorie ({{ k.aenderungen.length }})</summary>
                <ul class="liste-ohne zeilen klein">
                  @for (a of k.aenderungen; track a.id) { <li>{{ a.zeitpunkt | datum: true }} · {{ a.bereich }}: {{ a.alt }} → {{ a.neu }} <span class="leise">({{ a.von }})</span></li> }
                </ul>
              </details>
            }
          </section>

          <section class="vs-box" id="b-kampagnen" aria-labelledby="t-kampagnen" tabindex="-1">
            <h2 id="t-kampagnen">Kampagnenhistorie</h2>
            @for (c of k.kampagnen; track $index) {
              @if (c.art === 'MARKETING') {
                <p class="zeile-eng klein marketing"><strong>{{ c.name }}</strong> · {{ marketingKanal[c.kanal] ?? c.kanal }} · {{ c.am | datum: true }}<br />
                  <span class="leise">{{ c.betreff }}</span>
                  @if (c.geklickt) { <span class="marke-k">geklickt</span> }@if (c.zielaktion) { <span class="marke-k gut">Ziel erreicht</span> }
                  @if (c.beantwortet) { <span class="marke-k">beantwortet</span> }@if (c.abgemeldet) { <span class="marke-k rot">abgemeldet</span> }</p>
              } @else {
                <p class="zeile-eng klein"><strong>{{ c.bezeichnung }}</strong> · {{ c.quelle }} / {{ kanalText[c.kanal] ?? c.kanal }} · {{ c.status }}<br />
                  <span class="leise">{{ c.herkunft }} · seit {{ c.seit | datum }}</span></p>
              }
            } @empty { <p class="leise klein">Keine zugeordneten Kampagnen.</p> }
          </section>

          <section class="vs-box" id="b-dokumente" aria-labelledby="t-dokumente" tabindex="-1">
            <h2 id="t-dokumente">Dokumente</h2>
            <ul class="liste-ohne zeilen klein">
              @for (d of k.dokumente; track $index) { <li><vp-symbol name="file-text" [groesse]="14" /> {{ d.name }} <span class="leise">· {{ d.datum | datum }} · {{ d.herkunft }}</span></li> }
              @empty { <li class="leise">Keine Dokumente.</li> }
            </ul>
          </section>
        </div>
      </div>

      <ng-template #vorgangstabelle let-liste let-leer="leer" let-titel="titel">
        <div class="tabelle-rahmen" tabindex="0" role="region" [attr.aria-label]="titel"><table class="tabelle vs-tabelle">
          <caption class="sr-only">{{ titel }}</caption>
          <thead><tr><th scope="col">Nr.</th><th scope="col">Art</th><th scope="col">Status</th><th scope="col">Geändert</th><th scope="col">Bearbeitung</th></tr></thead>
          <tbody>
            @for (v of liste; track v.id) {
              <tr><td class="nowrap">{{ v.nummer }}</td>
                <td>{{ v.typText }}@if (v.titel) { <div class="leise klein">{{ v.titel }}</div> }</td>
                <td class="nowrap">{{ v.statusText }}@if (v.frist) { <div class="klein">Frist {{ v.frist | datum }}</div> }</td>
                <td class="nowrap">{{ v.geaendertAm | datum }}</td>
                <td>{{ v.bearbeiter ?? v.team ?? '–' }}</td></tr>
            } @empty { <tr><td colspan="5" class="leise">{{ leer }}</td></tr> }
          </tbody>
        </table></div>
      </ng-template>
    } @else if (!fehler()) { <p class="leise" role="status">Wird geladen …</p> }
  `,
  styles: [VS_STIL, `
    .marke-k { display: inline-block; font-size: .72rem; border: 1px solid var(--vp-rand); border-radius: 999px; padding: 0 .4rem; margin-left: .3rem; }
    .marke-k.gut { color: var(--vp-erfolg); border-color: var(--vp-erfolg); }
    .marke-k.rot { color: var(--vp-fehler); border-color: var(--vp-fehler); }
    .kopf h1 { margin-right: .25rem; }
    .art { font-size: .78rem; font-weight: 600; padding: .05rem .4rem; border-radius: var(--vp-radius-klein); border: 1px solid var(--vp-rand); white-space: nowrap; }
    .art.VERSICHERT { background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); }
    .art.FAMILIENVERSICHERT { background: var(--vp-info-hell); color: #12395e; }
    .art.INTERESSENT { background: var(--vp-warnung-hell); color: #5c3c00; }
    .stand { margin: -.4rem 0 .5rem; }
    .kopfzeile { display: flex; align-items: center; justify-content: space-between; gap: .5rem; flex-wrap: wrap; margin-bottom: .4rem; }
    .kopfzeile h2 { margin: 0; }
    h3.unter { font-size: .9rem; margin: .9rem 0 .3rem; }
    .sprungziele { display: flex; flex-wrap: wrap; gap: .25rem .75rem; margin: .25rem 0 .75rem; }
    .raster { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr) minmax(0, 1.1fr); gap: .75rem; align-items: start; }
    @media (max-width: 1200px) { .raster { grid-template-columns: 1fr 1fr; } .raster > .spalte:nth-child(3) { grid-column: 1 / -1; } }
    @media (max-width: 760px) { .raster { grid-template-columns: 1fr; } }
    .spalte { display: flex; flex-direction: column; gap: .75rem; min-width: 0; }
    section:focus { outline: 2px solid var(--vp-fokus, #1a73e8); outline-offset: 2px; }
    h3 { font-size: .9rem; margin: .75rem 0 .25rem; }
    .werte { display: grid; grid-template-columns: max-content 1fr; gap: .2rem .75rem; margin: 0 0 .5rem; font-size: .875rem; }
    .werte dt { color: var(--vp-text-leise); }
    .werte dd { margin: 0; overflow-wrap: anywhere; }
    .zeilen li { padding: .25rem 0; border-bottom: 1px solid var(--vp-rand); }
    .zeilen li:last-child { border-bottom: 0; }
    .zeile-eng { margin: 0 0 .4rem; }
    .box-kopf { display: flex; justify-content: space-between; align-items: center; gap: .5rem; margin-bottom: .4rem; }
    .box-kopf h2 { margin: 0; font-size: 1rem; }
    .tabelle-rahmen { overflow-x: auto; max-width: 100%; }
    .box-kopf select { padding: .2rem .35rem; }
    .verlauf { max-height: 34rem; overflow: auto; }
    .verlauf li { display: grid; grid-template-columns: 8.5rem 1fr; gap: 0 .5rem; padding: .35rem 0; border-bottom: 1px solid var(--vp-rand); font-size: .85rem; }
    .verlauf .wann { color: var(--vp-text-leise); grid-row: span 2; }
    .verlauf .kanal { color: var(--vp-text-leise); font-size: .78rem; }
    .verlauf .betreff, .verlauf details { grid-column: 2; }
    .text { white-space: pre-wrap; margin: .2rem 0; }
    .abgeschlossen { margin-top: .5rem; }
    .abgeschlossen summary { cursor: pointer; font-size: .875rem; }
    .formular-dicht .feld { margin-bottom: .45rem; }
    .formular-dicht input, .formular-dicht select, .formular-dicht textarea { padding: .3rem .45rem; font-size: .875rem; }
    .formular-dicht fieldset { border: 0; padding: 0; margin: 0 0 .45rem; }
    .formular-dicht legend { font-size: .8rem; font-weight: 600; color: var(--vp-text-leise); }
    .zwei { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
    .knoepfe { display: flex; gap: .5rem; }
    .hinweise { margin-top: .6rem; }
    .hinweise li { border-left: 3px solid var(--vp-rand); padding: .3rem .5rem; margin-bottom: .5rem; background: #fafbfb; }
    .hinweise li.leistung { border-left-color: var(--vp-warnung, #d99a00); }
    .inline { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
    .inline input { padding: .25rem .4rem; font-size: .85rem; }
    .gut { color: var(--vp-erfolg); font-weight: 600; }
    .rot { color: var(--vp-fehler); font-weight: 600; }
  `],
})
export class KundenUebersichtComponent implements OnInit {
  private api = inject(KundenApi);
  private route = inject(ActivatedRoute);
  private ui = inject(UiService);
  private sitzung = inject(SitzungService);
  private marketing = inject(MarketingApi);
  readonly marketingKanal: Record<string, string> = { EMAIL: 'E-Mail', PUSH: 'App-Mitteilung', BRIEF: 'Brief' };
  readonly demo = laufzeit.demo;
  readonly frist = fristText;
  readonly aufgabeText: Record<string, string> = { TERMIN: 'Termin', RUECKRUF: 'Rückruf', WIEDERVORLAGE: 'Wiedervorlage', AUFGABE: 'Aufgabe' };
  readonly k = signal<Versichertenuebersicht | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly arbeitet = signal(false);
  readonly bearbeiten = signal(false);
  readonly kdFehler = signal<Record<string, string>>({});
  readonly kdMeldung = signal<string | null>(null);
  readonly hFehler = signal<Record<string, string>>({});
  readonly hMeldung = signal<string | null>(null);
  readonly widerrufCode = signal<string | null>(null);
  readonly wMeldung = signal<string | null>(null);
  readonly kanal = signal('');
  readonly mitarbeitende = signal<Kundenservicekraft[]>([]);
  /** Laufendes Gespräch (?gespraech=…) und Bezug auf einen Kontakt (?kontakt=…) aus dem Kontaktcenter */
  readonly gespraech = signal<string | null>(null);
  readonly kontaktBezug = signal<string | null>(null);
  readonly artText = ART_TEXT;
  readonly kanalText = KANAL_TEXT;
  readonly richtungText = RICHTUNG_TEXT;
  readonly statusText = VERSICHERUNGSSTATUS_TEXT;
  readonly beziehungText = BEZIEHUNG_TEXT;
  private kundenId = '';
  kd: Kontaktaenderung = { anlass: '' };
  kdKanaele = { email: false, post: false, sms: false };
  neu: NeuerHinweis = { text: '', sichtbarkeit: 'SERVICE' };
  widerrufAnlass = '';

  readonly name = computed(() => {
    const s = this.k()?.stammdaten;
    return s ? `${s.vorname} ${s.nachname}` : this.k()?.kundenId ?? '';
  });
  readonly kanaeleImVerlauf = computed(() => [...new Set((this.k()?.kontaktverlauf ?? []).map(e => e.kanal))]);
  readonly verlauf = computed<Kontakt[]>(() => (this.k()?.kontaktverlauf ?? []).filter(e => !this.kanal() || e.kanal === this.kanal()));
  /** Hinweise mit Leistungsbezug können nur der Kundenberatung zugeordnet werden. */
  readonly zustaendige = computed(() => this.mitarbeitende().filter(m => this.neu.sichtbarkeit !== 'LEISTUNG' || m.rolle === 'KUNDENBERATER'));

  ngOnInit() {
    this.route.paramMap.subscribe((p: ParamMap) => {
      this.kundenId = p.get('kundenId') ?? '';
      this.bearbeiten.set(false);
      this.widerrufCode.set(null);
      this.kanal.set('');
      this.laden();
    });
    this.route.queryParamMap.subscribe(q => {
      this.gespraech.set(q.get('gespraech'));
      this.kontaktBezug.set(q.get('kontakt'));
    });
    this.route.fragment.subscribe(f => { if (f) setTimeout(() => document.getElementById(f)?.scrollIntoView({ block: 'start' }), 300); });
    this.api.mitarbeitende().then(m => this.mitarbeitende.set(m)).catch(() => this.mitarbeitende.set([]));
    this.neu.zustaendigId = this.sitzung.benutzer()?.id;
  }

  async laden() {
    this.fehler.set(null);
    try {
      this.k.set(await this.api.uebersicht(this.kundenId));
    } catch (e) {
      this.k.set(null);
      this.fehler.set(fehlerAus(e).text);
    }
  }

  springen(ev: Event, id: string) {
    ev.preventDefault();
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.focus({ preventScroll: true });
  }

  kanaele(k: { email: boolean; post: boolean; sms: boolean }) {
    const l = [k.email ? 'E-Mail' : '', k.post ? 'Post' : '', k.sms ? 'SMS' : ''].filter(Boolean);
    return l.length ? l.join(', ') : '–';
  }

  bearbeitenStarten() {
    const s = this.k()?.stammdaten;
    if (!s) return;
    this.kd = { telefon: s.telefon ?? '', mobil: s.mobil ?? '', sprache: s.sprache, anlass: '' };
    this.kdKanaele = { ...s.kanaele };
    this.kdFehler.set({});
    this.kdMeldung.set(null);
    this.bearbeiten.set(true);
    setTimeout(() => document.getElementById('kd-tel')?.focus());
  }

  async kontaktSpeichern() {
    this.kdFehler.set({});
    this.kdMeldung.set(null);
    if (!this.kd.anlass?.trim()) {
      this.kdFehler.set({ anlass: 'Bitte geben Sie an, wie die Änderung mitgeteilt wurde.' });
      document.getElementById('kd-anlass')?.focus();
      return;
    }
    this.arbeitet.set(true);
    try {
      this.k.set(await this.api.kontaktAendern(this.kundenId, { ...this.kd, kanaele: { ...this.kdKanaele } }));
      this.bearbeiten.set(false);
      this.ui.erfolg('Die Kontaktdaten wurden geändert.');
    } catch (e) {
      const f = fehlerAus(e);
      if (f.feld) this.kdFehler.set({ [f.feld]: f.text, ...f.felder });
      else this.kdMeldung.set(f.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async hinweisSpeichern() {
    this.hFehler.set({});
    this.hMeldung.set(null);
    if (!this.neu.text.trim()) {
      this.hFehler.set({ text: 'Bitte geben Sie einen Hinweis ein.' });
      document.getElementById('h-text')?.focus();
      return;
    }
    this.arbeitet.set(true);
    try {
      const daten: NeuerHinweis = { text: this.neu.text, sichtbarkeit: this.neu.sichtbarkeit };
      if (this.neu.wiedervorlage) {
        daten.wiedervorlage = this.neu.wiedervorlage;
        daten.zustaendigId = this.neu.zustaendigId;
      }
      this.k.set(await this.api.hinweis(this.kundenId, daten));
      this.neu = { text: '', sichtbarkeit: 'SERVICE', zustaendigId: this.sitzung.benutzer()?.id };
      this.ui.erfolg('Der Hinweis wurde gespeichert.');
    } catch (e) {
      const f = fehlerAus(e);
      if (f.feld) this.hFehler.set({ [f.feld]: f.text });
      else this.hMeldung.set(f.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async erledigen(hinweisId: string) {
    this.arbeitet.set(true);
    try {
      this.k.set(await this.api.erledigt(this.kundenId, hinweisId));
      this.ui.erfolg('Die Wiedervorlage ist erledigt.');
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  widerrufStarten(e: KundenEinwilligung) {
    this.widerrufAnlass = '';
    this.wMeldung.set(null);
    this.widerrufCode.set(e.code);
    setTimeout(() => document.getElementById('w-anlass')?.focus());
  }

  /** Widerspruch gegen allgemeine Informationen im Auftrag der Person (Marketing, Modul 5) */
  async infoWiderspruch(w: boolean) {
    this.arbeitet.set(true);
    try {
      await this.marketing.widerspruchSetzen(this.kundenId, w);
      const k = this.k();
      if (k) this.k.set({ ...k, praeferenzen: { ...k.praeferenzen, informationswiderspruch: w } });
      this.ui.erfolg(w ? 'Widerspruch gegen Informationen erfasst.' : 'Widerspruch gegen Informationen aufgehoben.');
    } catch (err) {
      this.ui.fehler(fehlerAus(err).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async widerrufSpeichern(e: KundenEinwilligung) {
    this.wMeldung.set(null);
    if (!this.widerrufAnlass.trim()) {
      this.wMeldung.set('Bitte geben Sie an, wie widerrufen wurde.');
      return;
    }
    this.arbeitet.set(true);
    try {
      this.k.set(await this.api.widerruf(this.kundenId, e.code, this.widerrufAnlass));
      this.widerrufCode.set(null);
      this.ui.erfolg(`Widerruf erfasst: ${e.titel}`);
    } catch (err) {
      this.wMeldung.set(fehlerAus(err).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async bestandUmschalten() {
    const k = this.k();
    if (!k) return;
    this.arbeitet.set(true);
    try {
      await this.api.bestandSetzen(!k.bestand.erreichbar);
      await this.laden();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

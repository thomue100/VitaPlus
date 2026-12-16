import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { MITARBEITERROLLEN } from '../../core/models';
import { Partner, PartnerApi, Partnerkataloge, Vertrag } from './partner-api.service';
import { dokumentOeffner, PARTNER_STIL, PartnerStatusComponent } from './partner-bausteine';
import { PartnerVerguetungComponent } from '../verguetung/partner-verguetung.component';
import { PartnerPortalComponent } from '../portal/partner-portal.component';
import { Aktionswunsch, HistorieComponent, LebenszyklusComponent, NachweiseComponent } from './partner-teile';

type Reiter = 'uebersicht' | 'vermittler' | 'vertraege' | 'betreuung' | 'bewertung' | 'verguetung' | 'portal' | 'historie';

/** Partner-Detail: Stammdaten, Lebenszyklus, Nachweise, Vermittler, Verträge, Betreuung, Bewertung und Historie. */
@Component({
  selector: 'vs-partner-detail',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, PartnerStatusComponent, LebenszyklusComponent, NachweiseComponent, HistorieComponent, PartnerVerguetungComponent, PartnerPortalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/vertrieb/partner">Zur Partnerliste</a></div> }
    @if (p(); as p) {
      <div class="vs-seitenkopf">
        <h1>{{ p.name }}</h1>
        <span class="leise">{{ p.id }} · {{ p.typName }}</span>
        <vs-partnerstatus [status]="p.status" [text]="p.statusText" />
        <div class="rechts">
          @if (p.darfPflegen) { <a class="btn klein" [routerLink]="['/vertrieb/partner', p.id, 'bearbeiten']"><vp-symbol name="settings" [groesse]="15" /> Stammdaten bearbeiten</a> }
          <a class="btn link klein" routerLink="/vertrieb/partner">Zur Liste</a>
        </div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
      @if (p.status === 'GESPERRT') {
        <div class="hinweis fehler mit-symbol" role="note"><vp-symbol name="shield-alert" [groesse]="18" />
          <p><strong>Gesperrt.</strong> Weder der Partner noch seine Vermittler können Vermittlungen übermitteln. {{ sperrgrund() }}</p></div>
      } @else if (!p.vermittlungMoeglich && p.status !== 'INAKTIV') {
        <div class="hinweis mit-symbol" role="note"><vp-symbol name="circle-alert" [groesse]="18" />
          <p>Vermittlungen werden erst angenommen, wenn der Partner freigegeben oder aktiv ist (aktuell: {{ p.statusText }}).</p></div>
      }
      @if (p.status === 'PRUEFUNG_AUSSTEHEND' && p.pruefung) {
        <div class="hinweis mit-symbol" role="note"><vp-symbol name="users" [groesse]="18" />
          <p>Geprüft von {{ p.pruefung.von }} am {{ p.pruefung.am | datum }}{{ p.pruefung.bemerkung ? ': ' + p.pruefung.bemerkung : '' }}.
            Die Freigabe erteilt eine andere Person aus Compliance oder Vertriebsleitung (Vier-Augen-Prinzip).</p></div>
      }
      <div class="reiter" role="tablist" aria-label="Bereiche des Partners">
        @for (r of reiterListe; track r[0]) {
          <button type="button" role="tab" [id]="'tab-' + r[0]" [attr.aria-selected]="reiter() === r[0]" [attr.aria-controls]="'panel-' + r[0]" (click)="reiter.set(r[0])">{{ r[1] }}{{ zaehler(r[0]) }}</button>
        }
      </div>
      <div role="tabpanel" [id]="'panel-' + reiter()" [attr.aria-labelledby]="'tab-' + reiter()">
      @switch (reiter()) {
        @case ('uebersicht') {
          <div class="spalten">
            <div class="stapel">
              <section class="vs-box">
                <h2>Stammdaten</h2>
                <dl class="daten">
                  <dt>Typ</dt><dd>{{ p.typName }}</dd>
                  @if (p.rechtsform) { <dt>Rechtsform</dt><dd>{{ p.rechtsform }}</dd> }
                  <dt>Kategorie</dt><dd>{{ p.kategorie ? kat()?.kategorien?.[p.kategorie] : '–' }}</dd>
                  <dt>Anschrift</dt><dd>{{ p.anschrift?.strasse }} {{ p.anschrift?.hausnummer }}<br />{{ p.anschrift?.plz }} {{ p.anschrift?.ort }}</dd>
                  <dt>Region</dt><dd>{{ p.regionName || '–' }}</dd>
                  <dt>Kontakt</dt><dd>{{ p.email ?? '–' }}<br />{{ p.telefon }}</dd>
                  @if (p.website) { <dt>Website</dt><dd>{{ p.website }}</dd> }
                  <dt>Betreuung</dt><dd>{{ p.betreuerName ?? 'niemand' }}</dd>
                  @if (p.bank) { <dt>Bankverbindung</dt><dd>{{ p.bank.kontoinhaber }}<br />{{ p.bank.ibanMaskiert }}
                    @if (p.bank.freigabeOffen) { <div class="mangel klein">geändert von {{ p.bank.geaendertVon }} – Freigabe durch die Abrechnung offen</div> }
                    @else if (p.bank.freigegebenVon) { <div class="leise klein">freigegeben von {{ p.bank.freigegebenVon }}</div> }</dd> }
                  @if (p.rechnung?.empfaenger) { <dt>Rechnung an</dt><dd>{{ p.rechnung?.empfaenger }}{{ p.rechnung?.ustId ? ' · ' + p.rechnung?.ustId : '' }}</dd> }
                  <dt>Vertrag</dt><dd>{{ p.vertragsstatusText }}@if (p.vertragsende) { <span> bis {{ p.vertragsende | datum }}</span> }
                    @if (p.verguetungsvereinbarung) { <div class="leise klein">Vergütung: {{ p.verguetungsvereinbarung }}</div> }</dd>
                  <dt>Angelegt</dt><dd>{{ p.erstelltAm | datum }}</dd>
                  @if (p.bemerkung) { <dt>Bemerkung</dt><dd>{{ p.bemerkung }}</dd> }
                </dl>
              </section>
              <section class="vs-box">
                <h2>Ansprechpartner</h2>
                @for (a of p.ansprechpartner ?? []; track $index) {
                  <p class="klein"><strong>{{ a.name }}</strong>{{ a.funktion ? ', ' + a.funktion : '' }}<br />{{ a.email }} {{ a.telefon }}</p>
                } @empty { <p class="leise klein">Noch keine Ansprechpartner erfasst.</p> }
              </section>
            </div>
            <div class="stapel">
              <section class="vs-box">
                <h2>Lebenszyklus</h2>
                <vs-lebenszyklus kennung="partner" [aktionen]="p.aktionen ?? []" [texte]="kat()?.aktionen ?? {}" (ausfuehren)="aktion($event)" />
              </section>
              <section class="vs-box">
                <h2>Nachweise</h2>
                <vs-nachweise objekt="partner" kennung="pn" [id]="p.id" [pflicht]="p.partnertyp?.nachweisePartner ?? []" [nachweise]="p.nachweise" [namen]="kat()?.nachweise ?? {}"
                  [darfPflegen]="!!p.darfPflegen" [heute]="kat()?.heute ?? ''" (geaendert)="neuLaden($event)" />
              </section>
            </div>
          </div>
        }
        @case ('vermittler') {
          <section class="vs-box">
            <h2>Vermittler</h2>
            <div class="tabelle-wrapper">
              <table class="tabelle vs-tabelle">
                <caption class="sr-only">Vermittler des Partners</caption>
                <thead><tr><th scope="col">Vermittler-ID</th><th scope="col">Name</th><th scope="col">Art</th><th scope="col">Status</th><th scope="col">Berechtigt</th><th scope="col">Vermittlung</th></tr></thead>
                <tbody>
                  @for (v of p.vermittler ?? []; track v.id) {
                    <tr>
                      <td class="nowrap"><a class="zeile" [routerLink]="['/vertrieb/vermittler', v.id]">{{ v.id }}</a></td>
                      <td>{{ v.name }}<div class="leise klein">{{ v.email ?? v.telefon }}</div></td>
                      <td>{{ v.typText }}</td>
                      <td><vs-partnerstatus [status]="v.status" [text]="v.statusText" /></td>
                      <td class="nowrap">{{ v.berechtigungVon | datum }}{{ v.berechtigungBis ? ' – ' : '' }}{{ v.berechtigungBis | datum }}</td>
                      <td>@if (v.vermittlungMoeglich) { <span class="gut">möglich</span> } @else { <span class="mangel" [title]="v.vermittlungGesperrtGrund ?? ''">nicht möglich</span>
                        <div class="leise klein">{{ v.vermittlungGesperrtGrund }}</div> }</td>
                    </tr>
                  } @empty { <tr><td colspan="6" class="leise">Noch keine Vermittler zugeordnet.</td></tr> }
                </tbody>
              </table>
            </div>
          </section>
          @if (p.darfPflegen && !['GESPERRT', 'VERTRAGSBEENDIGUNG', 'INAKTIV'].includes(p.status)) {
            <form class="vs-box mt" (submit)="$event.preventDefault(); vermittlerAnlegen()" novalidate>
              <h2>Vermittler zuordnen</h2>
              <div class="raster4">
                @for (f of vermittlerFelder; track f[0]) {
                  <div class="feld"><label [for]="'nv-' + f[0]" [class.pflicht]="f[2]">{{ f[1] }}</label>
                    <input [id]="'nv-' + f[0]" [name]="f[0]" [type]="f[3] ?? 'text'" [(ngModel)]="nv[f[0]]" [attr.aria-invalid]="!!vFehler()[f[0]]" />
                    @if (vFehler()[f[0]]) { <span class="feldfehler">{{ vFehler()[f[0]] }}</span> }</div>
                }
                <div class="feld"><label for="nv-typ" class="pflicht">Art</label>
                  <select id="nv-typ" name="typ" [(ngModel)]="nv['typ']" [attr.aria-invalid]="!!vFehler()['typ']"><option value="">Bitte wählen</option>
                    @for (t of eintraege(kat()?.vermittlertypen); track t[0]) { <option [value]="t[0]">{{ t[1] }}</option> }</select>
                  @if (vFehler()['typ']) { <span class="feldfehler">{{ vFehler()['typ'] }}</span> }</div>
              </div>
              <p class="hilfe">Die Vermittler-ID vergibt VitaSale; sie bleibt unverändert. Anschrift und Nachweise ergänzen Sie im Profil des Vermittlers.</p>
              <button type="submit" class="btn klein primaer">Vermittler zuordnen</button>
            </form>
          }
        }
        @case ('vertraege') {
          <section class="vs-box">
            <h2>Vertragsversionen</h2>
            @for (v of vertraegeAbsteigend(); track v.id) {
              <article class="vertrag">
                <h3>Version {{ v.version }} <span class="plakette-v">{{ kat()?.vertragsstatus?.[v.status] }}</span></h3>
                <dl class="daten">
                  <dt>Laufzeit</dt><dd>{{ v.beginn | datum }} – {{ v.ende ? (v.ende | datum) : 'unbefristet' }}</dd>
                  <dt>Kündigungsfrist</dt><dd>{{ v.kuendigungsfristMonate }} Monat(e)</dd>
                  <dt>Vergütung</dt><dd>{{ v.verguetungsvereinbarung }}</dd>
                  @if (v.aenderung) { <dt>Änderung</dt><dd>{{ v.aenderung }}</dd> }
                  <dt>Dokumente</dt><dd>@for (d of v.dokumente; track d.dateiId) { <button type="button" class="btn link klein" (click)="oeffnen(d.dateiId, d.dateiname)">{{ d.dateiname }}</button> } @empty { – }</dd>
                  <dt>Erstellt</dt><dd>{{ v.erstelltVon }}, {{ v.erstelltAm | datum }}</dd>
                  @if (v.freigegebenVon) { <dt>Freigegeben</dt><dd>{{ v.freigegebenVon }}, {{ v.freigegebenAm | datum }}</dd> }
                  @if (v.abgelehnt) { <dt>Abgelehnt</dt><dd class="mangel">{{ v.abgelehnt }}</dd> }
                  @if (v.kuendigung; as k) { <dt>Gekündigt</dt><dd class="mangel">zum {{ k.zum | datum }} ({{ k.durch === 'PARTNER' ? 'durch den Partner' : 'durch die Kasse' }}, eingegangen {{ k.eingang | datum }}) – {{ k.grund }}</dd> }
                </dl>
                <div class="knopfreihe">
                  @if (v.status === 'ENTWURF' && p.darfPflegen) { <button type="button" class="btn klein primaer" (click)="vertragAktion(v, 'EINREICHEN')">Zur Freigabe einreichen</button> }
                  @if (v.status === 'IN_FREIGABE' && p.darfFreigeben) {
                    <button type="button" class="btn klein primaer" (click)="vertragAktion(v, 'FREIGEBEN')">Vertrag freigeben</button>
                    <button type="button" class="btn klein" (click)="vertragOffen.set(v.id + ':ABLEHNEN')">Ablehnen</button>
                  }
                  @if (v.status === 'FREIGEGEBEN' && !v.kuendigung && (p.darfPflegen || p.darfFreigeben)) { <button type="button" class="btn klein" (click)="vertragOffen.set(v.id + ':KUENDIGEN')">Kündigung erfassen</button> }
                </div>
                @if (vertragOffen() === v.id + ':ABLEHNEN') {
                  <form class="inline mt" (submit)="$event.preventDefault(); vertragAktion(v, 'ABLEHNEN', { grund: vGrund })">
                    <div class="feld wachsen"><label [for]="'abl-' + v.id">Grund der Ablehnung</label><input [id]="'abl-' + v.id" name="grund" [(ngModel)]="vGrund" /></div>
                    <button type="submit" class="btn klein">Ablehnen</button></form>
                }
                @if (vertragOffen() === v.id + ':KUENDIGEN') {
                  <form class="inline mt" (submit)="$event.preventDefault(); vertragAktion(v, 'KUENDIGEN', kuendigung)">
                    <div class="feld"><label for="k-durch">Kündigung durch</label><select id="k-durch" name="durch" [(ngModel)]="kuendigung.durch"><option value="PARTNER">den Partner</option><option value="KASSE">die Kasse</option></select></div>
                    <div class="feld"><label for="k-eingang">Eingegangen am</label><input id="k-eingang" name="eingang" type="date" [(ngModel)]="kuendigung.eingang" /></div>
                    <div class="feld"><label for="k-zum">zum (leer = frühestmöglich)</label><input id="k-zum" name="zum" type="date" [(ngModel)]="kuendigung.zum" /></div>
                    <div class="feld wachsen"><label for="k-grund">Grund</label><input id="k-grund" name="grund" [(ngModel)]="kuendigung.grund" /></div>
                    <button type="submit" class="btn klein">Kündigung speichern</button></form>
                }
              </article>
            } @empty { <p class="leise">Noch kein Vertrag.@if (p.partnertyp?.vertragPflicht) { Für diesen Partnertyp ist ein freigegebener Vertrag Voraussetzung der Freigabe. }</p> }
          </section>
          @if (p.darfPflegen && !offeneVersion() && !['VERTRAGSBEENDIGUNG', 'INAKTIV'].includes(p.status)) {
            <form class="vs-box mt" (submit)="$event.preventDefault(); vertragAnlegen()" novalidate>
              <h2>Neue Vertragsversion</h2>
              <div class="raster4">
                <div class="feld"><label for="nv-beginn" class="pflicht">Beginn</label><input id="nv-beginn" name="beginn" type="date" [(ngModel)]="nvt.beginn" [attr.aria-invalid]="!!tFehler()['beginn']" />
                  @if (tFehler()['beginn']) { <span class="feldfehler">{{ tFehler()['beginn'] }}</span> }</div>
                <div class="feld"><label for="nv-ende">Ende (leer = unbefristet)</label><input id="nv-ende" name="ende" type="date" [(ngModel)]="nvt.ende" [attr.aria-invalid]="!!tFehler()['ende']" />
                  @if (tFehler()['ende']) { <span class="feldfehler">{{ tFehler()['ende'] }}</span> }</div>
                <div class="feld"><label for="nv-frist" class="pflicht">Kündigungsfrist (Monate)</label><input id="nv-frist" name="frist" type="number" min="0" max="12" [(ngModel)]="nvt.kuendigungsfristMonate" [attr.aria-invalid]="!!tFehler()['kuendigungsfristMonate']" />
                  @if (tFehler()['kuendigungsfristMonate']) { <span class="feldfehler">{{ tFehler()['kuendigungsfristMonate'] }}</span> }</div>
                <div class="feld"><label for="nv-vv" class="pflicht">Vergütungsvereinbarung (Referenz)</label><input id="nv-vv" name="vv" [(ngModel)]="nvt.verguetungsvereinbarung" [attr.aria-invalid]="!!tFehler()['verguetungsvereinbarung']" />
                  @if (tFehler()['verguetungsvereinbarung']) { <span class="feldfehler">{{ tFehler()['verguetungsvereinbarung'] }}</span> }</div>
                @if (p.vertraege.length) {
                  <div class="feld breit"><label for="nv-aend" class="pflicht">Was ändert sich?</label><input id="nv-aend" name="aenderung" [(ngModel)]="nvt.aenderung" [attr.aria-invalid]="!!tFehler()['aenderung']" />
                    @if (tFehler()['aenderung']) { <span class="feldfehler">{{ tFehler()['aenderung'] }}</span> }</div>
                }
                <div class="feld breit"><label for="nv-dok">Vertragsdokument (PDF)</label><input id="nv-dok" name="dok" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="vertragsdatei = $any($event.target).files?.[0]" /></div>
              </div>
              <button type="submit" class="btn klein primaer">Entwurf anlegen</button>
            </form>
          }
        }
        @case ('betreuung') {
          @if (p.darfPflegen || p.darfFreigeben) {
            <form class="vs-box" (submit)="$event.preventDefault(); betreuungErfassen()" novalidate>
              <h2>Neuer Eintrag</h2>
              <div class="raster4">
                <div class="feld"><label for="b-art" class="pflicht">Art</label><select id="b-art" name="art" [(ngModel)]="nb.art"><option value="">Bitte wählen</option>
                  @for (a of eintraege(kat()?.betreuungsarten); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select>
                  @if (bFehler()['art']) { <span class="feldfehler">{{ bFehler()['art'] }}</span> }</div>
                <div class="feld breit"><label for="b-betreff" class="pflicht">Betreff</label><input id="b-betreff" name="betreff" [(ngModel)]="nb.betreff" [attr.aria-invalid]="!!bFehler()['betreff']" />
                  @if (bFehler()['betreff']) { <span class="feldfehler">{{ bFehler()['betreff'] }}</span> }</div>
                <div class="feld"><label for="b-person">Gesprächspartner</label><input id="b-person" name="kontaktperson" [(ngModel)]="nb.kontaktperson" /></div>
                @if (nb.art === 'AUFGABE' || nb.art === 'TERMIN') {
                  <div class="feld"><label for="b-faellig" class="pflicht">{{ nb.art === 'TERMIN' ? 'Termin am' : 'Fällig am' }}</label><input id="b-faellig" name="faellig" type="date" [(ngModel)]="nb.faellig" [attr.aria-invalid]="!!bFehler()['faellig']" />
                    @if (bFehler()['faellig']) { <span class="feldfehler">{{ bFehler()['faellig'] }}</span> }</div>
                }
                <div class="feld voll"><label for="b-text">Inhalt</label><textarea id="b-text" name="text" rows="2" [(ngModel)]="nb.text"></textarea>
                  <span class="hilfe">Keine Gesundheitsdaten oder Angaben zu Versicherten.</span></div>
              </div>
              <button type="submit" class="btn klein primaer">Eintrag speichern</button>
            </form>
          }
          <section class="vs-box mt">
            <h2>Kontaktchronik, Termine und Aufgaben</h2>
            <ol class="historie">
              @for (b of p.betreuung ?? []; track b.nr) {
                <li [class]="b.art">
                  <div class="kopfzeile">{{ b.zeitpunkt | datum: true }} · {{ kat()?.betreuungsarten?.[b.art] }} · {{ b.von }}{{ b.kontaktperson ? ' mit ' + b.kontaktperson : '' }}</div>
                  <div><strong>{{ b.betreff }}</strong>
                    @if (b.faellig) { <span [class.mangel]="!b.erledigt && b.faellig < (kat()?.heute ?? '')"> · {{ b.art === 'TERMIN' ? 'am' : 'fällig' }} {{ b.faellig | datum }}</span> }
                    @if (b.erledigt) { <span class="gut"> · erledigt</span> }
                    @else if ((b.art === 'AUFGABE' || b.art === 'TERMIN') && (p.darfPflegen || p.darfFreigeben)) { <button type="button" class="btn link klein" (click)="erledigt(b.nr)">als erledigt markieren</button> }</div>
                  @if (b.text) { <div class="leise klein">{{ b.text }}</div> }
                </li>
              } @empty { <li class="leise">Noch keine Einträge.</li> }
            </ol>
          </section>
        }
        @case ('bewertung') {
          @if (p.bewertung; as b) {
            <div class="kennzahlen">
              <div class="kennzahl"><div class="wert">{{ b.stufe ?? '–' }}</div><div class="bez">Stufe · {{ b.begruendung }}</div></div>
              <div class="kennzahl"><div class="wert">{{ b.vermittlungen }}</div><div class="bez">Vermittlungen ({{ b.vermittlungen12Monate }} in 12 Monaten)</div></div>
              <div class="kennzahl"><div class="wert">{{ b.gewonnen }}</div><div class="bez">bestätigte Mitgliedschaften</div></div>
              <div class="kennzahl"><div class="wert">{{ b.abschlussquote === null ? '–' : b.abschlussquote + ' %' }}</div><div class="bez">Abschlussquote</div></div>
              <div class="kennzahl"><div class="wert">{{ b.stornoquote === null ? '–' : b.stornoquote + ' %' }}</div><div class="bez">abgelehnte oder zurückgezogene Anträge</div></div>
              <div class="kennzahl" [class.warn]="b.beschwerden > 0"><div class="wert">{{ b.beschwerden }}</div><div class="bez">Beschwerden über Werbung</div></div>
              <div class="kennzahl" [class.warn]="!b.nachweiseVollstaendig"><div class="wert">{{ b.nachweiseVollstaendig ? 'Ja' : 'Nein' }}</div><div class="bez">Nachweise vollständig</div></div>
            </div>
            <p class="hilfe">Bewertet wird nur, was objektiv messbar ist. Merkmale der vermittelten Personen (Alter, Gesundheit, Einkommen) spielen keine Rolle.</p>
          }
          <section class="vs-box">
            <h2>Zugeordnete Vermittlungen</h2>
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">Zugeordnete Vermittlungen</caption>
              <thead><tr><th scope="col">Lead</th><th scope="col">Status</th><th scope="col">Datum</th><th scope="col">Vermittler-ID</th></tr></thead>
              <tbody>
                @for (v of p.vermittlungen ?? []; track v.nummer) { <tr><td>{{ v.nummer }}</td><td>{{ v.statusText }}</td><td>{{ v.datum | datum }}</td><td>{{ v.vermittlerId }}</td></tr> }
                @empty { <tr><td colspan="4" class="leise">Noch keine Vermittlungen.</td></tr> }
              </tbody>
            </table>
            <p class="hilfe">Ohne Namen und Kontaktdaten der Interessenten.</p>
          </section>
        }
        @case ('verguetung') { <vs-partner-verguetung [partnerId]="p.id" /> }
        @case ('portal') { <vs-partner-portal [partnerId]="p.id" [vermittler]="p.vermittler ?? []" [darfPflegen]="!!p.darfPflegen" /> }
        @case ('historie') {
          <section class="vs-box"><h2>Historie (Revisionsprotokoll)</h2>
            <vs-historie [eintraege]="p.historie ?? []" [status]="kat()?.status ?? {}" [rollen]="rollen" /></section>
        }
      }
      </div>
    }
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    .mt { margin-top: .75rem; }
    .raster4 { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: .5rem .8rem; margin-bottom: .5rem; }
    .raster4 .breit { grid-column: span 2; }
    .raster4 .voll { grid-column: 1 / -1; }
    .feldfehler { color: var(--vp-fehler); font-size: .82rem; }
    .vertrag { border-top: 1px solid var(--vp-rand); padding: .6rem 0; }
    .vertrag:first-of-type { border-top: 0; padding-top: 0; }
    .vertrag h3 { font-size: .95rem; margin: 0 0 .35rem; }
    .plakette-v { font-size: .78rem; font-weight: 600; color: var(--vp-text-leise); margin-left: .4rem; }
  `],
})
export class PartnerDetailComponent implements OnInit {
  private api = inject(PartnerApi);
  private router = inject(Router);
  readonly oeffnen = dokumentOeffner();
  readonly id = input.required<string>();
  readonly kat = signal<Partnerkataloge | null>(null);
  readonly p = signal<Partner | null>(null);
  readonly fehlerSeite = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly reiter = signal<Reiter>('uebersicht');
  readonly vFehler = signal<Record<string, string>>({});
  readonly tFehler = signal<Record<string, string>>({});
  readonly bFehler = signal<Record<string, string>>({});
  readonly vertragOffen = signal<string | null>(null);
  readonly rollen = MITARBEITERROLLEN as Record<string, string>;
  readonly reiterListe: [Reiter, string][] = [['uebersicht', 'Übersicht'], ['vermittler', 'Vermittler'], ['vertraege', 'Verträge'], ['betreuung', 'Betreuung'],
    ['bewertung', 'Bewertung und Vermittlungen'], ['verguetung', 'Vergütung'], ['portal', 'Partnerportal'], ['historie', 'Historie']];
  readonly vermittlerFelder: [string, string, boolean, string?][] = [['vorname', 'Vorname', true], ['nachname', 'Nachname', true], ['email', 'E-Mail', false, 'email'],
    ['telefon', 'Telefon', false, 'tel'], ['berechtigungVon', 'Berechtigt ab', false, 'date'], ['berechtigungBis', 'Berechtigt bis', false, 'date']];
  nv: Record<string, string> = { typ: '' };
  nvt: { beginn?: string; ende?: string; kuendigungsfristMonate: number; verguetungsvereinbarung?: string; aenderung?: string } = { kuendigungsfristMonate: 3 };
  nb: { art: string; betreff?: string; text?: string; kontaktperson?: string; faellig?: string } = { art: '' };
  kuendigung: { durch: string; eingang?: string; zum?: string; grund?: string } = { durch: 'PARTNER' };
  vGrund = '';
  vertragsdatei?: File;
  private readonly flash = this.router.currentNavigation()?.extras.state?.['meldung'] as string | undefined;

  async ngOnInit() {
    if (this.flash) this.meldung.set({ text: this.flash, fehler: false });
    try {
      this.kat.set(await this.api.kataloge());
      await this.laden();
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  private async laden() { this.p.set(await this.api.partner(this.id())); }

  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }
  zaehler(r: Reiter) {
    const p = this.p();
    if (!p) return '';
    const n = r === 'vermittler' ? p.vermittler?.length : r === 'vertraege' ? p.vertraege.length : r === 'betreuung' ? p.betreuung?.length : undefined;
    return n ? ` (${n})` : '';
  }
  vertraegeAbsteigend(): Vertrag[] { return [...(this.p()?.vertraege ?? [])].reverse(); }
  offeneVersion() { return (this.p()?.vertraege ?? []).some(v => v.status === 'ENTWURF' || v.status === 'IN_FREIGABE'); }
  sperrgrund() {
    const e = (this.p()?.historie ?? []).find(h => h.nachStatus === 'GESPERRT' && h.grund);
    return e ? `Grund: ${e.grund} (${e.wer})` : '';
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
  }

  async neuLaden(text: string) {
    await this.laden();
    this.zeigen(text);
  }

  async aktion(w: Aktionswunsch) {
    try {
      await this.api.aktion(this.id(), w);
      await this.laden();
      this.zeigen(`${this.kat()?.aktionen?.[w.aktion] ?? w.aktion}: erledigt. Status jetzt „${this.p()?.statusText}“.`);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  async vermittlerAnlegen() {
    this.vFehler.set({});
    try {
      const v = await this.api.vermittlerAnlegen(this.id(), Object.fromEntries(Object.entries(this.nv).filter(([, x]) => x)));
      this.nv = { typ: '' };
      await this.laden();
      this.zeigen(`Vermittler ${v.name} mit der Vermittler-ID ${v.id} zugeordnet.`);
    } catch (e) {
      const f = fehlerAus(e);
      this.vFehler.set(f.felder);
      this.zeigen(f.text, true);
    }
  }

  async vertragAnlegen() {
    this.tFehler.set({});
    try {
      const dokumente: string[] = [];
      if (this.vertragsdatei) dokumente.push((await this.api.hochladen(this.vertragsdatei)).id);
      await this.api.vertrag(this.id(), { ...this.nvt, ende: this.nvt.ende || undefined, dokumente });
      this.nvt = { kuendigungsfristMonate: 3 };
      this.vertragsdatei = undefined;
      await this.laden();
      this.zeigen('Vertragsversion als Entwurf angelegt. Zur Freigabe einreichen, sobald das unterschriebene Dokument vorliegt.');
    } catch (e) {
      const f = fehlerAus(e);
      this.tFehler.set(f.felder);
      this.zeigen(f.text, true);
    }
  }

  async vertragAktion(v: Vertrag, aktion: string, extra: object = {}) {
    try {
      await this.api.vertragAktion(this.id(), v.id, { aktion, ...extra });
      this.vertragOffen.set(null);
      this.vGrund = '';
      this.kuendigung = { durch: 'PARTNER' };
      await this.laden();
      const texte: Record<string, string> = { EINREICHEN: 'zur Freigabe eingereicht', FREIGEBEN: 'freigegeben', ABLEHNEN: 'abgelehnt', KUENDIGEN: 'gekündigt' };
      this.zeigen(`Vertragsversion ${v.version} ${texte[aktion]}.`);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  async betreuungErfassen() {
    this.bFehler.set({});
    try {
      await this.api.betreuung(this.id(), this.nb);
      this.nb = { art: '' };
      await this.laden();
      this.zeigen('Eintrag gespeichert.');
    } catch (e) {
      const f = fehlerAus(e);
      this.bFehler.set(f.felder);
      this.zeigen(f.text, true);
    }
  }

  async erledigt(nr: number) {
    try {
      await this.api.erledigt(this.id(), nr);
      await this.laden();
      this.zeigen('Als erledigt markiert.');
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}

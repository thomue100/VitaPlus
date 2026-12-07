import { ChangeDetectionStrategy, Component, ElementRef, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type * as L from 'leaflet';
import { anEchtesBackend } from '../../core/laufzeit';
import { fehlertext } from '../../core/services/auth.interceptor';
import { ArztApi, ArztSuche, Praxis } from '../../core/services/service-api.service';
import { SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';
import { formatDatum } from '../../core/util/datum';
import { apiFehler } from '../../core/api-typen';

/** Fachrichtungen wie in der Aufbereitung der OpenStreetMap-Daten (werkzeuge/osm/aufbereiten.mjs im Backend) */
const ARZT_FACHRICHTUNGEN = ['Allgemeinmedizin', 'Anästhesiologie', 'Arbeitsmedizin', 'Augenheilkunde', 'Chirurgie', 'Endokrinologie und Diabetologie',
  'Frauenheilkunde', 'Gastroenterologie', 'Hals-Nasen-Ohren-Heilkunde', 'Hämatologie und Onkologie', 'Haut- und Geschlechtskrankheiten', 'Innere Medizin',
  'Kardiologie', 'Kinder- und Jugendmedizin', 'Lungenheilkunde', 'Nephrologie', 'Neurologie', 'Orthopädie', 'Psychiatrie und Psychotherapie',
  'Radiologie', 'Rheumatologie', 'Urologie'];
const WEITERE = ['Zahnmedizin', 'Kieferorthopädie', 'Mund-Kiefer-Gesichtschirurgie', 'Psychotherapie', 'Physiotherapie', 'Apotheke'];
const ART: Record<string, string> = { ARZTPRAXIS: 'Arztpraxis', ZAHNARZT: 'Zahnarztpraxis', PHYSIOTHERAPIE: 'Physiotherapie', PSYCHOTHERAPIE: 'Psychotherapie', APOTHEKE: 'Apotheke' };
const OSM_TYP: Record<string, string> = { n: 'node', w: 'way', r: 'relation' };

@Component({
  selector: 'vp-arztsuche',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="seitenkopf"><div><h1>Arzt- und Praxissuche</h1>
      <p class="leise">Praxen, Zahnärzte, Physiotherapie und Apotheken in Ihrer Nähe – mit Daten aus OpenStreetMap.</p></div></div>

    @if (!verfuegbarImModus) {
      <section class="hinweis info">
        <h2>In der Simulation nicht verfügbar</h2>
        <p>Die Arztsuche nutzt echte, öffentlich zugängliche Praxisdaten aus OpenStreetMap und steht nur mit dem echten Backend zur Verfügung.</p>
        <p>Einen Termin vermittelt Ihnen der Terminservice der Kassenärztlichen Vereinigungen: <a href="https://www.116117.de/de/terminservice.php" target="_blank" rel="noopener">116117.de</a> oder Telefon 116117.</p>
      </section>
    } @else {
      <form class="karte" (ngSubmit)="suchen(1)">
        <div class="feldgruppe">
          <div class="feld"><label for="a-ort" class="pflicht">PLZ oder Ort</label>
            <input id="a-ort" name="ort" [(ngModel)]="f.ort" placeholder="z. B. 10405 oder Leipzig" autocomplete="postal-code" maxlength="60" [attr.aria-invalid]="ortFehler() ? true : null" [attr.aria-describedby]="ortFehler() ? 'a-ort-fehler' : null" />
            @if (ortFehler()) { <span id="a-ort-fehler" class="feldfehler">{{ ortFehler() }}</span> }</div>
          <div class="feld"><label for="a-umkreis">Umkreis</label><select id="a-umkreis" name="umkreis" [(ngModel)]="f.umkreis">
            @for (u of [2, 5, 10, 25, 50]; track u) { <option [ngValue]="u">{{ u }} km</option> }</select></div>
          <div class="feld"><label for="a-fach">Fachrichtung</label><select id="a-fach" name="fach" [(ngModel)]="f.fachrichtung"><option value="">Alle</option>
            <optgroup label="Arztpraxen">@for (x of arztFachrichtungen; track x) { <option [value]="x">{{ x }}</option> }</optgroup>
            <optgroup label="Weitere">@for (x of weitere; track x) { <option [value]="x">{{ x }}</option> }</optgroup></select></div>
          <div class="feld"><label for="a-q">Name oder Stichwort</label><input id="a-q" name="q" [(ngModel)]="f.q" placeholder="z. B. Hausarzt, Kinderarzt" maxlength="80" /></div>
          <div class="feld breit"><label class="auswahl"><input type="checkbox" name="rs" [(ngModel)]="f.rollstuhl" /> rollstuhlgerecht (laut OpenStreetMap)</label></div>
        </div>
        <div class="aktionen"><button class="btn primaer" type="submit" [disabled]="laedt()">Suchen</button>
          @if (sitzung.angemeldet()) { <button class="btn link" type="button" (click)="favoritenZeigen()">Gemerkte Praxen</button> }</div>
      </form>

      @if (ergebnis(); as e) {
        @if (!e.verfuegbar) {
          <section class="hinweis info"><p>Die Praxisdaten werden gerade eingerichtet. Bitte versuchen Sie es später noch einmal.</p></section>
        } @else {
          <div class="zeile">
            <p class="leise" aria-live="polite">
              @if (nurFavoriten()) { {{ e.treffer }} gemerkte Praxen }
              @else { {{ e.treffer }} Treffer im Umkreis von {{ e.umkreis }} km um {{ e.mittelpunkt?.plz || '' }} {{ e.mittelpunkt?.ort || '' }} }
            </p>
            @if (e.ergebnisse.length) {
              <button class="btn klein" type="button" (click)="karteUmschalten()" [attr.aria-expanded]="karteSichtbar()" aria-controls="arzt-karte">{{ karteSichtbar() ? 'Karte ausblenden' : 'Karte anzeigen' }}</button>
            }
          </div>
          <div id="arzt-karte" #karte class="arzt-karte" [hidden]="!karteSichtbar()" role="region" aria-label="Karte der Treffer"></div>
          <ul class="liste-ohne karte">
            @for (a of e.ergebnisse; track a.id; let i = $index) {
              <li>
                <div class="zeile">
                  <div>
                    <strong>{{ seitenStart() + i + 1 }}. {{ a.name }}</strong> <span class="badge">{{ artText(a.art) }}</span>
                    @for (fr of a.fachrichtungen; track fr) { @if (fr !== artText(a.art)) { <span class="badge blau">{{ fr }}</span> } }<br />
                    <span class="klein">{{ adresse(a) }}@if (a.entfernungKm !== undefined) { · {{ km(a.entfernungKm) }} entfernt }</span><br />
                    @if (a.telefon) { <span class="klein">Tel. <a [href]="'tel:' + telefonLink(a.telefon)">{{ a.telefon }}</a></span><br /> }
                    @if (a.oeffnungszeiten) { <span class="klein leise">Öffnungszeiten laut OpenStreetMap: {{ a.oeffnungszeiten }}</span><br /> }
                    @if (a.rollstuhl === 'yes') { <span class="badge gruen">rollstuhlgerecht</span> }
                    @if (a.rollstuhl === 'limited') { <span class="badge gelb">eingeschränkt rollstuhlgerecht</span> }
                    <span class="klein">
                      @if (webseite(a.webseite); as w) { <a [href]="w" target="_blank" rel="noopener nofollow">Webseite</a> · }
                      <a [href]="osmLink(a.id)" target="_blank" rel="noopener">In OpenStreetMap ansehen</a></span>
                  </div>
                  @if (sitzung.angemeldet()) {
                    <button class="btn klein" type="button" (click)="favorit(a)" [attr.aria-pressed]="a.favorit">{{ a.favorit ? '★ Gemerkt' : '☆ Merken' }}</button>
                  }
                </div>
              </li>
            } @empty { <li class="leer">Keine Praxen gefunden. Vergrößern Sie den Umkreis oder ändern Sie die Fachrichtung.</li> }
          </ul>
          @if (e.seiten > 1 && !nurFavoriten()) {
            <nav class="aktionen" aria-label="Seiten">
              <button class="btn klein" type="button" [disabled]="e.seite === 1 || laedt()" (click)="suchen(e.seite - 1)">← Zurück</button>
              <span>Seite {{ e.seite }} von {{ e.seiten }}</span>
              <button class="btn klein" type="button" [disabled]="e.seite === e.seiten || laedt()" (click)="suchen(e.seite + 1)">Weiter →</button>
            </nav>
          }
        }
      }

      <section class="karte klein leise">
        <p><strong>Quelle:</strong> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a>, Lizenz
          <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener">ODbL</a>@if (stand(); as s) {, Datenstand {{ datum(s.geladenAm) }} }.
          Die Angaben werden von Freiwilligen gepflegt und können unvollständig oder veraltet sein. Ob eine Praxis gesetzlich Versicherte behandelt, ist nicht erfasst – bitte fragen Sie vorab nach.</p>
        <p>Termine buchen Sie direkt bei der Praxis oder über den Terminservice der Kassenärztlichen Vereinigungen:
          <a href="https://www.116117.de/de/terminservice.php" target="_blank" rel="noopener">116117.de</a> bzw. Telefon 116117.</p>
      </section>
    }`,
})
export class ArztsucheComponent implements OnInit, OnDestroy {
  private api = inject(ArztApi);
  private ui = inject(UiService);
  readonly sitzung = inject(SitzungService);
  readonly verfuegbarImModus = anEchtesBackend('GET', '/api/aerzte');
  readonly arztFachrichtungen = ARZT_FACHRICHTUNGEN;
  readonly weitere = WEITERE;
  readonly ergebnis = signal<ArztSuche | null>(null);
  readonly stand = signal<{ geladenAm: string; praxen: number } | null>(null);
  readonly nurFavoriten = signal(false);
  readonly laedt = signal(false);
  readonly ortFehler = signal('');
  readonly karteSichtbar = signal(false);
  readonly seitenStart = signal(0);
  private readonly karteElement = viewChild<ElementRef<HTMLDivElement>>('karte');
  private karte?: L.Map;
  private ebene?: L.LayerGroup;
  f = { ort: '', umkreis: 10, fachrichtung: '', q: '', rollstuhl: false };

  readonly datum = formatDatum;
  artText = (a: string) => ART[a] ?? a;
  km = (n: number) => `${n.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`;
  telefonLink = (t: string) => t.replace(/[^\d+]/g, '');
  osmLink = (id: string) => `https://www.openstreetmap.org/${OSM_TYP[id[0]] ?? 'node'}/${id.slice(1)}`;
  adresse = (a: Praxis) => [[a.strasse, a.hausnummer].filter(Boolean).join(' '), [a.plz, a.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'Adresse nicht angegeben';

  webseite(w?: string | null): string | null {
    if (!w) return null;
    const u = /^https?:\/\//i.test(w) ? w : /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(w) ? `https://${w}` : null;
    try { return u && ['http:', 'https:'].includes(new URL(u).protocol) ? u : null; } catch { return null; }
  }

  ngOnInit() {
    if (!this.verfuegbarImModus) return;
    const plz = this.sitzung.benutzer()?.adresse?.plz;
    if (plz) {
      this.f.ort = plz;
      this.suchen(1);
    }
  }

  ngOnDestroy() {
    this.karte?.remove();
  }

  async suchen(seite: number) {
    this.ortFehler.set('');
    if (!this.f.ort.trim()) {
      this.ortFehler.set('Bitte geben Sie eine Postleitzahl oder einen Ort an.');
      return;
    }
    this.laedt.set(true);
    try {
      const e = await this.api.suchen({ ...this.f, seite });
      this.nurFavoriten.set(false);
      this.seitenStart.set((e.seite - 1) * 20);
      this.ergebnis.set(e);
      if (e.stand) this.stand.set(e.stand);
      this.karteAktualisieren();
    } catch (ausnahme) {
      const e = apiFehler(ausnahme);
      if (e?.error?.feld === 'ort' || e?.status === 404) this.ortFehler.set(fehlertext(e));
      else this.ui.fehler(fehlertext(e));
    } finally {
      this.laedt.set(false);
    }
  }

  async favoritenZeigen() {
    try {
      const l = await this.api.favoriten();
      this.nurFavoriten.set(true);
      this.seitenStart.set(0);
      this.ergebnis.set({ verfuegbar: true, treffer: l.length, seite: 1, seiten: 1, ergebnisse: l });
      this.karteAktualisieren();
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    }
  }

  async favorit(a: Praxis) {
    try {
      await this.api.favorit(a.id, !a.favorit);
      a.favorit = !a.favorit;
      if (this.nurFavoriten()) this.favoritenZeigen();
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    }
  }

  async karteUmschalten() {
    this.karteSichtbar.set(!this.karteSichtbar());
    if (this.karteSichtbar()) await this.karteAktualisieren();
  }

  /** Karte erst bei Bedarf laden; Kacheln von tile.openstreetmap.org nur für den sichtbaren Ausschnitt (Tile Usage Policy) */
  private async karteAktualisieren() {
    const el = this.karteElement()?.nativeElement;
    const e = this.ergebnis();
    if (!this.karteSichtbar() || !el || !e) return;
    const leaflet = await import('leaflet');
    if (!document.getElementById('leaflet-stil')) {
      const link = Object.assign(document.createElement('link'), { id: 'leaflet-stil', rel: 'stylesheet', href: 'leaflet.css' });
      document.head.appendChild(link);
    }
    if (!this.karte) {
      this.karte = leaflet.map(el, { scrollWheelZoom: false });
      leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a>',
      }).addTo(this.karte);
      this.ebene = leaflet.layerGroup().addTo(this.karte);
    }
    setTimeout(() => this.karte?.invalidateSize());
    this.ebene!.clearLayers();
    const punkte: [number, number][] = [];
    e.ergebnisse.forEach((a, i) => {
      const inhalt = document.createElement('div');
      const titel = document.createElement('strong');
      titel.textContent = `${this.seitenStart() + i + 1}. ${a.name}`;
      const zeile = document.createElement('div');
      zeile.textContent = this.adresse(a);
      inhalt.append(titel, zeile);
      leaflet.circleMarker([a.lat, a.lon], { radius: 8, color: '#0b6e69', weight: 2, fillOpacity: 0.7 })
        .bindTooltip(`${this.seitenStart() + i + 1}`, { permanent: false }).bindPopup(inhalt).addTo(this.ebene!);
      punkte.push([a.lat, a.lon]);
    });
    if (e.mittelpunkt && !this.nurFavoriten()) {
      leaflet.circle([e.mittelpunkt.lat, e.mittelpunkt.lon], { radius: (e.umkreis ?? 10) * 1000, color: '#1d6fb8', weight: 1, fillOpacity: 0.04, interactive: false }).addTo(this.ebene!);
      punkte.push([e.mittelpunkt.lat, e.mittelpunkt.lon]);
    }
    if (punkte.length) this.karte.fitBounds(leaflet.latLngBounds(punkte), { padding: [24, 24], maxZoom: 16 });
  }
}

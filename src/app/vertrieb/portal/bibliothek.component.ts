import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SitzungService } from '../../core/services/sitzung.service';
import { dokumentAnzeigen } from '../../shared/dokumente/vorschau';
import { DatumPipe } from '../../shared/pipes';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { PORTAL_KATEGORIEN, Portaldokument, PortalInternApi } from './portal-intern-api.service';

/** Bibliothek des Partnerportals pflegen: Dokumente veröffentlichen und zurückziehen, Kenntnisnahmen der Richtlinien einsehen. */
@Component({
  selector: 'vs-bibliothek',
  imports: [FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Bibliothek des Partnerportals</h1>
      <div class="rechts"><a class="btn link klein" routerLink="/vertrieb/portalnachrichten">Nachrichten aus dem Portal</a>
        @if (!neu()) { <button type="button" class="btn primaer klein" (click)="neu.set(true)">Dokument veröffentlichen</button> }</div></div>
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="bib-meldung">{{ m.text }}</div> }
    @if (neu()) {
      <section class="vs-box mb">
        <h2>Dokument veröffentlichen</h2>
        <form class="formular" (submit)="$event.preventDefault(); anlegen()" aria-label="Dokument veröffentlichen">
          <div class="inline">
            <div class="feld"><label for="b-kat">Art</label><select id="b-kat" name="kategorie" [(ngModel)]="d.kategorie" [attr.aria-invalid]="!!f()['kategorie']">
              <option value="">Bitte wählen</option>@for (k of kategorien(); track k[0]) { <option [value]="k[0]">{{ k[1] }}</option> }</select></div>
            <div class="feld wachsen"><label for="b-titel">Titel</label><input id="b-titel" name="titel" [(ngModel)]="d.titel" [attr.aria-invalid]="!!f()['titel']" /></div>
            <div class="feld"><label for="b-version">Fassung</label><input id="b-version" name="version" placeholder="1" [(ngModel)]="d.version" /></div>
            <div class="feld"><label for="b-ab">Gültig ab</label><input id="b-ab" name="gueltigAb" type="date" [(ngModel)]="d.gueltigAb" /></div>
          </div>
          <div class="feld"><label for="b-beschr">Beschreibung</label><input id="b-beschr" name="beschreibung" [(ngModel)]="d.beschreibung" /></div>
          <div class="inline">
            <div class="feld"><label for="b-partner">Nur für Partner (Nummer, optional)</label><input id="b-partner" name="partnerId" placeholder="P-…" [(ngModel)]="d.partnerId" [attr.aria-invalid]="!!f()['partnerId']" /></div>
            <div class="feld wachsen"><label for="b-datei">Datei (PDF, JPG oder PNG)</label><input id="b-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="datei = $any($event.target).files?.[0] ?? null" [attr.aria-invalid]="!!f()['datei']" /></div>
          </div>
          @if (d.kategorie !== 'VERTRAG') { <label class="klein"><input type="checkbox" name="fuerVermittler" [(ngModel)]="d.fuerVermittler" /> Auch für Vermittlerkonten sichtbar</label> }
          @if (d.kategorie === 'RICHTLINIE') { <label class="klein"><input type="checkbox" name="bestaetigung" [(ngModel)]="d.bestaetigungPflicht" /> Kenntnisnahme muss bestätigt werden</label> }
          @for (x of fehlerListe(); track x) { <p class="feldfehler">{{ x }}</p> }
          <div class="knopfreihe"><button type="submit" class="btn primaer klein">Veröffentlichen</button><button type="button" class="btn link klein" (click)="neu.set(false)">Abbrechen</button></div>
          <p class="hilfe">Neue Richtlinien und Unterlagen für einen Partner kündigt das Portal den Partnern an. Richtlinien gibt die Compliance oder die Vertriebsleitung heraus.</p>
        </form>
      </section>
    }
    <table class="tabelle vs-tabelle"><caption class="sr-only">Dokumente im Partnerportal</caption>
      <thead><tr><th scope="col">Nr.</th><th scope="col">Titel</th><th scope="col">Art</th><th scope="col">Für</th><th scope="col">Gültig ab</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Aktionen</span></th></tr></thead>
      <tbody>
        @for (x of liste(); track x.id) {
          <tr [class.leise]="x.status !== 'AKTIV'">
            <td>{{ x.id }}</td>
            <td><strong>{{ x.titel }}</strong>@if (x.version) { <span class="leise"> · Fassung {{ x.version }}</span> }<div class="leise klein">{{ x.dateiname }}</div>
              @if (x.bestaetigungPflicht) {
                <details class="klein"><summary>{{ x.kenntnisnahmen?.length ?? 0 }} Kenntnisnahmen</summary>
                  <ul>@for (k of x.kenntnisnahmen ?? []; track $index) { <li>{{ k.name }} ({{ k.partner }}) – {{ k.am | datum: true }}</li> }</ul></details>
              }</td>
            <td>{{ x.kategorieText }}</td>
            <td>{{ x.partnerName ?? (x.partnerId ?? 'alle Partner') }}@if (x.fuerVermittler === false) { <div class="leise klein">nur Unternehmen</div> }</td>
            <td class="nowrap">{{ x.gueltigAb | datum }}</td>
            <td>{{ x.status === 'AKTIV' ? 'veröffentlicht' : 'zurückgezogen' }}</td>
            <td class="nowrap"><button type="button" class="btn link klein" (click)="ansehen(x)">Ansehen</button>
              @if (x.status === 'AKTIV') { <button type="button" class="btn link klein" (click)="zurueckziehen(x)">Zurückziehen</button> }</td>
          </tr>
        } @empty { <tr><td colspan="7" class="leise">Keine Dokumente.</td></tr> }
      </tbody>
    </table>
  `,
  styles: [VS_STIL, PARTNER_STIL, `.formular { display: grid; gap: .5rem; } .feldfehler { color: var(--vp-fehler); font-size: .8rem; margin: 0; } .mb { margin-bottom: .75rem; }`],
})
export class BibliothekComponent implements OnInit {
  private api = inject(PortalInternApi);
  private sitzung = inject(SitzungService);
  readonly liste = signal<Portaldokument[]>([]);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly fehlerListe = computed(() => [...new Set(Object.values(this.f()))]);
  readonly neu = signal(false);
  /** Richtlinien nur für Compliance und Vertriebsleitung anbieten */
  readonly kategorien = computed(() => Object.entries(PORTAL_KATEGORIEN)
    .filter(([k]) => k !== 'RICHTLINIE' || ['COMPLIANCE', 'VERTRIEBSLEITUNG'].includes(this.sitzung.benutzer()?.rolle ?? '')));
  d = { kategorie: '', titel: '', version: '', gueltigAb: '', beschreibung: '', partnerId: '', fuerVermittler: true, bestaetigungPflicht: true };
  datei: File | null = null;

  async ngOnInit() {
    await this.laden();
  }

  private async laden() {
    try {
      this.liste.set(await this.api.bibliothek());
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('bib-meldung')?.focus());
  }

  async anlegen() {
    this.f.set({});
    try {
      const dateiId = this.datei ? (await this.api.hochladen(this.datei)).id : '';
      const x = await this.api.dokumentAnlegen({ ...this.d, partnerId: this.d.partnerId.trim().toUpperCase(), dateiId });
      this.neu.set(false);
      this.d = { kategorie: '', titel: '', version: '', gueltigAb: '', beschreibung: '', partnerId: '', fuerVermittler: true, bestaetigungPflicht: true };
      this.datei = null;
      await this.laden();
      this.zeigen(`${x.titel} ist im Partnerportal veröffentlicht (${x.id}).`);
    } catch (e) {
      const r = fehlerAus(e);
      this.f.set(Object.keys(r.felder).length ? r.felder : { allgemein: r.text });
    }
  }

  async zurueckziehen(x: Portaldokument) {
    if (!confirm(`„${x.titel}“ aus dem Partnerportal zurückziehen?`)) return;
    try {
      await this.api.zurueckziehen(x.id);
      await this.laden();
      this.zeigen(`${x.titel} ist zurückgezogen.`);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  async ansehen(x: Portaldokument) {
    if (!x.dateiId) return;
    try {
      dokumentAnzeigen(x.titel, await this.api.datei(x.dateiId), x.dateiname);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}

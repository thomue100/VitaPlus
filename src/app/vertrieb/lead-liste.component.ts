import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../shared/pipes';
import { SymbolComponent } from '../shared/symbol.component';
import { AmpelComponent, fehlerAus, StatusComponent, VS_STIL } from './vertrieb-bausteine';
import { Lead, LeadFilter, VertriebApi, Vertriebskataloge } from './vertrieb-api.service';

/** Listenansicht mit Filtern (Quelle, Status, Zuständige, Gebiet, Zeitraum, Einwilligung) und Suche; Filter stehen in der URL. */
@Component({
  selector: 'vs-lead-liste',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, AmpelComponent, StatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Leads</h1>
      <span class="leise klein" role="status">{{ leads().length }} Treffer</span>
    </div>
    <form class="vs-filter" (submit)="$event.preventDefault(); laden()" aria-label="Leads filtern">
      <div class="feld"><label for="f-suche">Suche</label><input id="f-suche" name="suche" type="search" [(ngModel)]="f.suche" placeholder="Name, Nummer, E-Mail, Telefon" /></div>
      <div class="feld"><label for="f-status">Status</label>
        <select id="f-status" name="status" [(ngModel)]="f.status" (ngModelChange)="laden()"><option value="">Alle</option><option value="NEU,KONTAKTIERT,QUALIFIZIERT,ANTRAG_LAEUFT">Alle offenen</option>
          @for (s of eintraege(kat()?.status); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
      <div class="feld"><label for="f-quelle">Quelle</label>
        <select id="f-quelle" name="quelle" [(ngModel)]="f.quelle" (ngModelChange)="laden()"><option value="">Alle</option>
          @for (s of eintraege(kat()?.quellen); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
      <div class="feld"><label for="f-zust">Zuständig</label>
        <select id="f-zust" name="zustaendig" [(ngModel)]="f.zustaendig" (ngModelChange)="laden()"><option value="">Alle</option><option value="ohne">Niemand zugeordnet</option>
          @for (p of kat()?.mitarbeitende ?? []; track p.id) { <option [value]="p.id">{{ p.name }}</option> }</select></div>
      <div class="feld"><label for="f-gebiet">Gebiet</label>
        <select id="f-gebiet" name="gebiet" [(ngModel)]="f.gebiet" (ngModelChange)="laden()"><option value="">Alle</option>
          @for (s of eintraege(kat()?.gebiete); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
      <div class="feld"><label for="f-einw">Einwilligung</label>
        <select id="f-einw" name="einwilligung" [(ngModel)]="f.einwilligung" (ngModelChange)="laden()"><option value="">Alle</option>
          @for (s of eintraege(kat()?.einwilligung); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
      <div class="feld"><label for="f-von">Angelegt ab</label><input id="f-von" name="von" type="date" [(ngModel)]="f.von" (change)="laden()" /></div>
      <div class="feld"><label for="f-bis">bis</label><input id="f-bis" name="bis" type="date" [(ngModel)]="f.bis" (change)="laden()" /></div>
      <button type="submit" class="btn klein primaer"><vp-symbol name="search" [groesse]="15" /> Suchen</button>
      <button type="button" class="btn link klein" (click)="zuruecksetzen()">Filter zurücksetzen</button>
    </form>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <div class="tabelle-wrapper vs-box" style="padding:0">
      <table class="tabelle vs-tabelle">
        <caption class="sr-only">Leads</caption>
        <thead><tr><th scope="col">Nr.</th><th scope="col">Name</th><th scope="col">Status</th><th scope="col">Quelle</th><th scope="col">Ort / Gebiet</th>
          <th scope="col">Zuständig</th><th scope="col">Einwilligung</th><th scope="col">Wiedervorlage</th><th scope="col">Angelegt</th></tr></thead>
        <tbody>
          @for (l of leads(); track l.id) {
            <tr class="klickbar" (click)="oeffnen(l)">
              <td class="nowrap">{{ l.nummer }}</td>
              <td><a class="zeile" [routerLink]="['/vertrieb/leads', l.id]" (click)="$event.stopPropagation()">{{ l.vorname }} {{ l.nachname }}</a>
                <div class="leise klein">{{ l.email ?? l.telefon }}</div></td>
              <td><vs-status [status]="l.status" [text]="kat()?.status?.[l.status] ?? l.status" />
                @if (l.verlustgrund) { <div class="leise klein">{{ kat()?.verlustgruende?.[l.verlustgrund] }}</div> }</td>
              <td>{{ kat()?.quellen?.[l.quelle] }}</td>
              <td>{{ l.ort ?? '–' }}<div class="leise klein">{{ gebietKurz(l.gebiet) }}</div></td>
              <td>{{ l.zustaendigName ?? '–' }}</td>
              <td>@if (l.kontaktErlaubt) { <span>{{ l.einwilligung === 'JA' ? 'Ja' : 'Rechtsgrundlage' }}</span> } @else { <span class="warn-einwilligung"><vp-symbol name="shield-alert" [groesse]="13" /> Keine</span> }</td>
              <td>@if (l.wiedervorlage) { <vs-ampel [ampel]="l.ampel" [datum]="l.wiedervorlage.datum" /> } @else { – }</td>
              <td class="nowrap">{{ l.erstelltAm | datum }}</td>
            </tr>
          } @empty {
            <tr><td colspan="9" class="leise">{{ laedt() ? 'Wird geladen …' : 'Keine Leads zu diesen Filtern.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [VS_STIL],
})
export class LeadListeComponent implements OnInit {
  private api = inject(VertriebApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly kat = signal<Vertriebskataloge | null>(null);
  readonly leads = signal<Lead[]>([]);
  readonly laedt = signal(true);
  readonly fehler = signal<string | null>(null);
  f: LeadFilter = {};
  readonly gebietNamen = computed(() => this.kat()?.gebiete ?? {});

  async ngOnInit() {
    this.f = { ...this.route.snapshot.queryParams } as LeadFilter;
    try {
      this.kat.set(await this.api.kataloge());
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
    await this.laden();
  }

  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }
  gebietKurz(g?: string) { return g ? (this.gebietNamen()[g] ?? g) : ''; }

  async laden() {
    this.laedt.set(true);
    this.fehler.set(null);
    const filter = Object.fromEntries(Object.entries(this.f).filter(([, v]) => !!v)) as LeadFilter;
    this.router.navigate([], { queryParams: filter, replaceUrl: true });
    try {
      this.leads.set(await this.api.leads(filter));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    } finally {
      this.laedt.set(false);
    }
  }

  zuruecksetzen() {
    this.f = {};
    this.laden();
  }

  oeffnen(l: Lead) { this.router.navigate(['/vertrieb/leads', l.id]); }
}

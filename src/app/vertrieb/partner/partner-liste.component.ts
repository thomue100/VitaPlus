import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Partner, PartnerApi, PartnerFilter, Partnerkataloge } from './partner-api.service';
import { PARTNER_STIL, PartnerStatusComponent } from './partner-bausteine';

/** Partnerliste mit Suche und Filtern (Typ, Status, Region, Betreuung, Vertragsablauf); Filter stehen in der URL. */
@Component({
  selector: 'vs-partner-liste',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, PartnerStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Partner</h1>
      <span class="leise klein" role="status">{{ partner().length }} Treffer</span>
      <div class="rechts"><a class="btn link klein" routerLink="/vertrieb/partnertypen">Partnertypen</a></div>
    </div>
    <form class="vs-filter" (submit)="$event.preventDefault(); laden()" aria-label="Partner filtern">
      <div class="feld"><label for="p-suche">Suche</label><input id="p-suche" name="suche" type="search" [(ngModel)]="f.suche" placeholder="Name, Nummer, Ort, E-Mail" /></div>
      <div class="feld"><label for="p-typ">Typ</label>
        <select id="p-typ" name="typ" [(ngModel)]="f.typ" (ngModelChange)="laden()"><option value="">Alle</option>
          @for (t of kat()?.typen ?? []; track t.schluessel) { <option [value]="t.schluessel">{{ t.name }}</option> }</select></div>
      <div class="feld"><label for="p-status">Status</label>
        <select id="p-status" name="status" [(ngModel)]="f.status" (ngModelChange)="laden()"><option value="">Alle</option>
          <option value="FREIGEGEBEN,AKTIV">Vermittlung möglich</option>
          @for (s of eintraege(kat()?.status); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
      <div class="feld"><label for="p-region">Region</label>
        <select id="p-region" name="region" [(ngModel)]="f.region" (ngModelChange)="laden()"><option value="">Alle</option>
          @for (s of eintraege(kat()?.regionen); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
      <div class="feld"><label for="p-betreuer">Betreuung</label>
        <select id="p-betreuer" name="betreuer" [(ngModel)]="f.betreuer" (ngModelChange)="laden()"><option value="">Alle</option><option value="ohne">Niemand</option>
          @for (b of kat()?.betreuung ?? []; track b.id) { <option [value]="b.id">{{ b.name }}</option> }</select></div>
      <div class="feld"><label for="p-ablauf">Vertragsablauf</label>
        <select id="p-ablauf" name="ablaufTage" [(ngModel)]="f.ablaufTage" (ngModelChange)="laden()"><option value="">Alle</option>
          <option value="30">in 30 Tagen</option><option value="90">in 90 Tagen</option><option value="365">in einem Jahr</option></select></div>
      <button type="submit" class="btn klein primaer"><vp-symbol name="search" [groesse]="15" /> Suchen</button>
      <button type="button" class="btn link klein" (click)="zuruecksetzen()">Filter zurücksetzen</button>
    </form>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <div class="tabelle-wrapper vs-box" style="padding:0">
      <table class="tabelle vs-tabelle">
        <caption class="sr-only">Partner</caption>
        <thead><tr><th scope="col">Nr.</th><th scope="col">Name</th><th scope="col">Typ</th><th scope="col">Status</th><th scope="col">Region</th>
          <th scope="col">Betreuung</th><th scope="col">Vertrag</th><th scope="col">Nachweise</th></tr></thead>
        <tbody>
          @for (p of partner(); track p.id) {
            <tr class="klickbar" (click)="oeffnen(p)">
              <td class="nowrap">{{ p.id }}</td>
              <td><a class="zeile" [routerLink]="['/vertrieb/partner', p.id]" (click)="$event.stopPropagation()">{{ p.name }}</a>
                <div class="leise klein">{{ p.anschrift?.plz }} {{ p.anschrift?.ort }}</div></td>
              <td>{{ p.typName }}</td>
              <td><vs-partnerstatus [status]="p.status" [text]="p.statusText" /></td>
              <td>{{ p.regionName ? p.regionName.split(' (')[0] : '–' }}</td>
              <td>{{ p.betreuerName ?? '–' }}</td>
              <td>{{ p.vertragsstatusText }}
                @if (p.vertragsende) { <div class="leise klein" [class.mangel]="(p.vertragsendeInTagen ?? 999) <= 30 && (p.vertragsendeInTagen ?? -1) >= 0">bis {{ p.vertragsende | datum }}</div> }</td>
              <td>@if (p.nachweisMaengel.length) { <span class="mangel">{{ p.nachweisMaengel.length }} fehlt</span> } @else { <span class="gut">vollständig</span> }</td>
            </tr>
          } @empty {
            <tr><td colspan="8" class="leise">{{ laedt() ? 'Wird geladen …' : 'Keine Partner zu diesen Filtern.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [VS_STIL, PARTNER_STIL],
})
export class PartnerListeComponent implements OnInit {
  private api = inject(PartnerApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly kat = signal<Partnerkataloge | null>(null);
  readonly partner = signal<Partner[]>([]);
  readonly laedt = signal(true);
  readonly fehler = signal<string | null>(null);
  f: PartnerFilter = {};

  async ngOnInit() {
    this.f = { ...this.route.snapshot.queryParams } as PartnerFilter;
    try {
      this.kat.set(await this.api.kataloge());
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
    await this.laden();
  }

  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }

  async laden() {
    this.laedt.set(true);
    this.fehler.set(null);
    const filter = Object.fromEntries(Object.entries(this.f).filter(([, v]) => !!v)) as PartnerFilter;
    this.router.navigate([], { queryParams: filter, replaceUrl: true });
    try {
      this.partner.set(await this.api.liste(filter));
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

  oeffnen(p: Partner) { this.router.navigate(['/vertrieb/partner', p.id]); }
}

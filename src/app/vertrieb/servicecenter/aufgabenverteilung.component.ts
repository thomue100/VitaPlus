import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VorgaengeApi } from '../vorgaenge/vorgaenge-api.service';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Aufgabenverteilung, SERVICECENTER_STIL, ServicecenterApi, UnzugewiesenerVorgang } from './servicecenter-api.service';

/** Aufgabenverteilung der Teamleitung: Arbeitsvorrat je Teammitglied und Zuweisung nicht zugewiesener Vorgänge (mit Vorschlag). */
@Component({
  selector: 'vs-sc-verteilung',
  imports: [FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (a(); as a) {
      @if (!a.teams) { <p class="hinweis">Sie leiten derzeit kein Team. Teams ordnet die CRM-Administration zu.</p> }
      <section class="vs-box" aria-labelledby="av-ma">
        <h2 id="av-ma">Arbeitsvorrat im Team</h2>
        <table class="vs-tabelle" id="vorrat">
          <thead><tr><th scope="col">Name</th><th scope="col">Rolle</th><th scope="col">Status</th><th scope="col" class="zahl">Offene Vorgänge</th><th scope="col" class="zahl">davon überfällig</th><th scope="col" class="zahl">Offene Aufgaben</th></tr></thead>
          <tbody>
            @for (m of a.mitglieder; track m.id) {
              <tr><th scope="row"><a [routerLink]="['/vertrieb/vorgaenge']" [queryParams]="{ ansicht: 'OFFEN', bearbeiter: m.id }">{{ m.name }}</a></th><td>{{ m.rolleText }}</td>
                <td><span class="status-punkt" [class]="'status-punkt ' + m.anwesenheit" aria-hidden="true"></span>{{ m.anwesenheitText }}</td>
                <td class="zahl">{{ m.offen }}</td><td class="zahl" [class.rot]="m.ueberfaellig > 0">{{ m.ueberfaellig }}</td><td class="zahl">{{ m.offeneAufgaben }}</td></tr>
            } @empty { <tr><td colspan="6" class="leise">Keine Teammitglieder.</td></tr> }
          </tbody>
        </table>
      </section>
      <section class="vs-box" aria-labelledby="av-uz">
        <h2 id="av-uz">Nicht zugewiesene Vorgänge</h2>
        <p class="leise klein">Vorgänge der Abteilungen Ihrer Teams ({{ a.abteilungen.join(', ') || '–' }}) zuerst. Vorschlag: anwesend, passend berechtigt, geringster Arbeitsvorrat.</p>
        <table class="vs-tabelle" id="unzugewiesen">
          <thead><tr><th scope="col">Vorgang</th><th scope="col">Abteilung</th><th scope="col">Priorität</th><th scope="col">Frist</th><th scope="col">Zuweisen an</th></tr></thead>
          <tbody>
            @for (v of a.unzugewiesen; track v.id) {
              <tr [attr.data-id]="v.id"><th scope="row"><a class="zeile" [routerLink]="['/vertrieb/vorgaenge', v.id]">{{ v.nummer }}</a><br /><span class="klein">{{ v.titel }}</span>
                  @if (v.kundenName) { <span class="leise klein"> · {{ v.kundenName }}</span> }</th>
                <td>{{ v.abteilungText }}</td><td><span class="prio" [class]="'prio ' + v.prioritaet">{{ v.prioritaetText }}</span></td>
                <td [class.rot]="v.ueberfaellig">{{ v.frist ? (v.frist | datum) : '–' }}@if (v.ueberfaellig) { <span class="sr-only"> (überfällig)</span> }</td>
                <td>
                  <form class="inline" (submit)="$event.preventDefault(); zuweisen(v)" [attr.aria-label]="'Vorgang ' + v.nummer + ' zuweisen'">
                    <label class="sr-only" [for]="'av-' + v.id">Bearbeitung</label>
                    <select [id]="'av-' + v.id" [name]="'av-' + v.id" [(ngModel)]="auswahl[v.id]">
                      @for (m of a.mitglieder; track m.id) { @if (!v.leistungsbezug || m.leistungsbezug) { <option [value]="m.id">{{ m.name }}@if (m.id === v.vorschlagId) { (Vorschlag) }</option> } }</select>
                    <button type="submit" class="btn klein" [disabled]="arbeitet() || !auswahl[v.id]">Zuweisen</button>
                  </form>
                </td></tr>
            } @empty { <tr><td colspan="5" class="leise">Alle offenen Vorgänge sind zugewiesen.</td></tr> }
          </tbody>
        </table>
      </section>
    } @else if (!fehler()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, `
    .vs-box + .vs-box { margin-top: .75rem; }
    .inline { display: flex; gap: .35rem; align-items: center; }
    .inline select { padding: .25rem .4rem; font-size: .85rem; }
  `],
})
export class AufgabenverteilungComponent implements OnInit {
  private api = inject(ServicecenterApi);
  private vorgaenge = inject(VorgaengeApi);
  private ui = inject(UiService);

  readonly a = signal<Aufgabenverteilung | null>(null);
  readonly fehler = signal('');
  readonly arbeitet = signal(false);
  auswahl: Record<string, string> = {};

  ngOnInit() { this.laden(); }

  async laden() {
    try {
      const a = await this.api.aufgabenverteilung();
      this.auswahl = {};
      for (const v of a.unzugewiesen) this.auswahl[v.id] = v.vorschlagId ?? '';
      this.a.set(a);
      this.fehler.set('');
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  async zuweisen(v: UnzugewiesenerVorgang) {
    const id = this.auswahl[v.id];
    if (!id) return;
    this.arbeitet.set(true);
    try {
      await this.vorgaenge.aktion(v.id, 'zustaendigkeit', { bearbeiterId: id });
      const name = this.a()?.mitglieder.find(m => m.id === id)?.name ?? '';
      this.ui.erfolg(`${v.nummer} ist ${name} zugewiesen.`);
      await this.laden();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

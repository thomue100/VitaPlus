import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { antragPruefen, PersonErgebnis } from '../../core/backend/familienantrag';
import { Anhang, Familienmitglied } from '../../core/models';
import { fehlertext } from '../../core/services/auth.interceptor';
import { FormularApi, FormularDefinition } from '../../core/services/formular-api.service';
import { HatUngespeicherteAenderungen } from '../../core/services/guards';
import { VorgangApi } from '../../core/services/vorgang-api.service';
import { FormularRendererComponent } from '../../shared/formular-renderer.component';

const BEZIEHUNG: Record<string, string> = {
  EHEPARTNER: 'Ehepartner/in', LEBENSPARTNER: 'Lebenspartner/in', KIND: 'Kind', STIEFKIND: 'Stiefkind', ENKELKIND: 'Enkelkind',
  PFLEGEKIND: 'Pflegekind', ADOPTIONSPFLEGE: 'Kind in Adoptionspflege',
};

/**
 * Anmeldung von Angehörigen zur Familienversicherung: mehrstufiges Formular aus dem Katalog, dazu in der Zusammenfassung
 * eine Vorprüfung je Person mit Begründung. Endgültig prüft und entscheidet die Sachbearbeitung.
 */
@Component({
  selector: 'vp-familienversicherung-antrag',
  imports: [RouterLink, FormularRendererComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <p class="brotkrumen"><a routerLink="/familie">Familie</a> › Angehörige anmelden</p>
    @if (def(); as d) {
      <div class="seitenkopf"><div><h1>{{ d.titel }}</h1>
        <p class="leise">Zuständig: Team {{ d.zustaendig }}, Bearbeitungsdauer in der Regel bis zu {{ d.bearbeitungTage }} Arbeitstage. Die Pflegeversicherung folgt der Krankenversicherung automatisch.</p></div></div>
      <vp-formular [definition]="d" [pruefvorlage]="vorpruefung" [startdaten]="daten()" [startAnhaenge]="anhaenge()" [entwurfId]="id()" (fertig)="fertig($event)" />
    } @else if (fehler()) { <div class="hinweis fehler">{{ fehler() }}</div> }

    <ng-template #vorpruefung let-daten let-kontext="kontext">
      <section class="pruefblock vorpruefung">
        <h3>Vorprüfung</h3>
        <p class="klein leise">Nach Ihren Angaben und denselben Regeln wie beim Absenden – verbindlich entscheidet unsere Sachbearbeitung.</p>
        @for (pe of pruefung(daten, kontext); track pe.index) {
          @let p = daten.personen[pe.index];
          @let e = pe.ergebnis;
          @let nicht = e.einstufung === 'NICHT_MOEGLICH';
          @let pruefen = e.einstufung === 'PRUEFUNG';
          @let partner = p.beziehung === 'EHEPARTNER' || p.beziehung === 'LEBENSPARTNER';
          <article class="person" [class.nicht]="nicht" [class.pruefung]="pruefen">
            <div class="zeile"><strong>{{ p.vorname }} {{ p.nachname }}</strong><span class="leise klein">{{ beziehung[p.beziehung] || p.beziehung }}, {{ e.alterBeiBeginn }} Jahre zum Beginn</span>
              <span class="badge" [class.gruen]="!nicht && !pruefen" [class.rot]="nicht" [class.gelb]="pruefen">
                {{ nicht ? 'nicht möglich' : pruefen ? 'Prüfung durch Sachbearbeitung' : 'voraussichtlich möglich' }}</span></div>
            <ul class="gruende">
              @for (g of e.gruende; track $index) { <li>{{ g.text }}</li> }
              @if (!nicht && !pruefen) {
                <li>Einkommen {{ euro(e.gesamteinkommen) }} von höchstens {{ euro(e.grenze) }}{{ e.endeVoraussichtlich ? ', voraussichtlich bis ' + datum(e.endeVoraussichtlich) : '' }}.</li>
              }
            </ul>
            @if (nicht) {
              <p class="klein">{{ partner ? 'Eine eigene Versicherung ist möglich, z. B. als freiwilliges Mitglied.' : p.taetigkeit === 'STUDIUM' ? 'Studierende können sich in der studentischen Krankenversicherung versichern.' : 'Eine eigene Versicherung ist möglich.' }}
                <a routerLink="/mitglied-werden">Mitgliedschaft beantragen</a></p>
            }
          </article>
        } @empty { <p class="leise">Keine Personen erfasst.</p> }
      </section>
    </ng-template>`,
  styles: [`
    .vorpruefung .person { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .75rem 1rem; margin-top: .75rem; }
    .vorpruefung .person.nicht { border-left: 4px solid var(--vp-fehler, #b3261e); }
    .vorpruefung .person.pruefung { border-left: 4px solid var(--vp-warnung, #b8860b); }
    .vorpruefung .zeile { display: flex; flex-wrap: wrap; gap: .25rem .75rem; align-items: baseline; }
    .vorpruefung .gruende { margin: .5rem 0 0; padding-left: 1.2rem; }
    .badge.rot { background: #fde7e6; color: #8c1d18; }
    .badge.gelb { background: #fff4d6; color: #7a5a00; }
  `],
})
export class FamilienversicherungAntragComponent implements OnInit, HatUngespeicherteAenderungen {
  private formularApi = inject(FormularApi);
  private vorgangApi = inject(VorgangApi);
  private router = inject(Router);
  private title = inject(Title);
  /** Gespeicherter Entwurf, der fortgesetzt wird */
  readonly id = input<string>();
  readonly daten = signal<Record<string, any>>({});
  readonly anhaenge = signal<Anhang[]>([]);
  readonly def = signal<FormularDefinition | undefined>(undefined);
  readonly fehler = signal<string | null>(null);
  readonly beziehung = BEZIEHUNG;
  private renderer = viewChild(FormularRendererComponent);

  async ngOnInit() {
    try {
      if (this.id()) {
        const v = await this.vorgangApi.detail(this.id()!);
        if (v.status !== 'ENTWURF' || v.typ !== 'FAMILIENVERSICHERUNG') {
          this.router.navigate(['/vorgaenge', v.id], { replaceUrl: true });
          return;
        }
        this.daten.set(v.daten);
        this.anhaenge.set(v.anhaenge);
      }
      const d = await this.formularApi.definition('FAMILIENVERSICHERUNG');
      this.def.set(d);
      this.title.setTitle('Angehörige anmelden – VitaPlus');
    } catch (e) {
      this.fehler.set(fehlertext(e));
    }
  }

  euro(n: number | undefined): string {
    return (n ?? 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  }

  datum(iso: string): string {
    return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
  }

  private letzte?: { schluessel: string; personen: PersonErgebnis[] };

  /**
   * Vorprüfung je Person mit denselben Regeln wie beim Absenden und wie POST /api/familie/vorpruefung: Kontext (heutiges Datum,
   * Einkommen des Mitglieds, gespeicherte Angehörige) kommt vom Server mit der Formulardefinition.
   */
  pruefung(daten: Record<string, any>, kontext: Record<string, any>): PersonErgebnis[] {
    const schluessel = JSON.stringify([daten, kontext]);
    if (this.letzte?.schluessel !== schluessel) {
      const angehoerige = (kontext?.['angehoerige'] ?? []) as Familienmitglied[];
      const r = antragPruefen(daten ?? {}, {
        heute: kontext?.['heute'] ?? new Date().toLocaleDateString('sv-SE'), mitgliedEinkommenMonat: Number(kontext?.['mitgliedEinkommenMonat']) || 0,
        mitgliedFamilienversichert: kontext?.['mitgliedFamilienversichert'] === true, partnerVorhanden: kontext?.['partnerVorhanden'] === true,
      }, angehoerige);
      this.letzte = { schluessel, personen: r.personen };
    }
    return this.letzte.personen;
  }

  fertig(r: any) {
    if (r?.entwurf) this.router.navigate(['/antraege']);
  }

  ungespeichert() {
    return this.renderer()?.ungespeichert() ?? false;
  }
}

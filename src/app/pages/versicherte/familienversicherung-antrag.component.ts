import { ChangeDetectionStrategy, Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { fehlertext } from '../../core/services/auth.interceptor';
import { FormularApi, FormularDefinition } from '../../core/services/formular-api.service';
import { HatUngespeicherteAenderungen } from '../../core/services/guards';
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
      <vp-formular [definition]="d" [pruefvorlage]="vorpruefung" />
    } @else if (fehler()) { <div class="hinweis fehler">{{ fehler() }}</div> }

    <ng-template #vorpruefung let-daten>
      <section class="pruefblock vorpruefung">
        <h3>Vorprüfung</h3>
        <p class="klein leise">Nach Ihren Angaben – verbindlich entscheidet unsere Sachbearbeitung. Einkommen und Versicherung eines anderen Elternteils sowie bereits gespeicherte Angaben prüfen wir zusätzlich.</p>
        @for (p of daten.personen || []; track $index) {
          @let kind = ['KIND', 'STIEFKIND', 'ENKELKIND', 'PFLEGEKIND', 'ADOPTIONSPFLEGE'].includes(p.beziehung);
          @let partner = p.beziehung === 'EHEPARTNER' || p.beziehung === 'LEBENSPARTNER';
          @let ausbildung = ['SCHULE', 'AUSBILDUNG', 'STUDIUM', 'FREIWILLIGES_JAHR'].includes(p.taetigkeit);
          @let minijob = (p.einkommen?.minijob || 0) > 0;
          @let grenze = minijob ? p._grenzeMinijob : p._grenze;
          @let ausland = p.wohnsitzDeutschland === 'NEIN';
          @let eigeneVersicherung = (p.vorversicherung === 'GESETZLICH' || p.vorversicherung === 'PRIVAT') && !p.vorversicherungEnde;
          @let versicherungsfrei = p.versicherungsfreiOderBefreit === true;
          @let hauptberuflich = p.selbststaendig === true && ((p.wochenstunden || 0) > 20 || (p.beschaeftigte || 0) >= 1);
          @let minijobZuHoch = (p.einkommen?.minijob || 0) > p._grenzeMinijob;
          @let einkommenZuHoch = (p._einkommen || 0) > grenze;
          @let erwerbstaetig = kind && p._alter >= 18 && p.taetigkeit === 'ERWERBSTAETIG';
          @let ueber23 = kind && p._alter >= 23 && p.taetigkeit === 'NICHT_ERWERBSTAETIG' && !p.behinderung;
          @let ueber25 = kind && p._alter >= 25 && !p.behinderung && !(p.dienste?.length && p._alter < 26);
          @let ohneHaushalt = (p.beziehung === 'STIEFKIND' || (p.beziehung === 'ENKELKIND' && !p.elternteilFamilienversichert)) && !p.imHaushalt && !p.ueberwiegendUnterhalten;
          @let keinPflegekind = p.beziehung === 'PFLEGEKIND' && (p.pflegeBerufsmaessig || !p.pflegeLangfristig);
          @let ohneEinwilligung = p.beziehung === 'ADOPTIONSPFLEGE' && !p.adoptionEinwilligung;
          @let elternzeit = partner && p.mutterschutzOderElternzeit && p.vorversicherung !== 'GESETZLICH' && p.vorversicherung !== 'FAMILIENVERSICHERT';
          @let selbstUnterhalt = kind && p.behinderung && p._alter >= 25 && p.selbstUnterhalt === 'JA';
          @let nicht = ausland || eigeneVersicherung || versicherungsfrei || hauptberuflich || minijobZuHoch || einkommenZuHoch || erwerbstaetig || ueber23 || ueber25
            || ohneHaushalt || keinPflegekind || ohneEinwilligung || elternzeit || selbstUnterhalt;
          @let pruefung = !nicht && ((kind && p.behinderung && p._alter >= 25) || p.dienste?.length || p.beziehung === 'PFLEGEKIND' || p.beziehung === 'ADOPTIONSPFLEGE'
            || (p.einkommen?.abfindung || 0) > 0);
          <article class="person" [class.nicht]="nicht" [class.pruefung]="pruefung">
            <div class="zeile"><strong>{{ p.vorname }} {{ p.nachname }}</strong><span class="leise klein">{{ beziehung[p.beziehung] || p.beziehung }}, {{ p._alter }} Jahre zum Beginn</span>
              <span class="badge" [class.gruen]="!nicht && !pruefung" [class.rot]="nicht" [class.gelb]="pruefung">
                {{ nicht ? 'nicht möglich' : pruefung ? 'Prüfung durch Sachbearbeitung' : 'voraussichtlich möglich' }}</span></div>
            <ul class="gruende">
              @if (ausland) { <li>Familienversichert werden kann nur, wer in Deutschland wohnt oder sich gewöhnlich hier aufhält.</li> }
              @if (eigeneVersicherung) { <li>Die eigene Versicherung besteht weiter – ohne Ende ist keine Familienversicherung möglich.</li> }
              @if (versicherungsfrei) { <li>Versicherungsfreie oder von der Versicherungspflicht befreite Personen sind nicht familienversichert.</li> }
              @if (hauptberuflich) { <li>Die Selbstständigkeit gilt als hauptberuflich (mehr als 20 Wochenstunden oder mit Beschäftigten).</li> }
              @if (minijobZuHoch) { <li>Der Minijob liegt über {{ euro(p._grenzeMinijob) }} – die Beschäftigung ist dann versicherungspflichtig.</li> }
              @else if (einkommenZuHoch) { <li>Das Gesamteinkommen von {{ euro(p._einkommen) }} liegt über der Grenze von {{ euro(grenze) }}{{ minijob ? ' (Minijob)' : '' }}.</li> }
              @if (erwerbstaetig) { <li>Erwerbstätige Kinder sind nur bis 18 mitversichert.</li> }
              @if (ueber23) { <li>Kinder ohne Erwerbstätigkeit sind nur bis 23 mitversichert.</li> }
              @if (ueber25) { <li>Ab 25 ist eine Familienversicherung nur bei Behinderung oder – höchstens zwölf Monate – nach einem Dienst möglich.</li> }
              @if (ohneHaushalt) { <li>Stief- und Enkelkinder müssen in Ihrem Haushalt leben oder überwiegend von Ihnen unterhalten werden.</li> }
              @if (keinPflegekind) { <li>Ein Pflegekind muss auf Dauer und nicht berufsmäßig in Ihrem Haushalt leben.</li> }
              @if (ohneEinwilligung) { <li>Für ein Kind in Adoptionspflege ist die Einwilligung der leiblichen Eltern nötig.</li> }
              @if (elternzeit) { <li>In Mutterschutz oder Elternzeit nur, wenn vorher eine gesetzliche Versicherung bestand.</li> }
              @if (selbstUnterhalt) { <li>Über 25 nur, wenn sich das Kind wegen der Behinderung nicht selbst unterhalten kann.</li> }
              @if (pruefung) {
                @if (p.behinderung && p._alter >= 25) { <li>Familienversicherung ohne Altersgrenze wegen Behinderung – wir prüfen die Nachweise.</li> }
                @if (p.dienste?.length) { <li>Verlängerung durch Dienstzeiten – wir prüfen die Dienstzeitbescheinigung.</li> }
                @if (p.beziehung === 'PFLEGEKIND' || p.beziehung === 'ADOPTIONSPFLEGE') { <li>Wir prüfen den Nachweis des Pflege- bzw. Adoptionspflegeverhältnisses.</li> }
                @if ((p.einkommen?.abfindung || 0) > 0) { <li>Eine Abfindung kann vorübergehend als Einkommen zählen – wir prüfen den Zeitraum.</li> }
              }
              @if (!nicht && !pruefung) { <li>Einkommen {{ euro(p._einkommen || 0) }} von höchstens {{ euro(grenze) }}{{ kind && p._alter >= 18 ? (ausbildung ? ', in Ausbildung' : '') : '' }}.</li> }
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
  private title = inject(Title);
  readonly def = signal<FormularDefinition | undefined>(undefined);
  readonly fehler = signal<string | null>(null);
  readonly beziehung = BEZIEHUNG;
  private renderer = viewChild(FormularRendererComponent);

  async ngOnInit() {
    try {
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

  ungespeichert() {
    return this.renderer()?.ungespeichert() ?? false;
  }
}

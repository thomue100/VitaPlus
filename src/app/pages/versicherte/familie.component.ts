import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { fehlertext } from '../../core/services/auth.interceptor';
import { UiService } from '../../core/services/ui.service';
import { FamilieApi, FamilienEintrag } from '../../core/services/versicherten-api.service';
import { FeldfehlerComponent, StatusComponent } from '../../shared/bausteine';
import { DatumPipe } from '../../shared/pipes';
import { serverfehlerSetzen } from '../../shared/validatoren';
import { DatumEingabeComponent } from '../../shared/datum-eingabe.component';
import { ScrollbereichDirective } from '../../shared/scrollbereich.directive';

const BEZIEHUNG: Record<string, string> = { EHEPARTNER: 'Ehepartner/in', LEBENSPARTNER: 'Lebenspartner/in', KIND: 'Kind', STIEFKIND: 'Stiefkind', ENKELKIND: 'Enkelkind',
  PFLEGEKIND: 'Pflegekind', ADOPTIONSPFLEGE: 'Kind in Adoptionspflege' };

@Component({
  selector: 'vp-familie',
  imports: [ScrollbereichDirective, DatumEingabeComponent, ReactiveFormsModule, RouterLink, FeldfehlerComponent, StatusComponent, DatumPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="seitenkopf"><div><h1>Familienversicherung</h1><p class="leise">Ehe- und Lebenspartner sowie Kinder ohne eigenes Einkommen sind bei Ihnen beitragsfrei mitversichert.</p></div>
      <div class="aktionen">
        <a class="btn primaer" routerLink="/familie/anmelden">Angehörige anmelden</a>
        <a class="btn" routerLink="/antraege/neu/GEBURT">Geburt melden</a>
      </div></div>

    <section class="karte">
      <div class="tabelle-wrapper"><table class="tabelle">
        <thead><tr><th>Name</th><th>Beziehung</th><th>Geburtsdatum</th><th>Versichertennummer</th><th>Status</th><th>Familienversichert bis</th><th></th></tr></thead>
        <tbody>
          @for (f of familie(); track f.id) {
            <tr><td>{{ f.vorname }} {{ f.nachname }}</td><td>{{ beziehung[f.beziehung] }}</td><td>{{ f.geburtsdatum | datum }} ({{ f.alter }})</td>
              <td>{{ f.versichertennummer || '–' }}</td><td><vp-status [wert]="f.status" />
                @if ($any(f).ablehnungsgrund) { <div class="klein leise">{{ $any(f).ablehnungsgrund }}</div> }
                @if (f.status === 'BEENDET' && $any(f).endeGrund) { <div class="klein leise">{{ $any(f).endeGrund }}</div> }
                @if (f.status === 'AKTIV' && $any(f).nachweisAnfrage?.vorgangId) { <div class="klein"><a [routerLink]="['/vorgaenge', $any(f).nachweisAnfrage.vorgangId]">Nachweis angefordert bis {{ $any(f).nachweisAnfrage.frist | datum }}</a></div> }</td>
              <td>{{ f.status === 'BEENDET' ? (f.abgemeldetAm | datum) : f.endetAm ? (f.endetAm | datum) + '*' : '–' }}</td>
              <td>@if (f.status === 'AKTIV') { <button class="btn link klein" type="button" (click)="abmeldenStarten(f)">Abmelden</button> }</td></tr>
          } @empty { <tr><td colspan="7" class="leer">Es sind keine Angehörigen familienversichert.</td></tr> }
        </tbody></table></div>
      @if (mitEnde()) { <p class="klein leise">* voraussichtlich – mit 18, ohne Erwerbstätigkeit mit 23, in Schule, Ausbildung oder Studium mit deren Ende, spätestens mit 25 (verlängert um Dienstzeiten). Rechtzeitig vorher fragen wir nach Nachweisen.</p> }
      <p class="klein"><a routerLink="/antraege/neu/FAMILIE_FRAGEBOGEN">Änderungen zu Angehörigen melden (Einkommen, Ausbildung, eigene Versicherung)</a></p>
    </section>

    @if (abmelden(); as a) {
      <form class="karte formular hervor" [formGroup]="abmeldeForm" (ngSubmit)="abmeldenBestaetigen()" novalidate>
        <h2>Familienversicherung für {{ a.vorname }} beenden</h2>
        <div class="feldgruppe">
          <div class="feld"><label for="ab-zum" class="pflicht">Zum (Monatsende)</label><vp-datum id="ab-zum" formControlName="zum" /><vp-feldfehler [control]="abmeldeForm.controls.zum" /></div>
          <div class="feld"><label for="ab-grund" class="pflicht">Grund</label><select id="ab-grund" formControlName="grund"><option value="">Bitte wählen</option>
            <option value="EIGENE_VERSICHERUNG">Eigene Versicherung (z. B. Ausbildung, Job)</option><option value="SCHEIDUNG">Scheidung / Trennung</option>
            <option value="AUSZUG">Auszug / kein Unterhalt mehr</option><option value="TOD">Todesfall</option><option value="SONSTIGES">Sonstiges</option></select>
            <vp-feldfehler [control]="abmeldeForm.controls.grund" /></div>
        </div>
        <div class="aktionen"><button class="btn" type="button" (click)="abmelden.set(null)">Abbrechen</button><button class="btn gefahr primaer" type="submit">Abmelden</button></div>
      </form>
    }
`,
})
export class FamilieComponent implements OnInit {
  private api = inject(FamilieApi);
  private ui = inject(UiService);
  private fb = inject(FormBuilder);
  readonly familie = signal<FamilienEintrag[]>([]);
  readonly abmelden = signal<FamilienEintrag | null>(null);
  readonly beziehung = BEZIEHUNG;
  readonly mitEnde = computed(() => this.familie().some(f => f.endetAm));

  abmeldeForm = this.fb.nonNullable.group({ zum: ['', Validators.required], grund: ['', Validators.required] });

  ngOnInit() {
    this.laden();
  }

  async laden() {
    this.familie.set(await this.api.liste());
  }

  abmeldenStarten(f: FamilienEintrag) {
    const d = new Date();
    const monatsende = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    this.abmeldeForm.reset({ zum: monatsende.toLocaleDateString('sv-SE'), grund: '' });
    this.abmelden.set(f);
  }

  async abmeldenBestaetigen() {
    this.abmeldeForm.markAllAsTouched();
    if (this.abmeldeForm.invalid) return;
    const f = this.abmelden()!;
    if (!(await this.ui.bestaetigen('Familienversicherung beenden', `Die Familienversicherung für ${f.vorname} endet. Die Gesundheitskarte wird gesperrt. Fortfahren?`, { bestaetigen: 'Beenden', gefaehrlich: true }))) return;
    try {
      const v = this.abmeldeForm.getRawValue();
      await this.api.abmelden(f.id, v.zum, v.grund);
      this.ui.erfolg('Die Abmeldung wurde gespeichert.');
      this.abmelden.set(null);
      this.laden();
    } catch (e) {
      if (!serverfehlerSetzen(this.abmeldeForm, e)) this.ui.fehler(fehlertext(e));
    }
  }
}

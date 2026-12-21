import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { fehlertext } from '../../core/services/auth.interceptor';
import { Api } from '../../core/services/api.service';
import { FormularApi, FormularDefinition } from '../../core/services/formular-api.service';
import { HatUngespeicherteAenderungen } from '../../core/services/guards';
import { FormularRendererComponent } from '../../shared/formular-renderer.component';
import { SymbolComponent } from '../../shared/symbol.component';

@Component({
  selector: 'vp-oeffentliches-formular',
  imports: [FormularRendererComponent, RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (def(); as d) {
      @if (d.code === 'MITGLIEDSANTRAG') {
        <section class="seitenbuehne">
          <div><h1>{{ d.titel }}</h1>
            <p>In wenigen Minuten online Mitglied werden – den Wechsel und die Meldung an Ihren Arbeitgeber übernehmen wir. Sie sind schon bei uns versichert? <a routerLink="/anmelden">Zur Anmeldung</a></p>
            <ul class="vorteile-kurz">
              <li><vp-symbol name="circle-check" [groesse]="18" /> Zusatzbeitrag 2,49 %</li>
              <li><vp-symbol name="circle-check" [groesse]="18" /> Familie beitragsfrei mitversichert</li>
              <li><vp-symbol name="circle-check" [groesse]="18" /> Bonusprogramm bis 250 € im Jahr</li>
            </ul>
          </div>
        </section>
      } @else {
        <div class="seitenkopf"><div><h1>{{ d.titel }}</h1></div></div>
      }
      @if (einladungHinweis(); as h) { <div class="hinweis info mit-symbol" role="status"><vp-symbol name="info" [groesse]="18" /><p>{{ h }}</p></div> }
      @if (bereit()) { <vp-formular [definition]="d" [oeffentlich]="true" [startdaten]="vorbelegung()" [zusatz]="zusatz()" /> }
    } @else if (fehler()) { <div class="hinweis fehler">{{ fehler() }}</div> }`,
})
export class OeffentlichesFormularComponent implements OnInit, HatUngespeicherteAenderungen {
  private formularApi = inject(FormularApi);
  private title = inject(Title);
  private api = inject(Api);
  readonly code = input.required<string>();
  /** Token aus der persönlichen Einladung (Link in der E-Mail nach einem Beratungsgespräch) */
  readonly einladung = input<string>();
  readonly vorbelegung = signal<Record<string, any>>({});
  readonly zusatz = signal<Record<string, unknown>>({});
  readonly einladungHinweis = signal<string | null>(null);
  readonly bereit = signal(false);
  readonly def = signal<FormularDefinition | undefined>(undefined);
  readonly fehler = signal<string | null>(null);
  private renderer = viewChild(FormularRendererComponent);

  async ngOnInit() {
    try {
      const d = await this.formularApi.definition(this.code(), true);
      this.def.set(d);
      this.title.setTitle(`${d.titel} – VitaPlus`);
      const token = this.einladung();
      if (token && d.code === 'MITGLIEDSANTRAG') {
        try {
          this.vorbelegung.set(await this.api.get<Record<string, any>>(`/api/oeffentlich/einladung/${encodeURIComponent(token)}`));
          this.zusatz.set({ einladung: token });
          this.einladungHinweis.set('Wir haben Ihre Angaben aus dem Gespräch mit uns schon eingetragen. Bitte prüfen und ergänzen Sie sie.');
        } catch (e) {
          this.einladungHinweis.set(fehlertext(e));
        }
      }
      this.bereit.set(true);
    } catch (e) {
      this.fehler.set(fehlertext(e));
    }
  }

  ungespeichert() {
    return this.renderer()?.ungespeichert() ?? false;
  }
}

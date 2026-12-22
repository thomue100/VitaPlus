import { ChangeDetectionStrategy, Component, inject, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { fehlerAus } from '../vertrieb-bausteine';
import { WissenApi, Wissensluecke } from './wissen-api.service';

/** Redaktion: aus dem Wissensassistenten gemeldete Wissenslücken bearbeiten (Vermerk, optional der Artikel, der sie schließt). */
@Component({
  selector: 'vs-wissensluecken',
  imports: [FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <p class="leise klein">Mitarbeitende melden hier aus dem Wissensassistenten, welches Wissen gefehlt hat – nur das Thema, ohne Personendaten.</p>
    <ul class="luecken">
      @for (l of luecken(); track l.id) {
        <li class="vs-box" [attr.data-luecke]="l.id" [class.erledigt]="!l.offen">
          <div class="kopf"><strong>{{ l.id }}</strong> <span class="leise klein">{{ l.am | datum: true }} · {{ l.von }}</span>
            @if (!l.offen) { <span class="m">Erledigt</span> }</div>
          <p>{{ l.text }}</p>
          @if (l.erledigt; as e) {
            <p class="leise klein">Erledigt am {{ e.am | datum: true }} von {{ e.von }}: {{ e.vermerk }}@if (e.artikel) { · <a [routerLink]="['/vertrieb/wissen', e.artikel]">{{ e.artikel }}</a> }</p>
          } @else if (offen() === l.id) {
            <form (submit)="$event.preventDefault(); erledigen(l)" [attr.aria-label]="'Lücke ' + l.id + ' erledigen'">
              <div class="feld"><label [for]="'wl-vermerk-' + l.id">Vermerk</label>
                <input [id]="'wl-vermerk-' + l.id" name="vermerk" maxlength="500" [(ngModel)]="vermerk" /></div>
              <div class="feld"><label [for]="'wl-artikel-' + l.id">Artikel, der die Lücke schließt (optional)</label>
                <input [id]="'wl-artikel-' + l.id" name="artikel" maxlength="20" placeholder="WA-…" [(ngModel)]="artikel" /></div>
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Erledigt</button>
              <button type="button" class="btn klein" (click)="offen.set(null)">Abbrechen</button>
            </form>
          } @else {
            <button type="button" class="btn klein" (click)="oeffnen(l)">Erledigen …</button>
          }
        </li>
      } @empty { <li class="leise">Keine gemeldeten Lücken.</li> }
    </ul>
  `,
  styles: [`
    .luecken { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
    .luecken li.erledigt { opacity: .8; }
    .kopf { display: flex; gap: .5rem; align-items: baseline; flex-wrap: wrap; }
    .m { font-size: .75rem; font-weight: 600; padding: .05rem .45rem; border-radius: 999px; border: 1px solid var(--vp-rand); }
    form { display: flex; flex-wrap: wrap; gap: .5rem; align-items: flex-end; }
    .feld { display: grid; gap: .15rem; }
  `],
})
export class WissenslueckenComponent implements OnInit {
  private api = inject(WissenApi);
  private ui = inject(UiService);
  readonly geaendert = output<void>();
  readonly luecken = signal<Wissensluecke[]>([]);
  readonly fehler = signal<string | null>(null);
  readonly offen = signal<string | null>(null);
  readonly arbeitet = signal(false);
  vermerk = '';
  artikel = '';

  ngOnInit() {
    this.api.luecken().then(r => this.luecken.set(r.luecken)).catch(e => this.fehler.set(fehlerAus(e).text));
  }

  oeffnen(l: Wissensluecke) {
    this.vermerk = '';
    this.artikel = '';
    this.offen.set(l.id);
  }

  async erledigen(l: Wissensluecke) {
    this.arbeitet.set(true);
    try {
      const r = await this.api.lueckeErledigen(l.id, this.vermerk.trim(), this.artikel.trim());
      this.luecken.set(r.luecken);
      this.offen.set(null);
      this.ui.erfolg(`Die Lücke ${l.id} ist erledigt.`);
      this.geaendert.emit();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}

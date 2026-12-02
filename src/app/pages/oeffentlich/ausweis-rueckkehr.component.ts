import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { fehlertext } from '../../core/services/auth.interceptor';
import { SitzungService } from '../../core/services/sitzung.service';

/** Rücksprung vom Identitätsdienst: einmaligen Code einlösen und anmelden. */
@Component({
  selector: 'vp-ausweis-rueckkehr',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <section class="karte" style="max-width:560px">
      @if (fehler()) {
        <h1>Anmeldung nicht möglich</h1>
        <div class="hinweis fehler" role="alert">{{ fehler() }}</div>
        <div class="aktionen"><a class="btn primaer" routerLink="/anmelden">Zur Anmeldung</a></div>
      } @else {
        <h1>Sie werden angemeldet …</h1>
        <p class="leise" aria-live="polite">Ihre Identität wurde bestätigt.</p>
      }
    </section>`,
})
export class AusweisRueckkehrComponent implements OnInit {
  private sitzung = inject(SitzungService);
  private router = inject(Router);
  readonly code = input<string>('');
  readonly verfahren = input<string>('EID');
  readonly fehler = signal<string | null>(null);

  async ngOnInit() {
    try {
      await this.sitzung.anmeldenMitAusweis(this.code(), this.verfahren() === 'GESUNDHEITSID' ? 'GESUNDHEITSID' : 'EID');
      this.router.navigateByUrl(this.sitzung.startseite(), { replaceUrl: true });
    } catch (e) {
      this.fehler.set(fehlertext(e));
    }
  }
}

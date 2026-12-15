import { ChangeDetectionStrategy, Component } from '@angular/core';
import { VS_STIL } from '../vertrieb-bausteine';

/** Vermittlungen und ihre Vergütungsfähigkeit (wird im nächsten Schritt ausgebaut). */
@Component({
  selector: 'vs-vermittlungen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="vs-seitenkopf"><h1>Vergütung</h1></div><p class="leise">Vermittlungen, Abrechnungen und Regelwerk folgen.</p>`,
  styles: [VS_STIL],
})
export class VermittlungenComponent {}

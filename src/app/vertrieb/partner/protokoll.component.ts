import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Protokoll (Partnermanagement, wird ausgebaut) */
@Component({
  selector: 'vs-protokoll',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h1>Protokoll</h1><p class="leise">Das Partnermanagement wird gerade eingerichtet.</p>`,
})
export class ProtokollComponent {}

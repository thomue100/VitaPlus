import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Partner (Partnermanagement, wird ausgebaut) */
@Component({
  selector: 'vs-partner-liste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h1>Partner</h1><p class="leise">Das Partnermanagement wird gerade eingerichtet.</p>`,
})
export class PartnerListeComponent {}

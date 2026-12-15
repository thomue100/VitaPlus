import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Wurzel: Welche Shell erscheint, entscheiden die Routen (app.routes.ts) – die Online-Geschäftsstelle läuft in vp-shell,
 * der interne Bereich VitaSale (/vertrieb) in seiner eigenen Shell.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {}

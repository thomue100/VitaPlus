import { HttpContext, HttpContextToken } from '@angular/common/http';

/**
 * Kennzeichnet Anfragen, die die Oberfläche selbsttätig stellt (regelmäßiger Abgleich, Monitoring). Sie zählen nicht als
 * Aktivität der angemeldeten Person – sonst würde die automatische Abmeldung nach 15 Minuten Inaktivität nie greifen.
 */
export const HINTERGRUND = new HttpContextToken<boolean>(() => false);

export function hintergrund(): HttpContext {
  return new HttpContext().set(HINTERGRUND, true);
}

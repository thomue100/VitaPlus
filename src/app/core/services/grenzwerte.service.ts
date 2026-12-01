import { Injectable, inject, signal } from '@angular/core';
import { GRENZWERTE, Jahreswerte } from '../grenzwerte';
import { heute } from '../util/datum';
import { Api } from './api.service';

/** Grenzwerte vom Backend (dort maßgeblich); bis zur Antwort gilt die eigene Tabelle. */
@Injectable({ providedIn: 'root' })
export class GrenzwerteService {
  private api = inject(Api);
  readonly jahre = signal<Jahreswerte[]>(GRENZWERTE);
  private geladen = false;

  laden() {
    if (this.geladen) return;
    this.geladen = true;
    this.api.get<{ jahre: Jahreswerte[] }>('/api/grenzwerte').then(r => r?.jahre?.length && this.jahre.set(r.jahre)).catch(() => (this.geladen = false));
  }

  /** Werte für das Jahr des Stichtags (vor/nach der Tabelle: erstes/letztes Jahr) */
  fuer(stichtag: Date | string = heute()): Jahreswerte {
    this.laden();
    const j = typeof stichtag === 'string' ? Number(stichtag.slice(0, 4)) : stichtag.getFullYear();
    const liste = this.jahre();
    let gefunden = liste[0];
    for (const w of liste) if (w.jahr <= j) gefunden = w;
    return gefunden;
  }
}

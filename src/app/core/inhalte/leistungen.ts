import { Tarif } from '../models';

export interface Leistung {
  code: string;
  titel: string;
  bereich: 'VORSORGE' | 'BEHANDLUNG' | 'ZAHN' | 'FAMILIE' | 'PFLEGE' | 'GELD' | 'DIGITAL' | 'SATZUNG';
  kurz: string;
  text: string;
  anspruch?: Partial<Record<Tarif, string>>;
  formular?: string;
  route?: string;
  suchbegriffe: string[];
  lebenslagen: string[];
}

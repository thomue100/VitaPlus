/** Gemeinsame Darstellung des Vorgangsmanagements (Priorität, Eskalation, Formulare). */
export const VORGANG_STIL = `
  .prio { font-size: .78rem; font-weight: 600; padding: .05rem .4rem; border-radius: var(--vp-radius-klein); border: 1px solid var(--vp-rand); }
  .prio.NIEDRIG { color: var(--vp-text-leise); }
  .prio.HOCH { background: var(--vp-warnung-hell); color: #5c3c00; }
  .prio.DRINGEND { background: var(--vp-fehler-hell, #fde8e8); color: #7a1d1d; border-color: #e3b4b4; }
  .marke { display: inline-block; margin-left: .3rem; font-size: .7rem; font-weight: 700; padding: 0 .35rem; border-radius: 999px; }
  .marke.esk { background: var(--vp-fehler, #b42318); color: #fff; }
  .marke.hinweis-m { background: var(--vp-warnung-hell); color: #5c3c00; }
  .rot { color: var(--vp-fehler); font-weight: 600; }
  .warn-t { color: #7a5200; font-weight: 600; }
  .gut { color: var(--vp-erfolg); font-weight: 600; }
  .formular-dicht .feld { margin-bottom: .45rem; }
  .formular-dicht input, .formular-dicht select, .formular-dicht textarea { padding: .3rem .45rem; font-size: .875rem; }
  .drei { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; align-items: start; }
  .zwei { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; align-items: start; }
  @media (max-width: 760px) { .drei, .zwei { grid-template-columns: 1fr; } }
  .knoepfe { display: flex; gap: .5rem; flex-wrap: wrap; align-items: center; }
  .werte { display: grid; grid-template-columns: max-content 1fr; gap: .2rem .75rem; margin: 0 0 .5rem; font-size: .875rem; }
  .werte dt { color: var(--vp-text-leise); }
  .werte dd { margin: 0; }
  h3 { font-size: .9rem; margin: .75rem 0 .25rem; }
`;

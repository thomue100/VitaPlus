/** Gemeinsame Darstellung des Wissensmanagements (Artart, Zustandsmarken). */
export const WISSEN_STIL = `
  .art { font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; color: var(--vp-primaer-dunkel); background: var(--vp-primaer-hell);
    padding: .05rem .4rem; border-radius: var(--vp-radius-klein); }
  .marken { display: flex; flex-wrap: wrap; gap: .35rem .6rem; align-items: center; }
  .m { font-size: .75rem; font-weight: 600; padding: .05rem .45rem; border-radius: 999px; border: 1px solid var(--vp-rand); }
  .m.warn, .m.z-ABGELAUFEN { background: var(--vp-warnung-hell); color: #5c3c00; border-color: transparent; }
  .m.z-ZURUECKGEZOGEN { background: var(--vp-fehler-hell, #fde8e8); color: #7a1d1d; border-color: transparent; }
  .m.z-GEPLANT, .m.region { background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); border-color: transparent; }
  .m.entwurf, .m.z-NICHT_FREIGEGEBEN { border-style: dashed; }
`;

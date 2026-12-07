import { afterNextRender, Directive, ElementRef, inject, OnDestroy } from '@angular/core';

/**
 * Waagerecht scrollbare Tabellenbereiche ({@code .tabelle-wrapper}) per Tastatur erreichbar machen (WCAG 2.1.1): Nur wenn der
 * Inhalt tatsächlich überläuft, wird der Bereich fokussierbar und bekommt einen Namen – sonst entsteht kein überflüssiger Tab-Stopp.
 */
@Directive({ selector: '.tabelle-wrapper' })
export class ScrollbereichDirective implements OnDestroy {
  private el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private beobachter?: ResizeObserver;

  constructor() {
    afterNextRender(() => {
      this.pruefen();
      this.beobachter = new ResizeObserver(() => this.pruefen());
      this.beobachter.observe(this.el);
      if (this.el.firstElementChild) this.beobachter.observe(this.el.firstElementChild);
    });
  }

  private pruefen() {
    const scrollbar = this.el.scrollWidth > this.el.clientWidth + 1;
    if (scrollbar) {
      this.el.tabIndex = 0;
      this.el.setAttribute('role', 'region');
      if (!this.el.hasAttribute('aria-label')) {
        const titel = this.el.querySelector('caption')?.textContent?.trim();
        this.el.setAttribute('aria-label', titel ? `Tabelle ${titel} (waagerecht scrollbar)` : 'Tabelle (waagerecht scrollbar)');
      }
    } else if (this.el.tabIndex === 0) {
      this.el.removeAttribute('tabindex');
      this.el.removeAttribute('role');
    }
  }

  ngOnDestroy() {
    this.beobachter?.disconnect();
  }
}

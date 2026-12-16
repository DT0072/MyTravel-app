import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, inject } from '@angular/core';
import { LiquidGlassLensDirective } from '../liquid-glass';
import { SpringController, createSpring } from '../utils/spring-physics';

/**
 * Attaches a WebGL2 Liquid Glass traveling lens (ported from `bilalgursen/liquid-glass`, MIT)
 * with a CSS resting pill / reduced-motion fallback to any segmented switcher container.
 */
@Directive({
  selector: '[appGlassSegments]',
  standalone: true,
  hostDirectives: [LiquidGlassLensDirective],
})
export class GlassSegmentsDirective implements AfterViewInit, OnDestroy {
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly ngZone = inject(NgZone);

  private lensEl: HTMLSpanElement | null = null;
  private xSpring: SpringController | null = null;
  private wSpring: SpringController | null = null;
  private mutationObserver: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private currentX = 0;
  private currentY = 0;
  private currentW = 0;
  private hasPositioned = false;
  private lastActiveEl: HTMLElement | null = null;

  ngAfterViewInit(): void {
    const host = this.hostRef.nativeElement;
    if (typeof document === 'undefined' || !host) return;

    this.ngZone.runOutsideAngular(() => {
      host.classList.add('mt-glass-segments');
      const lens = document.createElement('span');
      lens.className = 'mt-segment-glass-lens';
      lens.setAttribute('aria-hidden', 'true');
      host.insertBefore(lens, host.firstChild);
      this.lensEl = lens;

      this.xSpring = createSpring(0, 420, 32, (val) => {
        this.currentX = val;
        this.renderLens();
      });

      this.wSpring = createSpring(0, 420, 32, (val) => {
        this.currentW = val;
        this.renderLens();
      });

      if (typeof MutationObserver !== 'undefined') {
        this.mutationObserver = new MutationObserver(() => {
          const active = this.findActiveElement();
          if (active !== this.lastActiveEl) {
            this.lastActiveEl = active;
            this.syncToActive(false);
          }
        });
        this.mutationObserver.observe(host, {
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'aria-selected', 'aria-pressed', 'aria-checked'],
          childList: true,
        });
      }

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.syncToActive(true));
        this.resizeObserver.observe(host);
      }

      requestAnimationFrame(() => {
        this.lastActiveEl = this.findActiveElement();
        this.syncToActive(true);
      });
    });
  }

  ngOnDestroy(): void {
    this.mutationObserver?.disconnect();
    this.resizeObserver?.disconnect();
    this.xSpring?.stop();
    this.wSpring?.stop();
    this.lensEl?.remove();
    this.lensEl = null;
  }

  private isReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return true;
    return (
      document.documentElement.classList.contains('mt-reduce-motion')
      || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    );
  }

  private getSegmentItems(): HTMLElement[] {
    const host = this.hostRef.nativeElement;
    if (!host) return [];
    return (Array.from(host.children) as HTMLElement[]).filter(
      (child) =>
        child !== this.lensEl &&
        !(child instanceof HTMLCanvasElement) &&
        child.offsetWidth > 0 &&
        child.offsetHeight > 0,
    );
  }

  private findActiveElement(): HTMLElement | null {
    for (const child of this.getSegmentItems()) {
      if (
        child.classList.contains('active')
        || child.classList.contains('selected')
        || child.getAttribute('aria-selected') === 'true'
        || child.getAttribute('aria-pressed') === 'true'
        || child.getAttribute('aria-checked') === 'true'
      ) {
        return child;
      }
    }
    return null;
  }

  private springToElement(el: HTMLElement, immediate: boolean): void {
    const lens = this.lensEl;
    if (!lens) return;
    const x = el.offsetLeft;
    const y = el.offsetTop;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const rawR = parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 0;
    const radius = rawR > 0 ? window.getComputedStyle(el).borderRadius : '980px';

    this.currentY = y;
    lens.style.borderRadius = radius;
    lens.style.height = `${h}px`;
    lens.style.opacity = '1';

    const snap = immediate || !this.hasPositioned || this.isReducedMotion();
    this.hasPositioned = true;
    this.xSpring?.set(x, snap);
    this.wSpring?.set(w, snap);
    if (snap) {
      this.currentX = x;
      this.currentW = w;
      this.renderLens();
    }
  }

  private syncToActive(immediate: boolean): void {
    const active = this.findActiveElement();
    const lens = this.lensEl;
    if (!lens) return;
    if (!active) {
      lens.style.opacity = '0';
      return;
    }
    this.springToElement(active, immediate);
  }

  private renderLens(): void {
    const lens = this.lensEl;
    if (!lens || this.currentW <= 0) return;
    lens.style.width = `${Math.max(0, this.currentW).toFixed(2)}px`;
    lens.style.transform = `translate3d(${this.currentX.toFixed(2)}px, ${this.currentY.toFixed(2)}px, 0)`;
  }
}

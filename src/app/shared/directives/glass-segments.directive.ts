import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, inject } from '@angular/core';
import { SpringController, createSpring } from '../utils/spring-physics';

/**
 * Attaches a Glisse spring-sliding optical Liquid Glass lens to any segmented
 * switcher container (`role="tablist"`, `role="group"`, `role="radiogroup"`,
 * or language pill) without changing the existing button shapes or colors.
 */
@Directive({
  selector: '[appGlassSegments]',
  standalone: true,
})
export class GlassSegmentsDirective implements AfterViewInit, OnDestroy {
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly ngZone = inject(NgZone);

  private lensEl: HTMLSpanElement | null = null;
  private xSpring: SpringController | null = null;
  private wSpring: SpringController | null = null;
  private mutationObserver: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private liftTimer: ReturnType<typeof setTimeout> | null = null;

  private currentX = 0;
  private currentY = 0;
  private currentW = 0;
  private currentH = 0;
  private lastVelocityX = 0;
  private isLifted = false;
  private hasPositioned = false;

  private readonly onPointerDownBound = () => this.triggerLift(240);
  private readonly onClickBound = () => {
    this.triggerLift(240);
    requestAnimationFrame(() => this.syncToActive(false));
  };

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

      this.xSpring = createSpring(0, 420, 32, (val, vel) => {
        this.currentX = val;
        this.lastVelocityX = vel;
        this.renderLens();
      });

      this.wSpring = createSpring(0, 420, 32, (val) => {
        this.currentW = val;
        this.renderLens();
      });

      host.addEventListener('pointerdown', this.onPointerDownBound, { passive: true });
      host.addEventListener('click', this.onClickBound, { passive: true });

      if (typeof MutationObserver !== 'undefined') {
        this.mutationObserver = new MutationObserver(() => {
          this.syncToActive(false);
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

      requestAnimationFrame(() => this.syncToActive(true));
    });
  }

  ngOnDestroy(): void {
    const host = this.hostRef.nativeElement;
    host?.removeEventListener('pointerdown', this.onPointerDownBound);
    host?.removeEventListener('click', this.onClickBound);
    this.mutationObserver?.disconnect();
    this.resizeObserver?.disconnect();
    this.xSpring?.stop();
    this.wSpring?.stop();
    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
      this.liftTimer = null;
    }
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

  private findActiveElement(): HTMLElement | null {
    const host = this.hostRef.nativeElement;
    if (!host) return null;
    const children = Array.from(host.children) as HTMLElement[];
    for (const child of children) {
      if (child === this.lensEl) continue;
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

  private triggerLift(durationMs: number): void {
    if (this.isReducedMotion() || !this.lensEl) return;
    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
    }
    this.isLifted = true;
    this.lensEl.classList.add('lifted');
    this.renderLens();
    this.liftTimer = setTimeout(() => {
      this.isLifted = false;
      this.lensEl?.classList.remove('lifted');
      this.renderLens();
      this.liftTimer = null;
    }, durationMs);
  }

  private syncToActive(immediate: boolean): void {
    const active = this.findActiveElement();
    const lens = this.lensEl;
    if (!lens) return;
    if (!active || active.offsetWidth <= 0 || active.offsetHeight <= 0) {
      lens.style.opacity = '0';
      return;
    }

    const x = active.offsetLeft;
    const y = active.offsetTop;
    const w = active.offsetWidth;
    const h = active.offsetHeight;
    const radius = window.getComputedStyle(active).borderRadius || '980px';

    this.currentY = y;
    this.currentH = h;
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

  private renderLens(): void {
    const lens = this.lensEl;
    if (!lens || this.currentW <= 0) return;
    const liftScaleX = this.isLifted ? 1.07 : 1;
    const liftScaleY = this.isLifted ? 1.15 : 1;
    const stretch = 1 + Math.min(Math.abs(this.lastVelocityX) * 0.0005, 0.14);
    const squash = 1 / Math.sqrt(stretch);
    lens.style.width = `${Math.max(0, this.currentW).toFixed(2)}px`;
    lens.style.transform = `translate3d(${this.currentX.toFixed(2)}px, ${this.currentY.toFixed(2)}px, 0) scale(${(liftScaleX * stretch).toFixed(4)}, ${(liftScaleY * squash).toFixed(4)})`;
  }
}

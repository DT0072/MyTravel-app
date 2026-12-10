import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, inject } from '@angular/core';
import { triggerGlassHaptic } from '../utils/haptics';
import { SpringController, createSpring } from '../utils/spring-physics';

/**
 * Attaches a Glisse spring-sliding pure Liquid Glass lens to any segmented
 * switcher container (`role="tablist"`, `role="group"`, `role="radiogroup"`,
 * or language pill) with full tap + press-and-drag smoothness identical to
 * the bottom navigation tab bar.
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

  private dragPointerId: number | null = null;
  private downClientX = 0;
  private dragMoved = false;
  private lastDragItem: HTMLElement | null = null;

  private readonly onPointerDownBound = (event: PointerEvent) => this.handlePointerDown(event);
  private readonly onPointerMoveBound = (event: PointerEvent) => this.handlePointerMove(event);
  private readonly onPointerUpBound = (event: PointerEvent) => this.handlePointerUp(event);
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
      host.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
      host.addEventListener('pointerup', this.onPointerUpBound, { passive: true });
      host.addEventListener('pointercancel', this.onPointerUpBound, { passive: true });
      host.addEventListener('click', this.onClickBound, { passive: true });
      if (typeof window !== 'undefined') {
        window.addEventListener('pointerup', this.onPointerUpBound, { passive: true });
        window.addEventListener('pointercancel', this.onPointerUpBound, { passive: true });
      }

      if (typeof MutationObserver !== 'undefined') {
        this.mutationObserver = new MutationObserver(() => {
          if (this.dragPointerId === null) {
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

      requestAnimationFrame(() => this.syncToActive(true));
    });
  }

  ngOnDestroy(): void {
    const host = this.hostRef.nativeElement;
    host?.removeEventListener('pointerdown', this.onPointerDownBound);
    host?.removeEventListener('pointermove', this.onPointerMoveBound);
    host?.removeEventListener('pointerup', this.onPointerUpBound);
    host?.removeEventListener('pointercancel', this.onPointerUpBound);
    host?.removeEventListener('click', this.onClickBound);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerup', this.onPointerUpBound);
      window.removeEventListener('pointercancel', this.onPointerUpBound);
    }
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

  private getSegmentItems(): HTMLElement[] {
    const host = this.hostRef.nativeElement;
    if (!host) return [];
    return (Array.from(host.children) as HTMLElement[]).filter(
      (child) => child !== this.lensEl && child.offsetWidth > 0 && child.offsetHeight > 0,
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

  private findItemAtClientX(clientX: number): HTMLElement | null {
    const items = this.getSegmentItems();
    if (items.length === 0) return null;
    let closest = items[0];
    let bestDist = Infinity;
    for (const item of items) {
      const rect = item.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const dist = Math.abs(clientX - center);
      if (dist < bestDist) {
        bestDist = dist;
        closest = item;
      }
    }
    return closest;
  }

  private setLifted(lifted: boolean): void {
    if (this.isLifted === lifted || !this.lensEl) return;
    this.isLifted = lifted;
    this.lensEl.classList.toggle('lifted', lifted);
    this.hostRef.nativeElement.classList.toggle('mt-segment-lifted', lifted);
    this.renderLens();
  }

  private triggerLift(durationMs: number): void {
    if (this.isReducedMotion() || !this.lensEl) return;
    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
    }
    if (!this.isLifted) {
      triggerGlassHaptic('selection');
    }
    this.setLifted(true);
    this.liftTimer = setTimeout(() => {
      if (this.dragPointerId === null) {
        this.setLifted(false);
      }
      this.liftTimer = null;
    }, durationMs);
  }

  private handlePointerDown(event: PointerEvent): void {
    if (this.isReducedMotion()) return;
    const host = this.hostRef.nativeElement;
    // Allow normal horizontal scrolling on overflow-x scrollable chip bars
    const isScrollable = host.scrollWidth > host.clientWidth + 8;
    if (isScrollable) {
      this.triggerLift(240);
      return;
    }

    this.dragPointerId = event.pointerId;
    this.downClientX = event.clientX;
    this.dragMoved = false;
    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
      this.liftTimer = null;
    }
    this.setLifted(true);
    triggerGlassHaptic('light');

    const item = this.findItemAtClientX(event.clientX);
    this.lastDragItem = item;
    if (item) {
      this.springToElement(item, false);
    }
  }

  private handlePointerMove(event: PointerEvent): void {
    if (this.dragPointerId === null || event.pointerId !== this.dragPointerId) return;
    if (!this.dragMoved && Math.abs(event.clientX - this.downClientX) < 5) {
      return;
    }
    this.dragMoved = true;

    const host = this.hostRef.nativeElement;
    const rect = host.getBoundingClientRect();
    const hovered = this.findItemAtClientX(event.clientX);
    const targetW = hovered ? hovered.offsetWidth : this.currentW;
    const rawX = event.clientX - rect.left - targetW / 2;
    const maxX = Math.max(0, host.clientWidth - targetW);
    const clampedX = Math.max(0, Math.min(maxX, rawX));

    if (hovered && hovered !== this.lastDragItem) {
      this.lastDragItem = hovered;
      triggerGlassHaptic('selection');
    }

    this.xSpring?.set(clampedX);
    if (hovered) {
      this.wSpring?.set(hovered.offsetWidth);
    }
  }

  private handlePointerUp(event: PointerEvent): void {
    if (this.dragPointerId === null || event.pointerId !== this.dragPointerId) return;
    const wasDragged = this.dragMoved;
    this.dragPointerId = null;
    this.dragMoved = false;

    const target = this.findItemAtClientX(event.clientX) ?? this.findActiveElement();
    if (wasDragged && target && target !== this.findActiveElement()) {
      this.ngZone.run(() => {
        target.click();
      });
    }

    if (target) {
      this.springToElement(target, false);
    } else {
      this.syncToActive(false);
    }

    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
    }
    this.liftTimer = setTimeout(() => {
      this.setLifted(false);
      this.liftTimer = null;
    }, 220);
  }

  private springToElement(el: HTMLElement, immediate: boolean): void {
    const lens = this.lensEl;
    if (!lens) return;
    const x = el.offsetLeft;
    const y = el.offsetTop;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const radius = window.getComputedStyle(el).borderRadius || '980px';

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
    const liftScaleX = this.isLifted ? 1.1 : 1;
    const liftScaleY = this.isLifted ? 1.22 : 1;
    const stretch = 1 + Math.min(Math.abs(this.lastVelocityX) * 0.00045, 0.14);
    const squash = 1 / Math.sqrt(stretch);
    lens.style.width = `${Math.max(0, this.currentW).toFixed(2)}px`;
    lens.style.transform = `translate3d(${this.currentX.toFixed(2)}px, ${this.currentY.toFixed(2)}px, 0) scale(${(liftScaleX * stretch).toFixed(4)}, ${(liftScaleY * squash).toFixed(4)})`;
  }
}

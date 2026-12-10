import { Directive, ElementRef, HostBinding, Input, NgZone, OnDestroy, OnInit, inject } from '@angular/core';
import { triggerGlassHaptic } from '../utils/haptics';

/**
 * Interactive Liquid Glass press-physics directive.
 *
 * Ported from MIT-licensed press/spring concepts in `0kzh/glisse`
 * (https://github.com/0kzh/glisse) into an Angular-native directive running
 * completely outside NgZone for 60/120fps compositor-only updates.
 * Automatically disables spatial stretch/squash when `prefers-reduced-motion`
 * or `html.mt-reduce-motion` is active.
 */
@Directive({
  selector: '[appGlassPress]',
  standalone: true,
})
export class GlassPressDirective implements OnInit, OnDestroy {
  @Input() appGlassPress: boolean | '' = true;

  @HostBinding('class.mt-glass-press')
  get isEnabled(): boolean {
    return this.appGlassPress !== false;
  }

  private readonly elRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);

  private activePointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private rafId: number | null = null;
  private currentDx = 0;
  private currentDy = 0;
  private currentSx = 1;
  private currentSy = 1;
  private targetDx = 0;
  private targetDy = 0;
  private targetSx = 1;
  private targetSy = 1;

  private readonly onPointerDownBound = (event: PointerEvent) => this.handlePointerDown(event);
  private readonly onPointerMoveBound = (event: PointerEvent) => this.handlePointerMove(event);
  private readonly onPointerUpBound = (event: PointerEvent) => this.handlePointerRelease(event);
  private readonly onPointerCancelBound = (event: PointerEvent) => this.handlePointerRelease(event);
  private readonly onPointerLeaveBound = (event: PointerEvent) => {
    if (this.activePointerId !== null && event.pointerId === this.activePointerId) {
      this.handlePointerRelease(event);
    }
  };

  ngOnInit(): void {
    const el = this.elRef.nativeElement;
    this.ngZone.runOutsideAngular(() => {
      el.addEventListener('pointerdown', this.onPointerDownBound, { passive: true });
      el.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
      el.addEventListener('pointerup', this.onPointerUpBound, { passive: true });
      el.addEventListener('pointercancel', this.onPointerCancelBound, { passive: true });
      el.addEventListener('pointerleave', this.onPointerLeaveBound, { passive: true });
    });
  }

  ngOnDestroy(): void {
    const el = this.elRef.nativeElement;
    el.removeEventListener('pointerdown', this.onPointerDownBound);
    el.removeEventListener('pointermove', this.onPointerMoveBound);
    el.removeEventListener('pointerup', this.onPointerUpBound);
    el.removeEventListener('pointercancel', this.onPointerCancelBound);
    el.removeEventListener('pointerleave', this.onPointerLeaveBound);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private isDisabledOrReducedMotion(): boolean {
    if (!this.isEnabled) return true;
    const el = this.elRef.nativeElement;
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') {
      return true;
    }
    return false;
  }

  private shouldAnimateSpatialStretch(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    if (document.documentElement.classList.contains('mt-reduce-motion')) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    const stretchToken = getComputedStyle(this.elRef.nativeElement)
      .getPropertyValue('--mt-press-stretch')
      .trim();
    return stretchToken !== 'none';
  }

  private updatePointerHighlight(event: PointerEvent): void {
    const el = this.elRef.nativeElement;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const localX = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const localY = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    el.style.setProperty('--mt-press-x', `${localX.toFixed(1)}px`);
    el.style.setProperty('--mt-press-y', `${localY.toFixed(1)}px`);
  }

  private handlePointerDown(event: PointerEvent): void {
    if (this.isDisabledOrReducedMotion()) return;
    this.activePointerId = event.pointerId;
    this.startX = event.clientX;
    this.startY = event.clientY;
    const el = this.elRef.nativeElement;
    el.setAttribute('data-glass-pressed', 'true');
    triggerGlassHaptic('light');
    this.updatePointerHighlight(event);

    if (this.shouldAnimateSpatialStretch()) {
      this.targetDx = 0;
      this.targetDy = 0;
      this.targetSx = 0.975;
      this.targetSy = 0.975;
      this.scheduleAnimation();
    }
  }

  private handlePointerMove(event: PointerEvent): void {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    this.updatePointerHighlight(event);

    if (!this.shouldAnimateSpatialStretch()) return;
    const rawDx = event.clientX - this.startX;
    const rawDy = event.clientY - this.startY;
    const clamp = (val: number, max: number) => Math.max(-max, Math.min(max, val));

    // Subtle rubber-band follow + directional stretch/squash
    const dx = clamp(rawDx * 0.08, 3.2);
    const dy = clamp(rawDy * 0.08, 3.2);
    const horizFactor = clamp(Math.abs(rawDx) / 140, 0.028);
    const vertFactor = clamp(Math.abs(rawDy) / 140, 0.028);

    this.targetDx = dx;
    this.targetDy = dy;
    this.targetSx = 0.978 + horizFactor - vertFactor * 0.6;
    this.targetSy = 0.978 + vertFactor - horizFactor * 0.6;
    this.scheduleAnimation();
  }

  private handlePointerRelease(event: PointerEvent): void {
    if (this.activePointerId !== null && event.pointerId !== this.activePointerId) return;
    this.activePointerId = null;
    this.elRef.nativeElement.removeAttribute('data-glass-pressed');
    this.targetDx = 0;
    this.targetDy = 0;
    this.targetSx = 1;
    this.targetSy = 1;
    this.scheduleAnimation();
  }

  private scheduleAnimation(): void {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => this.stepAnimation());
  }

  private stepAnimation(): void {
    this.rafId = null;
    const ease = 0.28;
    this.currentDx += (this.targetDx - this.currentDx) * ease;
    this.currentDy += (this.targetDy - this.currentDy) * ease;
    this.currentSx += (this.targetSx - this.currentSx) * ease;
    this.currentSy += (this.targetSy - this.currentSy) * ease;

    const settled =
      Math.abs(this.targetDx - this.currentDx) < 0.04
      && Math.abs(this.targetDy - this.currentDy) < 0.04
      && Math.abs(this.targetSx - this.currentSx) < 0.001
      && Math.abs(this.targetSy - this.currentSy) < 0.001;

    const el = this.elRef.nativeElement;
    if (settled) {
      this.currentDx = this.targetDx;
      this.currentDy = this.targetDy;
      this.currentSx = this.targetSx;
      this.currentSy = this.targetSy;
      if (this.targetDx === 0 && this.targetDy === 0 && this.targetSx === 1 && this.targetSy === 1) {
        el.style.removeProperty('--mt-press-dx');
        el.style.removeProperty('--mt-press-dy');
        el.style.removeProperty('--mt-press-sx');
        el.style.removeProperty('--mt-press-sy');
        return;
      }
    }

    el.style.setProperty('--mt-press-dx', `${this.currentDx.toFixed(2)}px`);
    el.style.setProperty('--mt-press-dy', `${this.currentDy.toFixed(2)}px`);
    el.style.setProperty('--mt-press-sx', this.currentSx.toFixed(4));
    el.style.setProperty('--mt-press-sy', this.currentSy.toFixed(4));

    if (!settled) {
      this.scheduleAnimation();
    }
  }
}

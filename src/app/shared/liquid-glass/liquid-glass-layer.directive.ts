import {
  AfterViewInit,
  Directive,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  inject,
} from '@angular/core';
import { triggerGlassHaptic } from '../utils/haptics';
import {
  DESIGN_HEIGHT,
  PULL,
  SPRINGS,
  clamp,
  cohesionSoftness,
  getGlassEngine,
  lerp,
  mixRgb,
  rgbCss,
  stepSpring,
  surfaceColorOf,
  type GlassView,
  type Rgb,
  type Spring,
} from './engine';

export type GlassMaterial = 'clear' | 'tinted';

export type GlassOptics = {
  tintColor?: string;
  borderColor?: string;
  borderAlpha?: number;
  borderWidth?: number;
  outlineColor?: string;
  outlineAlpha?: number;
  outlineWidth?: number;
  frostMix?: number;
  frostEdge?: number;
  saturation?: number;
  clearBlur?: number;
  clearBlurEdge?: number;
  refraction?: number;
  bendMode?: 'edge' | 'radial' | 'bezel';
  bendDepth?: number;
  bendCurve?: number;
  dispersion?: number;
  magnify?: number;
  zoom?: number;
  rimShine?: number;
  light?: number;
  rim?: number;
  rimWidth?: number;
  bevel?: number;
  fresnel?: number;
  inner?: number;
  reflection?: number;
  caustic?: number;
  mirror?: number;
  cursorLight?: boolean;
  shadow?: number;
  shadowSoftness?: number;
  shadowOffset?: number;
  shadowFlush?: boolean;
  dark?: {
    tint?: number;
    tintColor?: string;
    borderColor?: string;
    borderAlpha?: number;
    outlineColor?: string;
    outlineAlpha?: number;
  };
};

const PRESS_SCALE = 1.08;
const HOVER_SCALE = 1.04;
const HOVER_GROW = 0.08;
const MAX_GROW_PX = 6;

const lightRegistry = new WeakMap<Element, () => void>();

export function lightGlass(host: Element): void {
  lightRegistry.get(host)?.();
}

function isReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  return (
    document.documentElement.classList.contains('mt-reduce-motion') ||
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

/**
 * Ionic Angular 20 standalone port of `GlassLayer` from `bilalgursen/liquid-glass` (MIT).
 *
 * Attaches a shared-context WebGL2 Liquid Glass surface `<canvas>` to any positioned host
 * element while preserving its exact shape, border-radius, and CSS fallback when WebGL2 is
 * unavailable. Runs entirely outside NgZone with zero idle GPU cost.
 */
@Directive({
  selector: '[appLiquidGlass]',
  standalone: true,
})
export class LiquidGlassLayerDirective implements AfterViewInit, OnChanges, OnDestroy {
  @Input('appLiquidGlass') materialInput: GlassMaterial | '' = 'clear';
  @Input() glassTint = 0.55;
  @Input() glassBlur = 0;
  @Input() glassSwell = true;
  @Input() glassPull = true;
  @Input() glassLive = false;
  @Input() glassBackdrop?: string;
  @Input() glassExcept?: string;
  @Input() glassOptics?: GlassOptics;
  @Input() glassDisabled = false;

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private cleanupFn: (() => void) | null = null;
  private pokeFn: (() => void) | null = null;

  private get resolvedMaterial(): GlassMaterial {
    return this.materialInput === 'tinted' ? 'tinted' : 'clear';
  }

  ngAfterViewInit(): void {
    this.ngZone.runOutsideAngular(() => {
      this.mount();
    });
  }

  ngOnChanges(): void {
    this.pokeFn?.();
  }

  ngOnDestroy(): void {
    this.cleanupFn?.();
    this.cleanupFn = null;
    this.pokeFn = null;
  }

  private resolveBackdropMedia(host: HTMLElement): HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | null {
    const scope = (this.glassBackdrop ? host.closest(this.glassBackdrop) : null) ?? host.closest('.home-hero, section, header');
    if (!scope) return null;
    const img = scope.querySelector<HTMLImageElement>('img.hero-image, img[data-glass-backdrop]');
    if (img && img.complete && img.naturalWidth > 0) return img;
    const media = scope.querySelector<HTMLCanvasElement | HTMLVideoElement>('canvas[data-glass-backdrop], video[data-glass-backdrop]');
    return media ?? null;
  }

  private drawMediaCover(
    ctx: CanvasRenderingContext2D,
    media: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement,
    mediaRect: DOMRect,
    localOriginX: number,
    localOriginY: number,
  ): void {
    const nw = media instanceof HTMLImageElement ? media.naturalWidth : media instanceof HTMLVideoElement ? media.videoWidth : media.width;
    const nh = media instanceof HTMLImageElement ? media.naturalHeight : media instanceof HTMLVideoElement ? media.videoHeight : media.height;
    if (!nw || !nh || mediaRect.width < 2 || mediaRect.height < 2) return;
    const scale = Math.max(mediaRect.width / nw, mediaRect.height / nh);
    const dw = nw * scale;
    const dh = nh * scale;
    const dx = mediaRect.left - localOriginX + (mediaRect.width - dw) / 2;
    const dy = mediaRect.top - localOriginY + (mediaRect.height - dh) / 2;
    ctx.drawImage(media, dx, dy, dw, dh);
  }

  private mount(): void {
    const host = this.hostRef.nativeElement;
    if (typeof document === 'undefined' || !host || this.glassDisabled) return;

    const engine = getGlassEngine();
    if (!engine) return;

    host.setAttribute('data-glass-host', '');

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.position = 'absolute';
    canvas.style.zIndex = '-1';
    canvas.style.maxWidth = 'none';
    canvas.style.pointerEvents = 'none';
    canvas.style.width = '0';
    canvas.style.height = '0';
    host.insertBefore(canvas, host.firstChild);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }

    const clear = this.resolvedMaterial === 'clear';
    let w = 0;
    let h = 0;
    let corner: number | null = null;
    let corners: [number, number, number, number] | null = null;
    let surface: Rgb = [1, 1, 1];
    let color: [Rgb, Rgb] = [[1, 1, 1], [1, 1, 1]];
    let border: [Rgb, Rgb] | null = null;
    let borderAlpha = 1;
    let outline: { color: Rgb; alpha: number } | null = null;
    let darkGlass = false;
    let colorT = 1;
    let unpaintable = false;
    let sampled = false;
    let pressed = false;
    let hovered = false;
    let ready = false;
    let attached = false;

    const syncAttachment = (shouldAttach: boolean) => {
      if (shouldAttach === attached) return;
      attached = shouldAttach;
      if (shouldAttach) {
        view.dirty = true;
        engine.add(view);
      } else {
        engine.remove(view);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (ready) {
          ready = false;
          delete host.dataset['glassReady'];
        }
      }
    };

    const page = {
      fill: '',
      read: '',
    };

    const press: Spring = { x: 0, v: 0 };
    const growX: Spring = { x: 0, v: 0 };
    const growY: Spring = { x: 0, v: 0 };
    const scale: Spring = { x: 1, v: 0 };
    let unstretched = '';
    let unstretchedAt = '';

    const maxScale = () => 1 + (2 * MAX_GROW_PX) / Math.max(w, 1);

    const view: GlassView = {
      canvas,
      ctx,
      dirty: true,
      visible: false,
      button: this.glassSwell,
      pull: this.glassPull && this.glassSwell,
      grow: 1,
      step: (dt, engineStill) => {
        const still = engineStill || isReducedMotion();
        if (still) {
          press.x = growX.x = growY.x = press.v = growX.v = growY.v = 0;
          scale.x = 1;
          view.grow = 1;
          if (colorT !== 1) view.dirty = true;
          colorT = 1;
          return false;
        }
        const hov = hovered ? 1 : 0;
        const down = pressed || (this.glassSwell && view.held === true);
        const target = down ? Math.min(PRESS_SCALE, maxScale()) : hov ? Math.min(HOVER_SCALE, maxScale()) : 1;
        const a = stepSpring(press, down ? 1 : 0, SPRINGS.press, dt);
        const b = stepSpring(growX, hov, SPRINGS.hoverX, dt);
        const c = stepSpring(growY, hov, SPRINGS.hoverY, dt);
        const d = stepSpring(scale, target, SPRINGS.press, dt);
        view.grow = scale.x;
        const fading = 1 - colorT > 0.004;
        colorT = fading ? colorT + (1 - colorT) * Math.min(1, dt * 14) : 1;
        const moving = a || b || c || d || fading || (clear && this.glassLive && view.visible);
        if (!moving && !down && !hovered && !this.glassLive && !engine.lit(view)) {
          queueMicrotask(() => {
            if (!pressed && !hovered && !view.held && !engine.lit(view)) syncAttachment(false);
          });
        }
        return moving;
      },
      lens: (refresh) => {
        if (refresh) {
          w = host.offsetWidth;
          h = host.offsetHeight;
          const style = getComputedStyle(host);
          const pxOf = (rounding: string) =>
            rounding.endsWith('%') ? (Math.min(w, h) * parseFloat(rounding)) / 100 : parseFloat(rounding) || 0;
          const px = pxOf(style.borderTopLeftRadius);
          corner = px >= Math.min(w, h) / 2 - 0.5 ? null : px;
          const four: [number, number, number, number] = [
            px,
            pxOf(style.borderTopRightRadius),
            pxOf(style.borderBottomRightRadius),
            pxOf(style.borderBottomLeftRadius),
          ];
          corners = corner !== null && four.some((r) => Math.abs(r - px) > 0.01) ? four : null;

          const s = engine.resolveColor(surfaceColorOf(host.parentElement));
          surface = [s[0], s[1], s[2]];

          if (clear) {
            const o = this.glassOptics;
            const luminance = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2];
            const custom =
              o?.tintColor ||
              style.getPropertyValue('--glass-tint').trim() ||
              (luminance > 0.5 ? '' : (o?.dark?.tintColor ?? ''));
            const t = custom ? engine.resolveColor(custom) : null;
            const tc: Rgb = t ? [t[0], t[1], t[2]] : luminance > 0.5 ? [1, 1, 1] : [0, 0, 0];
            const tone = 0.2126 * tc[0] + 0.7152 * tc[1] + 0.0722 * tc[2] > 0.5 ? 'light' : 'dark';
            if (host.dataset['glassTone'] !== tone) host.dataset['glassTone'] = tone;
            darkGlass = tone === 'dark';
            color = [tc, tc];
            const line = darkGlass ? { ...o, ...o?.dark } : o;
            const bc = line?.borderColor && (line.borderAlpha ?? 0) > 0 ? engine.resolveColor(line.borderColor) : null;
            border = bc ? [[bc[0], bc[1], bc[2]], [bc[0], bc[1], bc[2]]] : null;
            borderAlpha = bc ? clamp((line?.borderAlpha ?? 0) * bc[3]) : 1;
            const oc = (line?.outlineAlpha ?? 0) > 0 ? engine.resolveColor(line?.outlineColor || '#000000') : null;
            outline = oc ? { color: [oc[0], oc[1], oc[2]], alpha: clamp((line?.outlineAlpha ?? 0) * oc[3]) } : null;
            colorT = 1;
            sampled = true;
          } else {
            const had = 'glassReady' in host.dataset;
            const transition = host.style.transition;
            host.style.transition = 'none';
            if (had) delete host.dataset['glassReady'];
            const st = getComputedStyle(host);
            const fill = engine.resolveColor(st.backgroundColor);
            const bw = st.borderTopStyle === 'solid' ? parseFloat(st.borderTopWidth) || 0 : 0;
            const bc = engine.resolveColor(st.borderTopColor);
            const cannot = st.backgroundImage !== 'none' || (st.borderTopStyle !== 'solid' && st.borderTopStyle !== 'none');
            if (had) {
              host.dataset['glassReady'] = '';
              void getComputedStyle(host).backgroundColor;
            }
            host.style.transition = transition;
            const next = mixRgb(surface, [fill[0], fill[1], fill[2]], fill[3]);
            const nextBorder: Rgb | null = bw > 0 && bc[3] > 0.02 ? mixRgb(next, [bc[0], bc[1], bc[2]], bc[3]) : null;
            unpaintable = cannot || (fill[3] < 0.02 && !nextBorder);
            const now = sampled ? mixRgb(color[0], color[1], colorT) : next;
            const nowBorder = sampled && border ? mixRgb(border[0], border[1], colorT) : (nextBorder ?? next);
            const changed = sampled && (now.some((v, i) => Math.abs(v - next[i]) > 0.004) || !!border !== !!nextBorder);
            color = [now, next];
            border = nextBorder ? [nowBorder, nextBorder] : null;
            colorT = changed ? 0 : 1;
            sampled = true;
            if (changed) engine.wake();
          }
        }

        if (w < 2 || h < 2) return null;
        if (unpaintable) {
          if (ready) {
            ready = false;
            delete host.dataset['glassReady'];
          }
          return null;
        }

        const p = clamp(press.x, -0.12, 1.15);
        const s = Math.max(0.5, scale.x);
        const k = lerp(1, Math.min(PRESS_SCALE, maxScale()), p) / s;
        const grow = (h * HOVER_GROW) / s;
        const sh = Math.max(1, h);
        const hy = (h / 2) * k + grow * growY.x;
        const reach = (w / 2) * k + grow * growX.x;

        const px = view.pulled?.sx ?? 1;
        const py = view.pulled?.sy ?? 1;
        const most = px === 1 && py === 1 ? 0 : Math.max(w, h) <= PULL.smallUntil ? PULL.smallStretchMax : PULL.stretchMax;
        const melt = this.glassSwell ? Math.ceil(cohesionSoftness(h) / 4) + 3 : 0;
        const o = this.glassOptics;
        const cast = (o?.shadow ?? 1) > 0;
        const softly = (this.glassSwell ? 34 : 34 * 0.6) * Math.max(0.05, o?.shadowSoftness ?? 1) * 1.5;
        const below = ((this.glassSwell ? 22 : 22 * 0.5) * Math.max(0, o?.shadowOffset ?? 1) * 1.6 + softly) / DESIGN_HEIGHT;
        const beside = cast && (o?.shadowSoftness ?? 1) > 1 ? Math.ceil((sh * softly) / DESIGN_HEIGHT) + 8 : 0;

        const padX = Math.max(8, Math.ceil(reach * (1 + most) - w / 2 + 2), melt, beside);
        const padTop = Math.max(10, Math.ceil(hy * (1 + most) - h / 2 + 2), melt, Math.ceil(beside / 3));
        const padBottom = !cast ? padTop : Math.round(sh * Math.max(0.8, below + 0.08) + 4) + (beside ? 8 : 0);

        const origin = `${padX + w / 2}px ${padTop + h / 2}px`;
        const undo = px === 1 && py === 1 ? '' : `${(1 / px).toFixed(6)} ${(1 / py).toFixed(6)}`;
        if (undo !== unstretched || (undo && origin !== unstretchedAt)) {
          canvas.style.transformOrigin = unstretchedAt = origin;
          canvas.style.scale = unstretched = undo;
        }

        const rect = host.getBoundingClientRect();
        const pc = clamp(press.x);
        const unit = sh / DESIGN_HEIGHT;
        const bevel = lerp(DESIGN_HEIGHT * 0.42, 62, pc);
        const radius = corner === null ? 999 : corner * (hy / (h / 2));
        const each = corners ? (corners.map((r) => r * (hy / (h / 2))) as [number, number, number, number]) : undefined;
        const strength = Math.max(clamp(o?.light ?? 1, 0, 3), 1e-4);

        return {
          left: -padX - host.clientLeft,
          top: -padTop - host.clientTop,
          width: w + 2 * padX,
          height: h + padTop + padBottom,
          unit,
          cx: padX + w / 2,
          cy: padTop + h / 2,
          hx: ((w / 2) * k + grow * growX.x) * px,
          hy: hy * py,
          radius,
          corners: each,
          bodyX: 0,
          bevel: (corner === null ? bevel : Math.min(bevel, (radius / unit) * 1.2)) * Math.max(0.05, o?.bevel ?? 1),
          band: corner === null ? undefined : bevel * 0.35 * Math.max(0.05, o?.bendDepth ?? 1),
          shadow: (0.12 * lerp(0.55, 1, pc) * Math.max(0, o?.shadow ?? 1)) / strength,
          shadowSoftness: 34 * lerp(0.6, 1, pc) * Math.max(0.05, o?.shadowSoftness ?? 1),
          shadowOffset: 22 * lerp(0.5, 1, pc) * Math.max(0, o?.shadowOffset ?? 1),
          shadowFlush: o?.shadowFlush,
          strength,
          tune: o && {
            rim: o.rim,
            rimWidth: o.rimWidth,
            fresnel: o.fresnel,
            inner: o.inner,
            reflection: o.reflection,
            caustic: o.caustic,
            mirror: o.mirror,
            bendCurve: o.bendCurve,
            bendDepth: o.bendDepth,
            saturation: o.saturation,
            frostEdge: o.frostEdge,
          },
          color: mixRgb(color[0], color[1], colorT),
          border: border ? mixRgb(border[0], border[1], colorT) : undefined,
          borderAlpha: clear ? borderAlpha : undefined,
          borderWidth: clear ? o?.borderWidth : undefined,
          outline: clear && outline ? { ...outline, width: Math.max(0, o?.outlineWidth ?? 1) } : undefined,
          surface,
          edgeClear: 0.2,
          cursorLight: o?.cursorLight ?? false,
          pointerLight: true,
          reflection: undefined,
          refraction: clear
            ? {
                // O(1) direct backdrop media blit — zero DOM tree walk, zero layout/scroll thrashing
                paint: (back) => {
                  back.translate(padX, padTop);
                  const fill = rgbCss(surface);
                  const recoloured = fill !== page.fill;
                  page.fill = fill;
                  back.fillStyle = fill;
                  back.fillRect(-padX, -padTop, w + 2 * padX, h + padTop + padBottom);
                  const media = this.resolveBackdropMedia(host);
                  const r = host.getBoundingClientRect();
                  const lx = r.left + (r.width - w) / 2;
                  const ly = r.top + (r.height - h) / 2;
                  let mediaKey = 'flat';
                  if (media) {
                    const mr = media.getBoundingClientRect();
                    this.drawMediaCover(back, media, mr, lx, ly);
                    // Re-apply subtle hero dark vignette when sampling hero image
                    back.fillStyle = 'rgba(4, 17, 40, 0.36)';
                    back.fillRect(-padX, -padTop, w + 2 * padX, h + padTop + padBottom);
                    mediaKey = `${ media instanceof HTMLImageElement ? media.currentSrc : 'media' }:${Math.round(lx - mr.left)}:${Math.round(ly - mr.top)}`;
                  }
                  const read = `${back.canvas.width}:${back.canvas.height}:${mediaKey}`;
                  const shifted = read !== page.read;
                  page.read = read;
                  return recoloured || shifted;
                },
                refract: lerp(44, 37, pc) * Math.max(0, o?.refraction ?? 1),
                magnify: Math.max(0, o?.magnify ?? 0),
                dispersion: Math.max(0, o?.dispersion ?? 0.12),
                blurCenter: Math.max(0, o?.clearBlur ?? 0.35),
                blurEdge: Math.max(0, o?.clearBlurEdge ?? 2.2),
                frost: clamp(darkGlass ? (o?.dark?.tint ?? this.glassTint) : this.glassTint),
                blur: this.glassBlur,
                blurMix: o?.frostMix,
              }
            : undefined,
          screenX: rect.left + rect.width / 2,
          screenY: rect.top + rect.height / 2,
          scale: rect.width / Math.max(w * px, 1e-3),
        };
      },
      drawn: () => {
        if (ready) return;
        ready = true;
        host.dataset['glassReady'] = '';
      },
      lost: () => {
        ready = false;
        delete host.dataset['glassReady'];
        view.grow = 1;
      },
    };

    const isDisabled = () => host.matches(":disabled, [aria-disabled='true']");
    const dirty = () => {
      if (!attached) return;
      view.dirty = true;
      engine.wake();
    };
    this.pokeFn = dirty;

    lightRegistry.set(host, () => {
      syncAttachment(true);
      engine.light(view);
      dirty();
    });

    const onDown = () => {
      if (!this.glassSwell || isDisabled()) return;
      pressed = true;
      syncAttachment(true);
      triggerGlassHaptic('light');
      engine.wake();
    };
    const onUp = () => {
      pressed = false;
      if (attached) engine.wake();
    };
    const onEnter = (e: PointerEvent) => {
      if (!this.glassSwell || e.pointerType !== 'mouse' || isDisabled()) return;
      hovered = true;
      syncAttachment(true);
      dirty();
    };
    const onLeave = () => {
      pressed = false;
      hovered = false;
      dirty();
    };

    host.addEventListener('pointerdown', onDown, { passive: true });
    host.addEventListener('pointerup', onUp, { passive: true });
    host.addEventListener('pointercancel', onUp, { passive: true });
    host.addEventListener('pointerenter', onEnter, { passive: true });
    host.addEventListener('pointerleave', onLeave, { passive: true });

    const io = new IntersectionObserver(([entry]) => {
      view.visible = Boolean(entry?.isIntersecting);
      if (!view.visible && attached && !pressed) syncAttachment(false);
      else dirty();
    });
    io.observe(host);

    const ro = new ResizeObserver(dirty);
    ro.observe(host);

    if (this.glassLive) syncAttachment(true);

    this.cleanupFn = () => {
      syncAttachment(false);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      io.disconnect();
      ro.disconnect();
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointerup', onUp);
      host.removeEventListener('pointercancel', onUp);
      host.removeEventListener('pointerenter', onEnter);
      host.removeEventListener('pointerleave', onLeave);
      delete host.dataset['glassReady'];
      delete host.dataset['glassTone'];
      lightRegistry.delete(host);
      canvas.remove();
    };
  }
}

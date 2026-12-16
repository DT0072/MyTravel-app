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
  SPRINGS,
  clamp,
  getGlassEngine,
  lerp,
  mixRgb,
  stepSpring,
  surfaceColorOf,
  type GlassView,
  type Rgb,
  type Spring,
} from './engine';

const OPTION_UNITS = 80;
const OPTICS = (OPTION_UNITS * 1.35) / 120;
const TRAVEL_W = 0.14;
const TRAVEL_H = 0.42;
const HOLD_MS = 45;
const GRACE_MS = 80;

type Box = { x: number; y: number; w: number; h: number; r: number | null };

function isReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  return (
    document.documentElement.classList.contains('mt-reduce-motion') ||
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

function cornerOf(el: Element, w: number, h: number): number {
  const v = getComputedStyle(el).borderTopLeftRadius;
  return v.endsWith('%') ? (Math.min(w, h) * parseFloat(v)) / 100 : parseFloat(v) || 0;
}

const svgCache = new WeakMap<Element, Map<string, HTMLImageElement>>();

function inlineComputedSvgStyles(srcRoot: Element, cloneRoot: Element, color: string): void {
  const srcNodes = [srcRoot, ...Array.from(srcRoot.querySelectorAll('*'))];
  const cloneNodes = [cloneRoot, ...Array.from(cloneRoot.querySelectorAll('*'))];
  const len = Math.min(srcNodes.length, cloneNodes.length);
  for (let i = 0; i < len; i++) {
    const srcEl = srcNodes[i];
    const cloneEl = cloneNodes[i] as SVGElement;
    cloneEl.removeAttribute('class');
    const st = getComputedStyle(srcEl);
    const fill = st.fill;
    const stroke = st.stroke;
    if (fill === 'none') {
      cloneEl.setAttribute('fill', 'none');
    } else if (fill && fill !== 'none') {
      cloneEl.setAttribute('fill', color);
    }
    if (stroke && stroke !== 'none') {
      cloneEl.setAttribute('stroke', color);
      if (st.strokeWidth) cloneEl.setAttribute('stroke-width', st.strokeWidth);
      if (st.strokeLinecap) cloneEl.setAttribute('stroke-linecap', st.strokeLinecap);
      if (st.strokeLinejoin) cloneEl.setAttribute('stroke-linejoin', st.strokeLinejoin);
      if (st.strokeMiterlimit) cloneEl.setAttribute('stroke-miterlimit', st.strokeMiterlimit);
    }
  }
}

function drawSvg(
  ctx: CanvasRenderingContext2D,
  el: SVGSVGElement,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
  redraw: () => void,
): void {
  let byColor = svgCache.get(el);
  if (!byColor) {
    byColor = new Map();
    svgCache.set(el, byColor);
  }
  let img = byColor.get(color);
  if (!img) {
    const clone = el.cloneNode(true) as SVGSVGElement;
    inlineComputedSvgStyles(el, clone, color);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(w));
    clone.setAttribute('height', String(h));
    clone.style.color = color;
    img = new Image();
    img.onload = redraw;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
    byColor.set(color, img);
  }
  if (img.complete && img.naturalWidth) {
    ctx.drawImage(img, x, y, w, h);
  }
}

const isVisibleColor = (c: string) =>
  !!c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c);

/**
 * Paints segmented-control / Ionic tab-bar options into `back` (resting) and `front`
 * (selected) Canvas2D layers so the WebGL2 GLSL lens optically refracts, magnifies,
 * and chromatically disperses BOTH Ionic `<ion-icon>` Shadow-DOM SVGs and text labels.
 */
function isSelectedOptionForPaint(el: Element | null): boolean {
  let cur: Element | null = el;
  for (let depth = 0; cur && depth < 3; depth++, cur = cur.parentElement) {
    if (
      cur.classList.contains('tab-selected') ||
      cur.classList.contains('active') ||
      cur.classList.contains('selected') ||
      cur.getAttribute('aria-selected') === 'true' ||
      cur.getAttribute('aria-pressed') === 'true' ||
      cur.getAttribute('aria-checked') === 'true'
    ) {
      return true;
    }
  }
  return false;
}

function paintIonicOptions(
  back: CanvasRenderingContext2D,
  front: CanvasRenderingContext2D,
  root: HTMLElement,
  selectedColor: string,
  unselectedColor: string,
  through: (own: string) => string,
  redraw: () => void,
): void {
  const o = root.getBoundingClientRect();
  let lang: string | undefined;
  try {
    lang = Intl.getCanonicalLocales(document.documentElement.lang)[0];
  } catch {
    // Fallback to runtime locale
  }

  const walk = (el: Element) => {
    if (
      el instanceof HTMLCanvasElement ||
      el.hasAttribute('data-glass-highlight') ||
      el.classList.contains('tab-glass-lens') ||
      el.classList.contains('mt-segment-glass-lens')
    ) {
      return;
    }
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return;
    const r = el.getBoundingClientRect();
    const x = r.left - o.left;
    const y = r.top - o.top;

      if (el.tagName.toLowerCase() === 'ion-icon' && el.shadowRoot) {
      const shadowSvg = el.shadowRoot.querySelector('svg');
      if (shadowSvg && r.width >= 1 && r.height >= 1) {
        const iconOwn = isSelectedOptionForPaint(el.parentElement) ? unselectedColor : st.color;
        drawSvg(back, shadowSvg, through(iconOwn), x, y, r.width, r.height, redraw);
        drawSvg(front, shadowSvg, selectedColor, x, y, r.width, r.height, redraw);
      }
      return;
    }

    if (el instanceof SVGSVGElement) {
      if (r.width < 1 || r.height < 1) return;
      const svgOwn = isSelectedOptionForPaint(el.parentElement) ? unselectedColor : st.color;
      drawSvg(back, el, through(svgOwn), x, y, r.width, r.height, redraw);
      drawSvg(front, el, selectedColor, x, y, r.width, r.height, redraw);
      return;
    }

    if (el !== root && st.display !== 'contents' && r.width > 1 && r.height > 1) {
      const ownSelectedPill = isSelectedOptionForPaint(el) && isVisibleColor(st.backgroundColor);
      if (!ownSelectedPill && isVisibleColor(st.backgroundColor)) {
        const radius = Math.min(parseFloat(st.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
        back.beginPath();
        back.roundRect(x, y, r.width, r.height, radius);
        back.fillStyle = st.backgroundColor;
        back.fill();
      }
    }

    for (const n of Array.from(el.childNodes)) {
      if (n instanceof Element) {
        walk(n);
      } else if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) {
        const range = document.createRange();
        range.selectNodeContents(n);
        const m = range.getBoundingClientRect();
        if (m.width < 1) continue;
        const raw = n.textContent.trim();
        const text =
          st.textTransform === 'uppercase'
            ? raw.toLocaleUpperCase(lang)
            : st.textTransform === 'lowercase'
              ? raw.toLocaleLowerCase(lang)
              : raw;
        const textOwn = isSelectedOptionForPaint(el) ? unselectedColor : st.color;
        for (const [ctx, color] of [
          [back, through(textOwn)],
          [front, selectedColor],
        ] as const) {
          ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          const mt = ctx.measureText(text);
          ctx.fillStyle = color;
          ctx.fillText(
            text,
            m.left - o.left,
            m.top - o.top + (m.height - mt.fontBoundingBoxAscent - mt.fontBoundingBoxDescent) / 2 + mt.fontBoundingBoxAscent,
          );
        }
      }
    }
  };

  if (root.tagName.toLowerCase() === 'ion-tab-bar') {
    // Stroke only the capsule rim so the glass interior stays transparent while the top/bottom capsule edge bends optically
    const pillR = Math.min(o.width, o.height) / 2;
    back.save();
    back.beginPath();
    back.roundRect(0.75, 0.75, Math.max(0, o.width - 1.5), Math.max(0, o.height - 1.5), pillR);
    back.lineWidth = 1.5;
    back.strokeStyle = 'rgba(115, 148, 200, 0.55)';
    back.stroke();
    back.restore();
  }

  walk(root);
}

/**
 * Ionic Angular 20 standalone port of `GlassLens` from `bilalgursen/liquid-glass` (MIT).
 *
 * Powers any Ionic `ion-tab-bar` or segmented control with a true WebGL2 refractive
 * Liquid Glass traveling lens (works natively on iOS WKWebView & Chromium) with zero
 * idle GPU cost when settled.
 */
@Directive({
  selector: '[appLiquidGlassLens]',
  standalone: true,
})
export class LiquidGlassLensDirective implements AfterViewInit, OnChanges, OnDestroy {
  @Input('appLiquidGlassLens') value: string | number | null = null;
  @Input() lensOrientation?: 'horizontal' | 'vertical';
  @Input() lensItemSelector = 'ion-tab-button, [role="tab"], [role="radio"], button, a';
  @Input() lensDisabled = false;

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private cleanupFn: (() => void) | null = null;
  private syncFn: ((slide: boolean) => void) | null = null;

  ngAfterViewInit(): void {
    this.ngZone.runOutsideAngular(() => {
      this.mount();
    });
  }

  ngOnChanges(): void {
    this.syncFn?.(true);
  }

  ngOnDestroy(): void {
    this.cleanupFn?.();
    this.cleanupFn = null;
    this.syncFn = null;
  }

  /** Programmatically trigger a lens sync/slide (e.g. after Ionic tab navigation). */
  sync(slide = true): void {
    this.syncFn?.(slide);
  }

  private mount(): void {
    const root = this.hostRef.nativeElement;
    if (typeof document === 'undefined' || !root || this.lensDisabled) return;

    const engine = getGlassEngine();
    if (!engine) return;

    root.setAttribute('data-glass-host', '');

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.position = 'absolute';
    canvas.style.zIndex = '30';
    canvas.style.maxWidth = 'none';
    canvas.style.pointerEvents = 'none';
    canvas.style.width = '0';
    canvas.style.height = '0';
    root.insertBefore(canvas, root.firstChild);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }

    let target: Box | null = null;
    let active = false;
    let vertical = false;
    let pressed = false;
    let finger = -1;
    let byKey = false;
    let dragX: number | null = null;
    let dragY: number | null = null;
    let apart = false;
    let leaving = false;
    let holdTimer = 0;
    let graceTimer = 0;
    let color: Rgb = [0.95, 0.98, 1];
    let surface: Rgb = [0.95, 0.97, 1];
    let selectedColor = '#007aff';
    let unselectedColor = '#3b4f70';
    let track: Rgb = [0.93, 0.96, 1];
    let lastDragEl: HTMLElement | null = null;
    let attached = false;

    const prevTouchAction = root.style.touchAction;
    const prevUserSelect = root.style.userSelect;
    const prevWebkitUserSelect = (root.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect ?? '';

    const attachView = () => {
      if (attached) return;
      attached = true;
      view.dirty = true;
      engine.add(view);
    };

    const detachView = () => {
      if (!attached) return;
      attached = false;
      engine.remove(view);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Reset canvas layout box so it never inflates root.scrollWidth or lingers in layout
      canvas.style.width = '0';
      canvas.style.height = '0';
      canvas.style.left = '0';
      canvas.style.top = '0';
    };

    const isHorizontallyScrollable = (): boolean => {
      const ox = getComputedStyle(root).overflowX;
      return (ox === 'auto' || ox === 'scroll') && root.scrollWidth > root.clientWidth + 8;
    };

    const luminance = (c: readonly number[]) => {
      const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const reads = (css: string) => {
      const c = engine.resolveColor(css);
      const a = luminance([0, 1, 2].map((i) => lerp(track[i], c[i], c[3])));
      const b = luminance(track);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const through = (own: string) => (root.tagName.toLowerCase() === 'ion-tab-bar' ? selectedColor : reads(selectedColor) >= reads(own) ? selectedColor : own);

    const mx: Spring = { x: 0, v: 0 };
    const my: Spring = { x: 0, v: 0 };
    const mw: Spring = { x: 0, v: 0 };
    const mh: Spring = { x: 0, v: 0 };
    const mr: Spring = { x: 0, v: 0 };
    const press: Spring = { x: 0, v: 0 };
    const bud: Spring = { x: 1, v: 0 };

    const place = (b: Box) => {
      mx.x = b.x;
      my.x = b.y;
      mw.x = b.w;
      mh.x = b.h;
      mr.x = b.r ?? Math.min(b.w, b.h) / 2;
      mx.v = my.v = mw.v = mh.v = mr.v = 0;
    };

    const getOptionElements = (): HTMLElement[] => {
      const direct = Array.from(root.children).filter(
        (el): el is HTMLElement =>
          el instanceof HTMLElement &&
          el !== canvas &&
          !el.hasAttribute('data-glass-highlight') &&
          !el.classList.contains('tab-glass-lens') &&
          !el.classList.contains('mt-segment-glass-lens') &&
          el.offsetWidth > 0 &&
          el.offsetHeight > 0,
      );
      if (direct.length >= 2) return direct;
      return Array.from(root.querySelectorAll<HTMLElement>(this.lensItemSelector)).filter(
        (el) => el.offsetWidth > 0 && el.offsetHeight > 0,
      );
    };

    const rootScale = () => {
      const rect = root.getBoundingClientRect();
      return {
        rect,
        sx: root.offsetWidth > 0 && rect.width > 0 ? rect.width / root.offsetWidth : 1,
        sy: root.offsetHeight > 0 && rect.height > 0 ? rect.height / root.offsetHeight : 1,
      };
    };

    const options = () => {
      const { rect: a, sx, sy } = rootScale();
      return getOptionElements().map((el) => {
        const b = el.getBoundingClientRect();
        return {
          el,
          x: (b.left - a.left + b.width / 2) / sx,
          y: (b.top - a.top + b.height / 2) / sy,
          w: b.width / sx,
          h: b.height / sy,
        };
      });
    };

    const isSelectedOption = (el: HTMLElement): boolean => {
      if (typeof this.value === 'number') {
        const opts = getOptionElements();
        if (this.value >= 0 && this.value < opts.length) {
          return opts[this.value] === el;
        }
      }
      return (
        el.classList.contains('tab-selected') ||
        el.classList.contains('active') ||
        el.classList.contains('selected') ||
        el.getAttribute('aria-selected') === 'true' ||
        el.getAttribute('aria-pressed') === 'true' ||
        el.getAttribute('aria-checked') === 'true' ||
        Boolean(el.querySelector('[data-glass-highlight]'))
      );
    };

    const findSelectedElement = (): HTMLElement | null => {
      const opts = getOptionElements();
      if (typeof this.value === 'number' && this.value >= 0 && this.value < opts.length) {
        return opts[this.value];
      }
      const hl = root.querySelector<HTMLElement>('[data-glass-highlight]');
      if (hl?.parentElement && opts.includes(hl.parentElement)) return hl.parentElement;
      return opts.find((el) => isSelectedOption(el)) ?? null;
    };

    const isColumn = (list: ReturnType<typeof options>) =>
      list.length >= 2 &&
      Math.min(...list.map((o) => o.x + o.w / 2)) > Math.max(...list.map((o) => o.x - o.w / 2)) &&
      Math.max(...list.map((o) => o.y)) - Math.min(...list.map((o) => o.y)) > 0.5;

    const syncOrientation = () => {
      if (this.lensOrientation === 'vertical' || this.lensOrientation === 'horizontal') {
        vertical = this.lensOrientation === 'vertical';
      } else {
        const attr = root.getAttribute('aria-orientation') ?? root.getAttribute('data-orientation');
        vertical = attr === 'vertical' || attr === 'horizontal' ? attr === 'vertical' : isColumn(options());
      }
      const scrollable = isHorizontallyScrollable();
      root.toggleAttribute('data-glass-scrollable', scrollable);
      // Prevent iOS WKWebView from cancelling horizontal drag gestures with pointercancel
      if (!scrollable) {
        root.style.touchAction = vertical ? 'pan-x' : 'none';
        root.style.userSelect = 'none';
        (root.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect = 'none';
      } else {
        root.style.touchAction = prevTouchAction || 'pan-x pan-y';
      }
    };

    const clampGoal = (
      x: number,
      y: number,
      all: ReturnType<typeof options>,
      near: ReturnType<typeof options>[number],
      r: number | null,
    ): Box => {
      if (vertical) {
        const ys = all.map((o) => o.y);
        return { x: near.x, y: clamp(y, Math.min(...ys), Math.max(...ys)), w: near.w, h: near.h, r };
      }
      const xs = all.map((o) => o.x);
      return { x: clamp(x, Math.min(...xs), Math.max(...xs)), y: near.y, w: near.w, h: near.h, r };
    };

    const nearest = (x: number, y: number, list = options()) => {
      const col = vertical && isColumn(list);
      let best: ReturnType<typeof options>[number] | null = null;
      let d = Infinity;
      for (const o of list) {
        const dd = vertical
          ? Math.abs(o.y - y) + (col ? 0 : Math.max(0, Math.abs(o.x - x) - o.w / 2) * 4)
          : Math.abs(o.x - x) + Math.abs(o.y - y) * 4;
        if (dd < d) {
          d = dd;
          best = o;
        }
      }
      return best;
    };

    const stop = () => {
      active = false;
      press.x = press.v = 0;
      apart = leaving = false;
      bud.x = 1;
      bud.v = 0;
      if (target) place(target);
      delete root.dataset['glassMoving'];
      delete root.dataset['glassTraveling'];
      detachView();
    };

    let wasTraveling = false;
    const start = (sliding = false) => {
      if (active || !target) {
        if (active && sliding) press.x = Math.max(press.x, 0.72);
        return;
      }
      place(target);
      if (sliding) {
        press.x = 0.72;
        press.v = 2.5;
      }
      active = true;
      attachView();
    };

    const view: GlassView = {
      canvas,
      ctx,
      dirty: false,
      visible: true,
      step: (dt, engineStill) => {
        if (!active || !target) return false;
        if (engineStill || isReducedMotion()) {
          stop();
          return false;
        }
        let goal: Box = target;
        const dragging = dragX !== null || dragY !== null;
        if (dragging) {
          const all = options();
          const px = dragX ?? mx.x;
          const py = dragY ?? my.x;
          const near = nearest(px, py, all);
          if (near && all.length) {
            goal = clampGoal(px, py, all, near, target.r);
            if (near.el !== lastDragEl) {
              lastDragEl = near.el;
              triggerGlassHaptic('selection');
            }
          }
        } else if (apart) {
          goal = { x: mx.x, y: my.x, w: mw.x, h: mh.x, r: target.r };
        }
        const spring = dragging ? SPRINGS.drag : SPRINGS.slide;
        const a = stepSpring(mx, goal.x, spring, dt);
        const b = stepSpring(my, goal.y, spring, dt);
        const c = stepSpring(mw, goal.w, spring, dt);
        const d = stepSpring(mh, goal.h, spring, dt);
        const f = goal.r !== null && stepSpring(mr, goal.r, spring, dt);
        const traveling = !dragging && Math.hypot(mx.x - goal.x, my.x - goal.y) > (vertical ? target.h : target.w) * 0.06;
        if (wasTraveling && !traveling && !pressed && !apart && !leaving) {
          engine.light(view, { brief: true });
        }
        wasTraveling = traveling;
        const open = pressed || traveling || apart;
        if (!open || leaving) delete root.dataset['glassTraveling'];
        else if ('glassMoving' in root.dataset) root.dataset['glassTraveling'] = '';
        const e = stepSpring(press, open ? 1 : 0, SPRINGS.press, dt);
        const g = stepSpring(bud, leaving ? 0 : 1, SPRINGS.press, dt);
        if (leaving && bud.x < 0.02) {
          stop();
          return false;
        }
        const moving = a || b || c || d || e || f || g;
        if (!moving && !pressed && !apart && !engine.lit(view)) stop();
        return moving;
      },
      lens: () => {
        if (!active || !target) return null;
        const s = clamp(bud.x, 0, 1.15);
        if (s < 0.02) return null;
        const p = clamp(press.x, -0.12, 1.15);
        const pc = clamp(press.x);
        // Pure crystal-clear refractive Liquid Glass when lifted/dragging/traveling (0% milky frost)
        const frost = lerp(0.55, 0.0, pc);
        const padX = 22;
        const tall = Math.max(target.h, mh.x);
        const padTop = Math.round(tall * 0.48 + 10);
        const padBottom = Math.round(tall * 1.15 + 12);
        const box = root.getBoundingClientRect();
        const viewW = root.clientWidth || root.offsetWidth;
        const viewH = root.clientHeight || root.offsetHeight;
        const sl = root.scrollLeft || 0;
        const stScroll = root.scrollTop || 0;
        const unit = (mh.x / OPTION_UNITS) * s;
        const swell = 1 + TRAVEL_H * p;
        const hx = (mw.x / 2) * (1 + TRAVEL_W * p) * s;
        const hy = (mh.x / 2) * swell * s;
        const bevel = lerp(OPTION_UNITS * 0.44, 66 * OPTICS, pc);
        const pill = target.r === null;
        const radius = pill ? 999 : Math.min(mr.x * swell * s, hx, hy);

        return {
          left: sl - padX,
          top: stScroll - padTop,
          width: viewW + 2 * padX,
          height: viewH + padTop + padBottom,
          unit,
          cx: padX + mx.x,
          cy: padTop + my.x,
          hx,
          hy,
          radius,
          bodyX: 0,
          bevel: pill ? bevel : Math.min(bevel, (radius / unit) * 1.2),
          band: pill ? undefined : bevel * 0.35,
          shadow: 0.17 * lerp(0.5, 1, pc),
          shadowSoftness: 36 * OPTICS * lerp(0.6, 1, pc),
          shadowOffset: 24 * OPTICS * lerp(0.5, 1, pc),
          strength: pc,
          color,
          surface,
          edgeClear: 0,
          refraction: {
            paint: (back, front) => {
              back.translate(padX, padTop);
              front.translate(padX, padTop);
              paintIonicOptions(back, front, root, selectedColor, unselectedColor, through, () => {
                view.dirty = true;
                engine.wake();
              });
            },
            refract: lerp(12, 54, pc) * OPTICS * lerp(0.18, 1, pc),
            magnify: 0.22 * pc,
            dispersion: 0.54 * pc,
            blurCenter: lerp(0.0, 1.6, frost),
            blurEdge: lerp(0.45, 2.4, frost),
            frost,
          },
          tune: {
            rim: 1.45,
            rimWidth: 1.15,
            fresnel: 1.4,
            inner: 1.35,
            reflection: 1.15,
            caustic: 1.25,
            bendCurve: 1.45,
            bendDepth: 1.15,
            saturation: lerp(1.0, 1.28, pc),
          },
          cursorLight: false,
          pointerLight: true,
          reflection: undefined,
          screenX: box.left + mx.x,
          screenY: box.top + my.x,
        };
      },
      drawn: () => {
        if (!active || 'glassMoving' in root.dataset) return;
        root.dataset['glassMoving'] = '';
        root.dataset['glassTraveling'] = '';
      },
      lost: () => {
        clearTimeout(holdTimer);
        clearTimeout(graceTimer);
        pressed = false;
        finger = -1;
        dragX = dragY = null;
        stop();
      },
    };

    const measure = (): Box | null => {
      const el = findSelectedElement();
      if (!el) return null;
      const { rect: a, sx, sy } = rootScale();
      const b = el.getBoundingClientRect();
      const bw = b.width / sx;
      const bh = b.height / sy;
      if (bw < 2 || bh < 2) return null;
      const s = engine.resolveColor(surfaceColorOf(root.parentElement));
      surface = [s[0], s[1], s[2]];
      const t = engine.resolveColor(getComputedStyle(root).backgroundColor);
      const baseTrack: Rgb = t[3] > 0.05 ? [lerp(s[0], t[0], t[3]), lerp(s[1], t[1], t[3]), lerp(s[2], t[2], t[3])] : [0.93, 0.96, 1];
      track = baseTrack;
      const st = getComputedStyle(el);
      const elBg = engine.resolveColor(st.backgroundColor);
      const hl = root.querySelector<HTMLElement>('[data-glass-highlight], .tab-glass-lens, .mt-segment-glass-lens');
      const hlBg = hl ? getComputedStyle(hl).backgroundColor : 'rgba(255, 255, 255, 0.92)';
      const c = elBg[3] >= 0.65 ? elBg : engine.resolveColor(hlBg);
      const elLum = luminance(elBg);
      // Keep the traveling WebGL2 lens pure crystal-clear iOS 26 icy glass even when resting CSS pills use dark navy fills
      const iceGlass: Rgb = [0.96, 0.985, 1];
      color = elBg[3] >= 0.65 && elLum < 0.25 ? iceGlass : mixRgb(iceGlass, [c[0], c[1], c[2]], clamp(c[3] * 1.2, 0, 0.18));
      if (!active) {
        const otherOpt = getOptionElements().find((opt) => opt !== el);
        if (otherOpt) {
          const ost = getComputedStyle(otherOpt);
          unselectedColor = ost.getPropertyValue('--color').trim() || ost.color || '#3b4f70';
        }
        const rawSelColor = st.getPropertyValue('--color-selected').trim() || st.color || '#007aff';
        const selRgba = engine.resolveColor(rawSelColor);
        // When a dark navy pill uses white text at rest, refract crisp royal blue/navy inside the crystal-clear lifted lens
        selectedColor = luminance(selRgba) > 0.78 && luminance(track) > 0.5 ? '#0754cc' : rawSelColor;
      }
      const ownR = Math.max(cornerOf(el, bw, bh), hl ? cornerOf(hl, bw, bh) : 0);
      const rootW = a.width / sx;
      const rootH = a.height / sy;
      const rootR = cornerOf(root, rootW, rootH);
      const rootIsPill = rootR >= Math.min(rootW, rootH) / 2 - 1;
      const r = ownR > 0 ? ownR : rootIsPill ? Math.min(bw, bh) / 2 : 0;
      const w = bw;
      const h = bh;
      return {
        x: (b.left - a.left + b.width / 2) / sx,
        y: (b.top - a.top + b.height / 2) / sy,
        w,
        h,
        r: r >= Math.min(w, h) / 2 - 0.5 ? null : r,
      };
    };

    const sync = (slide: boolean) => {
      const keepColor = selectedColor;
      const old = target;
      const next = measure();
      const same =
        !!next &&
        !!old &&
        Math.abs(next.x - old.x) < 0.5 &&
        Math.abs(next.y - old.y) < 0.5 &&
        Math.abs(next.w - old.w) < 0.5 &&
        Math.abs(next.h - old.h) < 0.5 &&
        next.r === old.r;
      if (same) return;
      if (apart) {
        apart = leaving = false;
        clearTimeout(graceTimer);
      }
      if (!slide || byKey || !next || !old || !view.visible || isReducedMotion()) {
        target = next;
        if (active && !pressed) stop();
        return;
      }
      selectedColor = keepColor;
      start(true);
      target = next;
      engine.wake();
    };
    this.syncFn = sync;
    sync(false);

    let downX = 0;
    let downY = 0;
    let moved = false;
    let downOption: HTMLElement | null = null;
    let suppressClickTarget: HTMLElement | null = null;
    let suppressClickTimer = 0;
    const localX = (e: PointerEvent) => {
      const { rect, sx } = rootScale();
      return (e.clientX - rect.left) / sx;
    };
    const localY = (e: PointerEvent) => {
      const { rect, sy } = rootScale();
      return (e.clientY - rect.top) / sy;
    };

    const appear = () => {
      holdTimer = 0;
      if (!pressed || active || !target || !view.visible) return;
      const all = options();
      if (!all.length) return;
      const x = dragX ?? downX;
      const y = dragY ?? downY;
      const near = nearest(x, y, all);
      if (!near) return;
      place(clampGoal(x, y, all, near, target.r));
      bud.x = bud.v = 0;
      press.x = 1;
      press.v = 0;
      apart = active = true;
      attachView();
      dragX = x;
      dragY = y;
      lastDragEl = near.el;
      engine.wake();
    };

    const leave = () => {
      graceTimer = 0;
      if (!apart || pressed) return;
      leaving = true;
      engine.wake();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      const x = localX(e);
      const y = localY(e);
      if (!moved && Math.abs(vertical ? y - downY : x - downX) < 3) return;
      moved = true;
      if (vertical) dragY = y;
      else dragX = x;
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = 0;
        appear();
      } else if (!active) {
        appear();
      }
      engine.wake();
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      finger = -1;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      clearTimeout(holdTimer);
      holdTimer = 0;
      pressed = false;
      const originOpt = downOption;
      downOption = null;
      if (moved && (dragX !== null || dragY !== null) && e.type === 'pointerup') {
        const near = nearest(dragX ?? mx.x, dragY ?? my.x);
        if (near && !isSelectedOption(near.el)) {
          apart = false;
          if (target) {
            target = { x: near.x, y: near.y, w: near.w, h: near.h, r: target.r };
          }
          lastSelectedEl = near.el;
          if (originOpt && originOpt !== near.el) {
            suppressClickTarget = originOpt;
            clearTimeout(suppressClickTimer);
            suppressClickTimer = window.setTimeout(() => {
              suppressClickTarget = null;
            }, 120);
          }
          this.ngZone.run(() => {
            near.el.click();
          });
        } else {
          apart = false;
        }
      }
      if (apart) {
        if (e.type === 'pointercancel') leave();
        else graceTimer = window.setTimeout(leave, GRACE_MS);
      }
      dragX = dragY = null;
      lastDragEl = null;
      engine.wake();
    };

    const onDown = (e: PointerEvent) => {
      byKey = false;
      if (e.button !== 0 || finger !== -1 || isReducedMotion() || !target || !view.visible) return;
      // Preserve normal horizontal scrolling on overflow-x chip bars
      if (isHorizontallyScrollable()) return;
      const option = getOptionElements().find((el) => el === e.target || el.contains(e.target as Node));
      if (!option) return;
      clearTimeout(holdTimer);
      clearTimeout(graceTimer);
      if (leaving) stop();
      syncOrientation();
      pressed = true;
      finger = e.pointerId;
      moved = false;
      downOption = option;
      downX = localX(e);
      downY = localY(e);
      lastDragEl = option;
      triggerGlassHaptic('light');
      const other = !active && !isSelectedOption(option) && !option.matches(':disabled, [aria-disabled="true"]');
      if (other) {
        holdTimer = window.setTimeout(appear, HOLD_MS);
      } else {
        start(false);
      }
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });
      window.addEventListener('pointercancel', onUp, { passive: true });
      engine.wake();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (finger === -1 || isHorizontallyScrollable()) return;
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const onCaptureClick = (e: MouseEvent) => {
      if (!suppressClickTarget) return;
      if (e.target instanceof Node && suppressClickTarget.contains(e.target)) {
        suppressClickTarget = null;
        clearTimeout(suppressClickTimer);
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onRootScroll = () => {
      if (active && !pressed) {
        target = measure();
        stop();
      }
    };

    const onKey = () => {
      byKey = true;
    };

    root.addEventListener('pointerdown', onDown, { passive: true });
    root.addEventListener('touchmove', onTouchMove, { passive: false });
    root.addEventListener('click', onCaptureClick, { capture: true });
    root.addEventListener('scroll', onRootScroll, { passive: true });
    root.addEventListener('keydown', onKey, { capture: true, passive: true });
    syncOrientation();

    let lastSelectedEl: HTMLElement | null = findSelectedElement();
    const mo = new MutationObserver(() => {
      syncOrientation();
      if (finger !== -1) return;
      const nowSelected = findSelectedElement();
      if (nowSelected !== lastSelectedEl) {
        lastSelectedEl = nowSelected;
        sync(true);
      }
    });
    mo.observe(root, {
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'aria-selected', 'aria-pressed', 'aria-checked', 'aria-orientation'],
    });

    const io = new IntersectionObserver(([entry]) => {
      view.visible = Boolean(entry?.isIntersecting);
      if (!view.visible && active && !pressed) stop();
    });
    io.observe(root);

    const ro = new ResizeObserver(() => {
      syncOrientation();
      if (!active) sync(false);
    });
    ro.observe(root);

    requestAnimationFrame(() => {
      lastSelectedEl = findSelectedElement();
      sync(false);
    });

    this.cleanupFn = () => {
      detachView();
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('touchmove', onTouchMove);
      root.removeEventListener('click', onCaptureClick, { capture: true });
      root.removeEventListener('scroll', onRootScroll);
      root.removeEventListener('keydown', onKey, { capture: true });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      clearTimeout(holdTimer);
      clearTimeout(graceTimer);
      clearTimeout(suppressClickTimer);
      this.syncFn = null;
      delete root.dataset['glassMoving'];
      delete root.dataset['glassTraveling'];
      root.removeAttribute('data-glass-scrollable');
      root.style.touchAction = prevTouchAction;
      root.style.userSelect = prevUserSelect;
      (root.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect = prevWebkitUserSelect;
      canvas.remove();
    };
  }
}

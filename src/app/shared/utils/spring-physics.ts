export interface SpringController {
  set(target: number, instant?: boolean, velocity?: number): void;
  stop(): void;
}

interface SpringState {
  value: number;
  target: number;
  velocity: number;
  stiffness: number;
  damping: number;
  paint: (value: number, velocity: number) => void;
}

function isReducedMotionActive(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return true;
  }
  return (
    document.documentElement.classList.contains('mt-reduce-motion')
    || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

/**
 * Analytical damped harmonic spring adapted from MIT-licensed `0kzh/glisse`
 * (`src/internal/spring.ts`). Runs on requestAnimationFrame with zero Angular
 * change-detection overhead and snaps instantly when reduced motion is enabled.
 */
export function createSpring(
  initialValue: number,
  stiffness: number,
  damping: number,
  paint: (value: number, velocity: number) => void,
): SpringController {
  const state: SpringState = {
    value: initialValue,
    target: initialValue,
    velocity: 0,
    stiffness,
    damping,
    paint,
  };
  let rafId: number | null = null;
  let lastTime = 0;

  const advance = (dt: number) => {
    const x = state.value - state.target;
    const v = state.velocity;
    const half = state.damping / 2;
    const discriminant = half * half - state.stiffness;

    if (Math.abs(discriminant) < 1e-4) {
      const decay = Math.exp(-half * dt);
      const b = v + half * x;
      state.value = state.target + decay * (x + b * dt);
      state.velocity = decay * (v - half * b * dt);
    } else if (discriminant > 0) {
      const root = Math.sqrt(discriminant);
      const r1 = -half + root;
      const r2 = -half - root;
      const a = (v - r2 * x) / (r1 - r2);
      const b = x - a;
      state.value = state.target + a * Math.exp(r1 * dt) + b * Math.exp(r2 * dt);
      state.velocity = a * r1 * Math.exp(r1 * dt) + b * r2 * Math.exp(r2 * dt);
    } else {
      const omega = Math.sqrt(-discriminant);
      const decay = Math.exp(-half * dt);
      const cos = Math.cos(omega * dt);
      const sin = Math.sin(omega * dt);
      state.value = state.target + decay * (x * cos + ((v + half * x) / omega) * sin);
      state.velocity = decay * (v * cos - ((half * v + state.stiffness * x) / omega) * sin);
    }
  };

  const tick = (now: number) => {
    rafId = null;
    const dt = lastTime ? Math.min(0.064, Math.max(0.001, (now - lastTime) / 1000)) : 0.016;
    lastTime = now;
    advance(dt);

    if (Math.abs(state.value - state.target) < 0.0005 && Math.abs(state.velocity) < 0.005) {
      state.value = state.target;
      state.velocity = 0;
      state.paint(state.value, 0);
      return;
    }

    state.paint(state.value, state.velocity);
    rafId = requestAnimationFrame(tick);
  };

  return {
    set(target: number, instant = false, velocity?: number) {
      state.target = target;
      if (velocity !== undefined) {
        state.velocity = velocity;
      }
      if (instant || (typeof document !== 'undefined' && document.hidden) || isReducedMotionActive()) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        state.value = target;
        state.velocity = 0;
        state.paint(target, 0);
        return;
      }
      if (rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    },
    stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
  };
}
